import json
import datetime
import httpx
import asyncio
from typing import Optional, List, Any
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app import models, schemas
from app.config import settings
from app.logger import api_logger
from app.services.weather_service import weather_service
from app.services.opentripmap_service import opentripmap_service
from app.services.itinerary_service import call_gemini_with_resilience, get_pexels_image
from app.tasks import generate_itinerary_task

class DiscoveryService:

    @staticmethod
    async def get_weather(
        city: str,
        db: Session
    ) -> dict:
        city_key = city.lower().strip()
        now = datetime.datetime.utcnow()
        one_day_ago = now - datetime.timedelta(hours=24)
        cached = db.query(models.WeatherCache).filter(
            models.WeatherCache.city == city_key,
            models.WeatherCache.updated_at >= one_day_ago
        ).first()
        if cached:
            api_logger.info("WEATHER CACHE HIT", extra={"city": city_key})
            return cached.weather_data
        
        api_logger.info("WEATHER CACHE MISS", extra={"city": city_key})
        current = await weather_service.get_current_weather(city)
        forecast = await weather_service.get_forecast_weather(city)
        weather_payload = {"current": current, "forecast": forecast}
        
        existing = db.query(models.WeatherCache).filter(models.WeatherCache.city == city_key).first()
        if existing:
            existing.weather_data = weather_payload
            existing.updated_at = now
        else:
            new_cache = models.WeatherCache(
                city=city_key,
                weather_data=weather_payload
            )
            db.add(new_cache)
        db.commit()
        return weather_payload

    @staticmethod
    async def get_places(lat: float, lon: float, radius: int = 5000) -> dict:
        data = await opentripmap_service.get_places_by_radius(lat, lon, radius)
        return {"places": data}

    @staticmethod
    async def find_concerts(artist_name: str) -> List[dict]:
        ticketmaster_key = settings.ticketmaster_api_key
        if not ticketmaster_key:
            raise HTTPException(status_code=503, detail="Concert discovery is temporarily unavailable. Check back soon!")
        
        try:
            async with httpx.AsyncClient() as http_client:
                url = (
                    f"{settings.ticketmaster_url}"
                    f"?apikey={ticketmaster_key}&keyword={artist_name}&classificationName=music"
                )
                res = await http_client.get(url)
                if res.status_code != 200:
                    return []
                events_data = res.json().get("_embedded", {}).get("events", [])
                
                validated_events = []
                for event in events_data:
                    try:
                        validated_events.append(schemas.TicketmasterEvent(
                            name=event.get("name"),
                            id=event.get("id"),
                            url=event.get("url"),
                            images=event.get("images"),
                            dates=event.get("dates")
                        ).model_dump())
                    except Exception:
                        pass
                return validated_events
        except Exception:
            return []

    @staticmethod
    async def get_trending_places(
        body: schemas.TrendingPlacesRequest,
        db: Session
    ) -> dict:
        try:
            country_key = body.country.strip().upper() if body.country else "GLOBAL"
            cached = db.query(models.TrendingCache).filter(models.TrendingCache.country == country_key).first()
            if cached:
                now = datetime.datetime.utcnow()
                if (now - cached.created_at).days < 90:
                    api_logger.info("TRENDING CACHE HIT", extra={"country": country_key})
                    return {"trendingPlaces": cached.trending_data}
            
            country_name = body.country or "India"
            base_prompt = body.trendingPlacesPrompt if body.trendingPlacesPrompt else f"Suggest exactly 20 top travel destinations strictly within {country_name}. Include a mix of the country's most iconic, world-famous major cities AND highly trending seasonal destinations. Return JSON array."
            trending_prompt = f"""{base_prompt}
 
CRITICAL BACKEND INSTRUCTION:
You MUST also add a "pexels_query" field to EVERY JSON object.
- "pexels_query": A highly optimized keyword-rich search query for a STUNNING landscape photo of this place (e.g., "Cinematic sunset photography [Landmark] [Name]")"""

            raw_text = await call_gemini_with_resilience(trending_prompt)
            import re
            json_match = re.search(r"\[[\s\S]*\]", raw_text)
            if not json_match:
                raise HTTPException(status_code=500, detail="We couldn't refresh trending spots just now. Please try again later.")

            json_str = json_match.group(0)
            destinations = json.loads(json_str)

            if not isinstance(destinations, list):
                raise HTTPException(status_code=500, detail="AI response format invalid (not a list)")

            sem = asyncio.Semaphore(3)

            async def enrich_destination(dest):
                async with sem:
                    landmark = dest.get("famous_landmark") or dest.get("name")
                    pexels_search = dest.get("pexels_query") or f"Cinematic landscape photography {landmark} {dest.get('name')}"
                    image_url = await get_pexels_image(pexels_search)
                    return schemas.TrendingPlace(
                        name=dest.get("name"),
                        title=dest.get("title") or dest.get("name"),
                        country=dest.get("country"),
                        desc=dest.get("desc"),
                        famous_landmark=landmark,
                        insight=dest.get("insight"),
                        recommended_month=dest.get("recommended_month"),
                        image=image_url,
                        lat=0.0,
                        lon=0.0
                    ).model_dump()
                
            tasks = [enrich_destination(dest) for dest in destinations[:12]]
            enriched_places = await asyncio.gather(*tasks)

            if cached:
                cached.trending_data = enriched_places
                cached.created_at = datetime.datetime.utcnow()
            else:
                new_cache = models.TrendingCache(
                    country=country_key,
                    trending_data=enriched_places
                )
                db.add(new_cache)
            
            db.commit()
            return {"trendingPlaces": enriched_places}
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    @staticmethod
    def trigger_itinerary_generation(
        body: schemas.ItineraryRequest,
        current_user: models.User
    ) -> dict:
        task = generate_itinerary_task.delay(
            current_user.id,
            body.itineraryPrompt,
            body.locationName,
            body.tripCategory,
            body.latitude,
            body.longitude
        )
        return {
            "task_id": task.id,
            "status": "Processing in background..."
        }

    @staticmethod
    async def get_voice_guide(place_name: str) -> dict:
        import redis
        from app.config import settings
        r_client = None
        cache_key = f"voice_guide:{place_name.lower().strip()}"
        try:
            r_client = redis.from_url(settings.redis_url)
            cached = r_client.get(cache_key)
            if cached:
                return {"transcript": cached.decode("utf-8")}
        except Exception:
            pass

        prompt = f"You are a friendly, expert local tour guide. Provide a brief, engaging, and descriptive 3-sentence audio tour-guide narration script about '{place_name}' for a traveler standing in front of it. Return ONLY the script narration text. No titles, no intro, no metadata."
        transcript = await call_gemini_with_resilience(prompt)

        try:
            if r_client:
                r_client.setex(cache_key, 2592000, transcript.strip())
        except Exception:
            pass

        return {"transcript": transcript.strip()}
