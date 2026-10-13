import datetime
from typing import Optional, List, Any
from pydantic import BaseModel

class UserProfile(BaseModel):
    id: str
    firebase_uid: str
    email: Optional[str] = None
    full_name: Optional[str] = None
    photo_url: Optional[str] = None
    is_active: bool
    created_at: datetime.datetime
    updated_at: Optional[datetime.datetime] = None
    last_login: Optional[datetime.datetime] = None
    is_name_custom: bool = False

    class Config:
        from_attributes = True


class SyncUserRequest(BaseModel):
    firebase_id_token: str


class SyncUserResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserProfile


class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    firebase_uid: Optional[str] = None


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    is_name_custom: Optional[bool] = None


class UserTripOut(BaseModel):
    id: str
    trip_plan: Any
    image_urls: List[str] = []
    total_days: int
    traveler: Optional[Any] = None
    traveler_mode: Optional[str] = None
    is_active: bool
    is_finished: bool
    total_budget: float = 0.0
    visited_indices: List[int] = []
    skipped_indices: List[int] = []
    archived_spendings: Optional[List[Any]] = None
    concert_data: Optional[Any] = None
    activated_at: Optional[datetime.datetime] = None
    completed_at: Optional[datetime.datetime] = None
    created_at: datetime.datetime
    updated_at: Optional[datetime.datetime] = None
    
    class Config:
        from_attributes = True


class SaveTripRequest(BaseModel):
    trip_plan: Any
    image_urls: List[str] = []
    total_days: int = 1
    traveler: Optional[Any] = None
    traveler_mode: str = "SOLO"
    concert_data: Optional[Any] = None


class UpdateTripBudgetRequest(BaseModel):
    total_budget: float


class UpdateTripVisitedRequest(BaseModel):
    visited_indices: List[int]


class UpdateTripSkippedRequest(BaseModel):
    skipped_indices: List[int]


class ArchiveSpendingsRequest(BaseModel):
    spendings: List[Any]


class ItineraryRequest(BaseModel):
    itineraryPrompt: str
    locationName: str
    tripCategory: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class ItineraryResponse(BaseModel):
    itinerary: str
    imageUrls: List[str]


class TrendingPlacesRequest(BaseModel):
    trendingPlacesPrompt: str
    country: Optional[str] = None


class TrendingPlace(BaseModel):
    name: Optional[str] = None
    title: Optional[str] = None
    country: Optional[str] = None
    desc: Optional[str] = None
    image: Optional[str] = None
    famous_landmark: Optional[str] = None
    insight: Optional[str] = None
    recommended_month: Optional[str] = None
    lat: Optional[float] = None
    lon: Optional[float] = None


class TrendingPlacesResponse(BaseModel):
    trendingPlaces: List[TrendingPlace]


class WeatherResponse(BaseModel):
    current: Optional[Any] = None
    forecast: Optional[Any] = None


class TicketmasterEvent(BaseModel):
    name: str
    id: str
    url: Optional[str] = None
    images: Optional[List[Any]] = None
    dates: Optional[Any] = None


class OpenTripMapPlace(BaseModel):
    name: Optional[str] = None
    xid: Optional[str] = None
    kinds: Optional[str] = None
    rate: Optional[int] = None
    dist: Optional[float] = None
    point: Optional[Any] = None


class OpenTripMapResponse(BaseModel):
    places: List[OpenTripMapPlace] = []


class PlacesResponse(BaseModel):
    places: List[Any]


class SavedTripOut(BaseModel):
    id: str
    normalized_key: str
    trip_plan: Any
    image_urls: List[str] = []
    destination_iata: Optional[str] = None
    lat: Optional[float] = None
    lon: Optional[float] = None
    total_days: int = 1
    trip_category: Optional[str] = None
    traveler_mode: Optional[str] = None
    unused_detours: Optional[List[Any]] = []
    created_at: datetime.datetime

    class Config:
        from_attributes = True


class TaskStatusResponse(BaseModel):
    task_id: str
    status: str
    result: Optional[Any] = None


class TripMemberCreate(BaseModel):
    email: str


class TripMemberOut(BaseModel):
    id: str
    user_trip_id: str
    email: str
    role: str
    created_at: datetime.datetime

    class Config:
        from_attributes = True


class TripVoteSubmit(BaseModel):
    place_xid: str
    vote: int  # 1 for upvote, -1 for downvote


class TripVoteStatus(BaseModel):
    place_xid: str
    upvotes: int
    downvotes: int
    my_vote: Optional[int] = None