import datetime
from typing import List, Optional
from fastapi import HTTPException
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app import models, schemas
from app.logger import trip_logger
from app.utils.geo import haversine_distance, add_interacted_location

class TripService:

    @staticmethod
    def save_trip(
        body: schemas.SaveTripRequest,
        db: Session,
        current_user: models.User
    ) -> models.UserTrip:
        plan = body.trip_plan or {}
        lat = None
        lon = None
        daily = plan.get("dailyItinerary", [])
        if daily:
            for day in daily:
                for p in day.get("places", []):
                    coords = p.get("geoCoordinates", {})
                    if coords.get("latitude") and coords.get("longitude"):
                        lat = coords["latitude"]
                        lon = coords["longitude"]
                        break
                if lat:
                    break
        if not lat:
            hotels = plan.get("hotelOptions", [])
            for h in hotels:
                coords = h.get("geoCoordinates", {})
                if coords.get("latitude") and coords.get("longitude"):
                    lat = coords["latitude"]
                    lon = coords["longitude"]
                    break

        saved_trip_id = None
        unused_detours = []
        destination_iata = plan.get("destinationIata")
        
        if lat and lon:
            saved_trips = db.query(models.SavedTrip).filter(models.SavedTrip.total_days == body.total_days).all()
            for st in saved_trips:
                if st.lat and st.lon:
                    if haversine_distance(st.lat, st.lon, lat, lon) <= 20.0:
                        saved_trip_id = st.id
                        unused_detours = st.unused_detours
                        break
        if not saved_trip_id and destination_iata:
            st = db.query(models.SavedTrip).filter(
                models.SavedTrip.destination_iata == destination_iata,
                models.SavedTrip.total_days == body.total_days
            ).order_by(models.SavedTrip.created_at.desc()).first()
            if st:
                saved_trip_id = st.id
                unused_detours = st.unused_detours

        user_trip = models.UserTrip(
            user_id=current_user.id,
            saved_trip_id=saved_trip_id,
            trip_plan=body.trip_plan,
            image_urls=body.image_urls,
            total_days=body.total_days,
            traveler=body.traveler,
            traveler_mode=body.traveler_mode,
            is_finished=False,
            concert_data=body.concert_data,
            unused_detours=unused_detours,
        )
        db.add(user_trip)
        
        city_name = plan.get("tripName") or destination_iata
        if lat and lon:
            add_interacted_location(current_user, city_name, lat, lon, db)
            
        db.commit()
        db.refresh(user_trip)
        trip_logger.info("Trip saved", extra={"user_id": current_user.id, "trip_id": user_trip.id})
        return user_trip

    @staticmethod
    def get_user_trips(db: Session, current_user: models.User, limit: int = 20, offset: int = 0) -> List[models.UserTrip]:
        return (
            db.query(models.UserTrip)
            .filter(models.UserTrip.user_id == current_user.id)
            .order_by(models.UserTrip.created_at.desc())
            .limit(limit)
            .offset(offset)
            .all()
        )

    @staticmethod
    def get_recommended_trips(db: Session, current_user: models.User, limit: int = 10, offset: int = 0) -> List[models.SavedTrip]:
        saved_query = (
            db.query(models.SavedTrip)
            .filter(models.SavedTrip.lat.isnot(None), models.SavedTrip.lon.isnot(None))
            .order_by(models.SavedTrip.created_at.desc())
            .limit(200)
        )
        all_saved = saved_query.all()
        interacted = current_user.interacted_locations or []
        recommended = []
        for trip in all_saved:
            lat = trip.lat
            lon = trip.lon
                    
            is_interacted = False
            for loc in interacted:
                loc_lat = loc.get("lat")
                loc_lon = loc.get("lon")
                if loc_lat is not None and loc_lon is not None:
                    if haversine_distance(loc_lat, loc_lon, lat, lon) <= 20.0:
                        is_interacted = True
                        break
            if is_interacted:
                continue
                
            is_duplicate = False
            for rec in recommended:
                if haversine_distance(rec.lat, rec.lon, lat, lon) <= 20.0:
                    is_duplicate = True
                    break
            if is_duplicate:
                continue
                
            recommended.append(trip)
            
        return recommended[offset : offset + limit]

    @staticmethod
    def activate_trip(trip_id: str, db: Session, current_user: models.User) -> dict:
        trip = db.query(models.UserTrip).filter(
            models.UserTrip.id == trip_id,
            models.UserTrip.user_id == current_user.id,
        ).first()
        if not trip:
            raise HTTPException(status_code=404, detail="We couldn't locate this trip journey. It might have been deleted.")

        if trip.is_finished:
            raise HTTPException(status_code=403, detail="Trip is already finished and cannot be reactivated.")

        now = datetime.datetime.utcnow()
        db.query(models.UserTrip).filter(
            models.UserTrip.user_id == current_user.id,
            models.UserTrip.id != trip_id,
            models.UserTrip.is_active == True,
        ).update({
            "is_active": False, 
            "is_finished": True,
            "completed_at": now,
            "updated_at": now
        }, synchronize_session=False)

        trip.is_active = True
        trip.is_finished = False
        trip.activated_at = now
        trip.updated_at = now
        db.commit()
        trip_logger.info("Trip activated", extra={"trip_id": trip_id, "user_id": current_user.id})
        return {"success": True}

    @staticmethod
    def deactivate_trip(trip_id: str, db: Session, current_user: models.User) -> dict:
        trip = db.query(models.UserTrip).filter(
            models.UserTrip.id == trip_id,
            models.UserTrip.user_id == current_user.id,
        ).first()
        if not trip:
            raise HTTPException(status_code=404, detail="We couldn't locate this trip journey. It might have been deleted.")

        now = datetime.datetime.utcnow()
        trip.is_active = False
        trip.is_finished = True
        trip.completed_at = now
        trip.updated_at = now
        db.commit()
        trip_logger.info("Trip deactivated (finished)", extra={"trip_id": trip_id, "user_id": current_user.id})
        return {"success": True}

    @staticmethod
    def update_trip_budget(trip_id: str, req: schemas.UpdateTripBudgetRequest, db: Session, current_user: models.User) -> models.UserTrip:
        trip = db.query(models.UserTrip).filter(
            models.UserTrip.id == trip_id,
            models.UserTrip.user_id == current_user.id,
        ).first()
        if not trip:
            raise HTTPException(status_code=404, detail="We couldn't locate this trip journey. It might have been deleted.")
        
        trip.total_budget = req.total_budget
        trip.updated_at = datetime.datetime.utcnow()
        db.commit()
        db.refresh(trip)
        return trip

    @staticmethod
    def update_trip_visited_indices(trip_id: str, req: schemas.UpdateTripVisitedRequest, db: Session, current_user: models.User) -> models.UserTrip:
        trip = db.query(models.UserTrip).filter(
            models.UserTrip.id == trip_id,
            models.UserTrip.user_id == current_user.id,
        ).first()
        if not trip:
            raise HTTPException(status_code=404, detail="We couldn't locate this trip journey. It might have been deleted.")
        
        trip.visited_indices = req.visited_indices
        flag_modified(trip, "visited_indices")
        trip.updated_at = datetime.datetime.utcnow()
        db.commit()
        db.refresh(trip)
        return trip

    @staticmethod
    def update_trip_skipped_indices(trip_id: str, req: schemas.UpdateTripSkippedRequest, db: Session, current_user: models.User) -> models.UserTrip:
        trip = db.query(models.UserTrip).filter(
            models.UserTrip.id == trip_id,
            models.UserTrip.user_id == current_user.id,
        ).first()
        if not trip:
            raise HTTPException(status_code=404, detail="We couldn't locate this trip journey. It might have been deleted.")
        
        trip.skipped_indices = req.skipped_indices
        flag_modified(trip, "skipped_indices")
        trip.updated_at = datetime.datetime.utcnow()
        db.commit()
        db.refresh(trip)
        return trip

    @staticmethod
    def finalize_trip(trip_id: str, db: Session, current_user: models.User) -> models.UserTrip:
        trip = db.query(models.UserTrip).filter(
            models.UserTrip.id == trip_id,
            models.UserTrip.user_id == current_user.id,
        ).first()
        if not trip:
            raise HTTPException(status_code=404, detail="We couldn't locate this trip journey. It might have been deleted.")

        if trip.is_finished:
            return trip

        now = datetime.datetime.utcnow()
        trip.is_finished = True
        trip.is_active = False
        trip.completed_at = now
        trip.updated_at = now
        db.commit()
        db.refresh(trip)
        trip_logger.info("Trip finalized (Conclude Journey)", extra={"trip_id": trip_id, "user_id": current_user.id})
        return trip

    @staticmethod
    def archive_trip_spendings(trip_id: str, req: schemas.ArchiveSpendingsRequest, db: Session, current_user: models.User) -> models.UserTrip:
        trip = db.query(models.UserTrip).filter(
            models.UserTrip.id == trip_id,
            models.UserTrip.user_id == current_user.id,
        ).first()
        if not trip:
            raise HTTPException(status_code=404, detail="We couldn't locate this trip journey. It might have been deleted.")
        
        trip.archived_spendings = req.spendings
        trip.updated_at = datetime.datetime.utcnow()
        db.commit()
        db.refresh(trip)
        return trip

    @staticmethod
    def delete_trip(trip_id: str, db: Session, current_user: models.User) -> dict:
        trip = db.query(models.UserTrip).filter(models.UserTrip.id == trip_id, models.UserTrip.user_id == current_user.id).first()
        if not trip:
            raise HTTPException(status_code=404, detail="We couldn't locate this trip journey. It might have been deleted.")
        
        plan = trip.trip_plan or {}
        lat = None
        lon = None
        daily = plan.get("dailyItinerary", [])
        if daily:
            for day in daily:
                for p in day.get("places", []):
                    coords = p.get("geoCoordinates", {})
                    if coords.get("latitude") and coords.get("longitude"):
                        lat = coords["latitude"]
                        lon = coords["longitude"]
                        break
                if lat:
                    break
        if not lat:
            hotels = plan.get("hotelOptions", [])
            for h in hotels:
                coords = h.get("geoCoordinates", {})
                if coords.get("latitude") and coords.get("longitude"):
                    lat = coords["latitude"]
                    lon = coords["longitude"]
                    break

        city_name = plan.get("tripName") or plan.get("destinationIata")
        if lat and lon:
            add_interacted_location(current_user, city_name, lat, lon, db)

        db.delete(trip)
        db.commit()
        trip_logger.info("TRIP DELETED (Hard)", extra={"trip_id": trip_id, "user_id": current_user.id})
        return {"message": "Trip successfully deleted"}


    @staticmethod
    def resolve_trip_coordinates(trip: models.UserTrip, db: Session, lat: Optional[float] = None, lon: Optional[float] = None) -> tuple:
        if lat is not None and lon is not None:
            trip.last_known_lat = lat
            trip.last_known_lon = lon
            db.commit()
            return lat, lon, "live"
        
        if trip.last_known_lat is not None and trip.last_known_lon is not None:
            return trip.last_known_lat, trip.last_known_lon, "cache"
            
        # Parse city center from itinerary
        plan = trip.trip_plan or {}
        daily = plan.get("dailyItinerary", [])
        if daily:
            for day in daily:
                for p in day.get("places", []):
                    coords = p.get("geoCoordinates", {})
                    if coords.get("latitude") and coords.get("longitude"):
                        try:
                            return float(coords["latitude"]), float(coords["longitude"]), "city"
                        except Exception:
                            pass
        return 0.0, 0.0, "unknown"

    @staticmethod
    def get_trip_detours(trip_id: str, db: Session, current_user: models.User, lat: Optional[float] = None, lon: Optional[float] = None, q: Optional[str] = None) -> dict:
        trip = db.query(models.UserTrip).filter(
            models.UserTrip.id == trip_id
        ).first()
        if not trip:
            raise HTTPException(status_code=404, detail="Trip not found")

        # Verify access: either creator or invited member
        is_member = False
        if trip.user_id == current_user.id:
            is_member = True
        else:
            member = db.query(models.TripMember).filter(
                models.TripMember.user_trip_id == trip.id,
                models.TripMember.email == current_user.email
            ).first()
            if member:
                is_member = True

        if not is_member:
            raise HTTPException(status_code=403, detail="Access denied to this trip plan")

        resolved_lat, resolved_lon, source = TripService.resolve_trip_coordinates(trip, db, lat, lon)

        # Budget remaining calculation
        total_budget = trip.total_budget or 0.0
        spendings = trip.archived_spendings or []
        total_spent = 0.0
        for s in spendings:
            if isinstance(s, dict):
                try:
                    total_spent += float(s.get("amount") or s.get("value") or 0.0)
                except Exception:
                    pass
        remaining_budget = total_budget - total_spent

        # Classify cost tier helper
        def get_cost_tier(kinds: str) -> str:
            kinds_lower = (kinds or "").lower()
            if any(k in kinds_lower for k in ["luxury", "casino", "resort", "fine_dining", "boutique"]):
                return "Luxury"
            if any(k in kinds_lower for k in ["restaurant", "cafe", "bar", "pub", "theme_park", "spa", "foods"]):
                return "Moderate"
            return "Budget"

        # Query votes for this trip
        from sqlalchemy import func
        votes_query = (
            db.query(
                models.TripVote.place_xid,
                models.TripVote.vote,
                func.count(models.TripVote.id).label("count")
            )
            .filter(models.TripVote.user_trip_id == trip.id)
            .group_by(models.TripVote.place_xid, models.TripVote.vote)
            .all()
        )
        
        votes_lookup = {}
        for v in votes_query:
            xid = v.place_xid
            vote_val = v.vote
            count_val = v.count or 0
            if xid not in votes_lookup:
                votes_lookup[xid] = {"upvotes": 0, "downvotes": 0}
            if vote_val == 1:
                votes_lookup[xid]["upvotes"] = count_val
            elif vote_val == -1:
                votes_lookup[xid]["downvotes"] = count_val

        # Current user's individual votes
        my_votes = (
            db.query(models.TripVote.place_xid, models.TripVote.vote)
            .filter(models.TripVote.user_trip_id == trip.id, models.TripVote.user_id == current_user.id)
            .all()
        )
        my_votes_lookup = {v.place_xid: v.vote for v in my_votes}

        raw_detours = trip.unused_detours or []
        enriched_detours = []
        for d in raw_detours:
            pt = d.get("point") or {}
            d_lat = pt.get("lat")
            d_lon = pt.get("lon")
            dist = 999999.0
            if d_lat is not None and d_lon is not None and resolved_lat != 0.0:
                dist = haversine_distance(resolved_lat, resolved_lon, d_lat, d_lon)
            
            cost = get_cost_tier(d.get("kinds", ""))
            
            # Budget-Guarded warning logic
            budget_warning = False
            if remaining_budget <= 0:
                budget_warning = True
            elif remaining_budget < (total_budget * 0.20) and cost in ["Luxury", "Moderate"]:
                budget_warning = True
            elif cost == "Luxury" and remaining_budget < 50.0: # Moderate cushion threshold
                budget_warning = True

            # If remaining budget is deeply negative (e.g. over spent by 20%), filter out Luxury entirely
            if remaining_budget < -(total_budget * 0.20) and cost == "Luxury":
                continue

            xid = d.get("xid") or ""
            vote_stats = votes_lookup.get(xid, {"upvotes": 0, "downvotes": 0})

            enriched_detours.append({
                **d,
                "distance_km": round(dist, 2) if dist != 999999.0 else None,
                "cost_tier": cost,
                "budget_warning": budget_warning,
                "upvotes": vote_stats["upvotes"],
                "downvotes": vote_stats["downvotes"],
                "my_vote": my_votes_lookup.get(xid, 0)
            })

        # Sort by distance
        enriched_detours.sort(key=lambda x: x.get("distance_km") or 999999.0)

        if q:
            q_lower = q.lower().strip()
            # Simple keyword matching for less token usage
            filtered_detours = []
            for d in enriched_detours:
                name = (d.get("name") or "").lower()
                kinds = (d.get("kinds") or "").lower()
                # Basic matching: if query is in name, or if query words match kinds
                if q_lower in name or any(word in kinds.replace("_", " ") for word in q_lower.split()):
                    filtered_detours.append(d)
            
            # If nothing matches the exact query, we might want to still return something or empty
            enriched_detours = filtered_detours

        return {
            "detours": enriched_detours,
            "remaining_budget": remaining_budget,
            "resolved_lat": resolved_lat,
            "resolved_lon": resolved_lon,
            "coordinate_source": source
        }
