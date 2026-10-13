from typing import List, Optional
from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.orm import Session
from celery.result import AsyncResult
from app.celery_app import celery_app

from app import models, schemas
from app.database import get_db
from app.api.dependencies import get_current_user
from app.services.discovery_service import DiscoveryService

router = APIRouter()

@router.get("/weather")
async def get_weather(
    city: str,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    db: Session = Depends(get_db),
):
    return await DiscoveryService.get_weather(city, db)


@router.get("/places", response_model=schemas.PlacesResponse)
async def get_places(lat: float, lon: float, radius: int = 5000):
    return await DiscoveryService.get_places(lat, lon, radius)


@router.get("/concert")
async def find_concerts(request: Request, artistName: str):
    return await DiscoveryService.find_concerts(artistName)


@router.post("/trending", response_model=schemas.TrendingPlacesResponse)
async def get_trending_places(
    request: Request, 
    body: schemas.TrendingPlacesRequest,
    db: Session = Depends(get_db)
):
    return await DiscoveryService.get_trending_places(body, db)


@router.post("/generate", status_code=status.HTTP_202_ACCEPTED)
def generate_itinerary(
    request: Request,
    body: schemas.ItineraryRequest,
    current_user: models.User = Depends(get_current_user)
):
    return DiscoveryService.trigger_itinerary_generation(body, current_user)


@router.get("/tasks/{task_id}", response_model=schemas.TaskStatusResponse)
def get_task_status(task_id: str):
    res = AsyncResult(task_id, app=celery_app)
    return {
        "task_id": task_id,
        "status": res.status,
        "result": str(res.result) if res.ready() and isinstance(res.result, Exception) else res.result
    }


@router.get("/voice-guide")
async def get_voice_guide(placeName: str):
    return await DiscoveryService.get_voice_guide(placeName)
