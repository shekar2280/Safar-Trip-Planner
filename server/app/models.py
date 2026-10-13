import uuid
import datetime
from sqlalchemy import Column, String, DateTime, Boolean, ForeignKey, JSON, Integer, Float, Index
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.database import Base


def _uuid():
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=False), primary_key=True, default=_uuid, index=True)
    firebase_uid = Column(String, unique=True, index=True, nullable=False)
    email = Column(String, unique=True, index=True)
    full_name = Column(String)
    photo_url = Column(String)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)
    last_login = Column(DateTime)
    is_name_custom = Column(Boolean, default=False)
    interacted_locations = Column(JSON, default=list)

    user_trips = relationship("UserTrip", back_populates="user", cascade="all, delete-orphan")


class LocationCache(Base):
    __tablename__ = "location_cache"

    id = Column(UUID(as_uuid=False), primary_key=True, default=_uuid, index=True)
    city = Column(String, unique=True, index=True, nullable=False)
    lat = Column(Float, nullable=True)
    lon = Column(Float, nullable=True)
    places_data = Column(JSON, nullable=False)
    image_urls = Column(JSON, default=list)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class SavedTrip(Base):
    __tablename__ = "saved_trips"

    id = Column(UUID(as_uuid=False), primary_key=True, default=_uuid, index=True)
    normalized_key = Column(String, nullable=False, index=True)
    trip_plan = Column(JSON, nullable=False)
    image_urls = Column(JSON, default=list)
    destination_iata = Column(String, nullable=True)
    lat = Column(Float, nullable=True)
    lon = Column(Float, nullable=True)
    total_days = Column(Integer, nullable=False, default=1)
    trip_category = Column(String, nullable=True)
    traveler_mode = Column(String, nullable=True)
    unused_detours = Column(JSON, default=list)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)


class UserTrip(Base):
    __tablename__ = "user_trips"

    id = Column(UUID(as_uuid=False), primary_key=True, default=_uuid, index=True)
    user_id = Column(UUID(as_uuid=False), ForeignKey("users.id"), nullable=False, index=True)
    saved_trip_id = Column(UUID(as_uuid=False), ForeignKey("saved_trips.id"), nullable=True)
    trip_plan = Column(JSON, nullable=False)
    image_urls = Column(JSON, default=list)
    total_days = Column(Integer, nullable=False, default=1)
    traveler = Column(JSON)
    traveler_mode = Column(String, default="SOLO")
    is_active = Column(Boolean, default=False)
    is_finished = Column(Boolean, default=False)
    activated_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    total_budget = Column(Float, default=0.0)
    visited_indices = Column(JSON, default=list)
    skipped_indices = Column(JSON, default=list)
    archived_spendings = Column(JSON, nullable=True)
    concert_data = Column(JSON, nullable=True)
    unused_detours = Column(JSON, default=list)
    last_known_lat = Column(Float, nullable=True)
    last_known_lon = Column(Float, nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)

    user = relationship("User", back_populates="user_trips")

    __table_args__ = (
        Index("idx_user_trips_user_created", "user_id", created_at.desc()),
    )


class TripMember(Base):
    __tablename__ = "trip_members"

    id = Column(UUID(as_uuid=False), primary_key=True, default=_uuid, index=True)
    user_trip_id = Column(UUID(as_uuid=False), ForeignKey("user_trips.id", ondelete="CASCADE"), nullable=False, index=True)
    email = Column(String, nullable=False, index=True)
    role = Column(String, default="editor")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    user_trip = relationship("UserTrip", backref="members")


class TripVote(Base):
    __tablename__ = "trip_votes"

    id = Column(UUID(as_uuid=False), primary_key=True, default=_uuid, index=True)
    user_trip_id = Column(UUID(as_uuid=False), ForeignKey("user_trips.id", ondelete="CASCADE"), nullable=False, index=True)
    place_xid = Column(String, nullable=False, index=True)
    user_id = Column(UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    vote = Column(Integer, default=1)  # 1 for upvote, -1 for downvote
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    user_trip = relationship("UserTrip", backref="votes")
    user = relationship("User")


class TrendingCache(Base):
    __tablename__ = "trending_cache"

    id = Column(UUID(as_uuid=False), primary_key=True, default=_uuid, index=True)
    country = Column(String, unique=True, index=True, nullable=False)
    trending_data = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)


class WeatherCache(Base):
    __tablename__ = "weather_cache"

    id = Column(UUID(as_uuid=False), primary_key=True, default=_uuid, index=True)
    city = Column(String, unique=True, index=True, nullable=False)
    weather_data = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow, onupdate=datetime.datetime.utcnow)