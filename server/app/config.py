import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List

class Settings(BaseSettings):
    app_name: str = "Safar API"
    debug: bool = False

    database_url: str = "postgresql://user:password@localhost:5432/safar"

    allowed_origins: List[str] = ["*"]
    jwt_secret: str = "supersecretkey"

    google_generative_ai_api_key: str = ""
    groq_api_key: str = ""
    pexels_api_key: str = ""
    unsplash_api_key: str = ""
    ticketmaster_api_key: str = ""
    opentripmap_api_key: str = ""
    weather_api_key: str = ""
    sentry_dsn: str = ""
    
    firebase_service_account_path: str = "firebase-service-account.json"
    firebase_service_account_json: str = "" 
    
    redis_url: str = "redis://localhost:6379/0"
    
    env: str = "production"

    nominatim_url: str = "https://nominatim.openstreetmap.org/search"
    pexels_url: str = "https://api.pexels.com/v1/search"
    unsplash_url: str = "https://api.unsplash.com/search/photos"
    ticketmaster_url: str = "https://app.ticketmaster.com/discovery/v2/events.json"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

settings = Settings()
