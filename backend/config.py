from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    groq_api_key: str = ""
    database_url: str = "sqlite:///./schemavis.db"
    supabase_url: str = ""
    supabase_key: str = ""
    cors_origins: List[str] = ["http://localhost:3000"]


settings = Settings()
