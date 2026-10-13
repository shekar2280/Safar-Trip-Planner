from typing import List, Optional
from fastapi import APIRouter, Depends, Request, HTTPException
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.api.dependencies import get_current_user
from app.rate_limiter import limiter
from app.services.trip_service import TripService

router = APIRouter()

@router.post("", response_model=schemas.UserTripOut)
@limiter.limit("15/minute")
async def save_trip(
    request: Request,
    body: schemas.SaveTripRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return TripService.save_trip(body, db, current_user)


@router.get("", response_model=List[schemas.UserTripOut])
async def get_user_trips(
    limit: int = 20,
    offset: int = 0,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return TripService.get_user_trips(db, current_user, limit, offset)


@router.get("/recommended", response_model=List[schemas.SavedTripOut])
async def get_recommended_trips(
    limit: int = 10,
    offset: int = 0,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return TripService.get_recommended_trips(db, current_user, limit, offset)


@router.patch("/{trip_id}/activate")
async def activate_trip(
    trip_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return TripService.activate_trip(trip_id, db, current_user)


@router.patch("/{trip_id}/deactivate")
async def deactivate_trip(
    trip_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return TripService.deactivate_trip(trip_id, db, current_user)


@router.patch("/{trip_id}/budget", response_model=schemas.UserTripOut)
async def update_trip_budget(
    trip_id: str,
    req: schemas.UpdateTripBudgetRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return TripService.update_trip_budget(trip_id, req, db, current_user)


@router.patch("/{trip_id}/visited-indices", response_model=schemas.UserTripOut)
async def update_trip_visited_indices(
    trip_id: str,
    req: schemas.UpdateTripVisitedRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return TripService.update_trip_visited_indices(trip_id, req, db, current_user)


@router.patch("/{trip_id}/skipped-indices", response_model=schemas.UserTripOut)
async def update_trip_skipped_indices(
    trip_id: str,
    req: schemas.UpdateTripSkippedRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return TripService.update_trip_skipped_indices(trip_id, req, db, current_user)


@router.patch("/{trip_id}/finalize", response_model=schemas.UserTripOut)
async def finalize_trip(
    trip_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return TripService.finalize_trip(trip_id, db, current_user)


@router.patch("/{trip_id}/archive-spendings", response_model=schemas.UserTripOut)
async def archive_trip_spendings(
    trip_id: str,
    req: schemas.ArchiveSpendingsRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    return TripService.archive_trip_spendings(trip_id, req, db, current_user)


@router.delete("/{trip_id}")
async def delete_trip(
    trip_id: str, 
    db: Session = Depends(get_db), 
    current_user: models.User = Depends(get_current_user)
):
    return TripService.delete_trip(trip_id, db, current_user)


@router.get("/{trip_id}/detours")
async def get_trip_detours(
    trip_id: str,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    q: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return TripService.get_trip_detours(trip_id, db, current_user, lat, lon, q)


@router.post("/{trip_id}/members", response_model=schemas.TripMemberOut)
async def add_trip_member(
    trip_id: str,
    req: schemas.TripMemberCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    trip = db.query(models.UserTrip).filter(models.UserTrip.id == trip_id, models.UserTrip.user_id == current_user.id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found or access denied")
        
    existing = db.query(models.TripMember).filter(models.TripMember.user_trip_id == trip_id, models.TripMember.email == req.email).first()
    if existing:
        return existing
        
    new_member = models.TripMember(
        user_trip_id=trip_id,
        email=req.email.lower().strip()
    )
    db.add(new_member)
    db.commit()
    db.refresh(new_member)
    return new_member


@router.post("/{trip_id}/votes")
async def submit_trip_vote(
    trip_id: str,
    req: schemas.TripVoteSubmit,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    trip = db.query(models.UserTrip).filter(models.UserTrip.id == trip_id).first()
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
        
    is_member = False
    if trip.user_id == current_user.id:
        is_member = True
    else:
        member = db.query(models.TripMember).filter(
            models.TripMember.user_trip_id == trip_id,
            models.TripMember.email == current_user.email
        ).first()
        if member:
            is_member = True
            
    if not is_member:
        raise HTTPException(status_code=403, detail="Access denied to this trip")
        
    existing = db.query(models.TripVote).filter(
        models.TripVote.user_trip_id == trip_id,
        models.TripVote.place_xid == req.place_xid,
        models.TripVote.user_id == current_user.id
    ).first()
    
    if existing:
        if req.vote == 0:
            db.delete(existing)
        else:
            existing.vote = req.vote
    else:
        if req.vote != 0:
            new_vote = models.TripVote(
                user_trip_id=trip_id,
                place_xid=req.place_xid,
                user_id=current_user.id,
                vote=req.vote
            )
            db.add(new_vote)
            
    db.commit()
    return {"success": True}
