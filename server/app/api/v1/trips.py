from typing import List
from fastapi import APIRouter, Depends, Request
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
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return TripService.get_trip_detours(trip_id, db, current_user)
