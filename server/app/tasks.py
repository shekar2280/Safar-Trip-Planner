import asyncio
import time
import json
import redis
import httpx
import re
from app.celery_app import celery_app
from app.database import SessionLocal
from app.models import WeatherCache, User, LocationCache, SavedTrip, UserTrip
from app.services.weather_service import weather_service
from app.services.opentripmap_service import opentripmap_service
from app.services.itinerary_service import call_gemini_with_resilience
from app.utils.geo import haversine_distance, add_interacted_location
from app.logger import trip_logger
from app.config import settings

@celery_app.task(name="app.tasks.process_test_task")
def process_test_task(data: str):
    time.sleep(5) 
    return {"status": "completed", "result": f"Echo: {data}"}

@celery_app.task(name="app.tasks.update_trip_weather")
def update_trip_weather(city: str, user_id: str = None):
    try:
        loop = asyncio.get_event_loop()
    except RuntimeError:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)

    try:
        weather_data = loop.run_until_complete(weather_service.get_forecast_weather(city))
    except Exception as e:
        trip_logger.error(f"Error during weather fetch for {city}: {str(e)}")
        return

    if not weather_data:
        return

    db = SessionLocal()
    try:
        cache_entry = db.query(WeatherCache).filter(WeatherCache.city == city).first()
        if cache_entry:
            cache_entry.weather_data = weather_data
        else:
            cache_entry = WeatherCache(city=city, weather_data=weather_data)
            db.add(cache_entry)
        
        db.commit()

        r = redis.from_url(settings.redis_url)
        notification = {
            "type": "weather_update",
            "city": city,
            "user_id": user_id,
            "status": "success",
            "data": weather_data
        }
        r.publish("safar_notifications", json.dumps(notification))

    except Exception as e:
        db.rollback()
        trip_logger.error(f"DB Update failed for {city}: {str(e)}")
    finally:
        db.close()
        loop.close()


@celery_app.task(name="app.tasks.generate_itinerary_task")
def generate_itinerary_task(user_id: str, itinerary_prompt: str, location_name: str, trip_category: str = None, latitude: float = None, longitude: float = None):
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            return {"status": "error", "error": "User not found"}
            
        location_key = location_name.lower().strip()
        cached_location = db.query(LocationCache).filter(LocationCache.city == location_key).first()
        
        poi_context = ""
        image_urls = []
        places_data = []
        request_lat = latitude
        request_lon = longitude

        if cached_location:
            places_data = cached_location.places_data
            image_urls = cached_location.image_urls
            request_lat = cached_location.lat or request_lat
            request_lon = cached_location.lon or request_lon
            poi_names = [p.get("name") for p in places_data if p.get("name")][:15]
            if poi_names:
                poi_context = f"\n\nREAL VERIFIED PLACES IN {location_name} (PRIORITIZE THESE IN THE ITINERARY):\n" + ", ".join(poi_names) + "\n\n"
        else:
            if not request_lat or not request_lon:
                try:
                    async def geocode():
                        async with httpx.AsyncClient() as client:
                            res = await client.get(
                                f"{settings.nominatim_url}?q={location_name}&format=json&limit=1",
                                headers={"User-Agent": "safar-backend"}
                            )
                            if res.status_code == 200:
                                data = res.json()
                                if data:
                                    return float(data[0]["lat"]), float(data[0]["lon"])
                        return None, None
                    request_lat, request_lon = loop.run_until_complete(geocode())
                except Exception:
                    pass

            if request_lat and request_lon:
                try:
                    pois = loop.run_until_complete(opentripmap_service.get_places_by_radius(request_lat, request_lon, radius=5000))
                    if pois:
                        places_data = pois
                        poi_names = [p.get("name") for p in pois if p.get("name")][:15]
                        poi_context = f"\n\nREAL VERIFIED PLACES IN {location_name} (PRIORITIZE THESE IN THE ITINERARY):\n" + ", ".join(poi_names) + "\n\n"
                except Exception:
                    pass

            image_urls = [
                "https://images.unsplash.com/photo-1436491865332-7a61a109cc05?auto=format&fit=crop&w=1080&q=80",
                "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1080&q=80",
                "https://images.unsplash.com/photo-1488085061387-422e29b40080?auto=format&fit=crop&w=1080&q=80",
            ]

            if trip_category != "CONCERT":
                unsplash_api_key = settings.unsplash_api_key
                if unsplash_api_key:
                    async def fetch_unsplash():
                        async with httpx.AsyncClient() as http_client:
                            res = await http_client.get(
                                settings.unsplash_url,
                                params={
                                    "query": location_name,
                                    "per_page": 3,
                                    "orientation": "landscape",
                                    "order_by": "relevant",
                                },
                                headers={"Authorization": f"Client-ID {unsplash_api_key}"},
                                timeout=5.0,
                            )
                            if res.status_code == 200:
                                results = res.json().get("results", [])
                                if results:
                                    return [
                                        f"{img['urls']['raw']}&auto=format&fit=crop&w=1080&h=720&q=80"
                                        for img in results
                                    ]
                        return []
                    try:
                        unsplash_imgs = loop.run_until_complete(fetch_unsplash())
                        if unsplash_imgs:
                            image_urls = unsplash_imgs
                    except Exception:
                        pass

            new_cache = LocationCache(
                city=location_key,
                lat=request_lat,
                lon=request_lon,
                places_data=places_data,
                image_urls=image_urls
            )
            db.add(new_cache)
            db.commit()

        total_days = 1
        days_match = re.search(r"for (\d+) days", itinerary_prompt)
        if days_match:
            total_days = int(days_match.group(1))
        else:
            days_match = re.search(r"(\d+)-day", itinerary_prompt)
            if days_match:
                total_days = int(days_match.group(1))

        traveler_mode = "SOLO"
        mode_match = re.search(r"for a (SOLO|COUPLE|FAMILY|FRIENDS) trip", itinerary_prompt, re.IGNORECASE)
        if mode_match:
            traveler_mode = mode_match.group(1).upper()

        saved_trip_id = None
        unused_detours = []
        is_cache_hit = False
        plan_dict = {}

        if request_lat and request_lon:
            saved_trips = db.query(SavedTrip).filter(SavedTrip.total_days == total_days).all()
            for st in saved_trips:
                if st.lat and st.lon:
                    if haversine_distance(st.lat, st.lon, request_lat, request_lon) <= 20.0:
                        saved_trip_id = st.id
                        unused_detours = st.unused_detours
                        plan_dict = st.trip_plan
                        is_cache_hit = True
                        break

        if not is_cache_hit:
            final_prompt = itinerary_prompt + poi_context
            itinerary_text = loop.run_until_complete(call_gemini_with_resilience(final_prompt))
            try:
                raw_ai = itinerary_text.strip()
                if raw_ai.startswith("```json"):
                    raw_ai = raw_ai[7:]
                if raw_ai.endswith("```"):
                    raw_ai = raw_ai[:-3]
                raw_ai = raw_ai.strip()
                plan_dict = json.loads(raw_ai)
            except Exception:
                plan_dict = {"itinerary": itinerary_text}

            if plan_dict and places_data:
                used_names = set()
                daily = plan_dict.get("dailyItinerary", [])
                for day in daily:
                    for place in day.get("places", []):
                        name = place.get("placeName")
                        if name:
                            used_names.add(name.lower().strip())
                for poi in places_data:
                    poi_name = poi.get("name")
                    if poi_name and poi_name.lower().strip() not in used_names:
                        unused_detours.append(poi)

            try:
                new_saved = SavedTrip(
                    normalized_key=location_key,
                    trip_plan=plan_dict,
                    image_urls=image_urls,
                    destination_iata=plan_dict.get("destinationIata") if isinstance(plan_dict, dict) else "N/A",
                    lat=request_lat,
                    lon=request_lon,
                    total_days=total_days,
                    trip_category=trip_category or "GENERAL",
                    traveler_mode=traveler_mode,
                    unused_detours=unused_detours
                )
                db.add(new_saved)
                db.commit()
                saved_trip_id = new_saved.id
            except Exception:
                pass

        add_interacted_location(user, location_name, request_lat, request_lon, db)
        db.commit()

        r_client = redis.from_url(settings.redis_url)
        notification = {
            "type": "itinerary_generation_complete",
            "user_id": user_id,
            "status": "success",
            "itinerary": itinerary_text,
            "imageUrls": image_urls
        }
        r_client.publish("safar_notifications", json.dumps(notification))
        return {"itinerary": itinerary_text, "imageUrls": image_urls}

    except Exception as e:
        trip_logger.error(f"Generate itinerary task failed: {e}", exc_info=True)
        try:
            r_client = redis.from_url(settings.redis_url)
            notification = {
                "type": "itinerary_generation_failed",
                "user_id": user_id,
                "status": "failed",
                "error": str(e)
            }
            r_client.publish("safar_notifications", json.dumps(notification))
        except Exception:
            pass
        return {"status": "failed", "error": str(e)}
    finally:
        db.close()
        loop.close()
