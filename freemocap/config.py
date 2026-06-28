"""
Configuration settings for FreeMoCap integration.
"""

from pydantic_settings import BaseSettings
from pydantic import Field
from typing import Optional
import os


class Settings(BaseSettings):
    """Application settings with environment variable support."""

    # API Configuration
    API_HOST: str = Field(default="127.0.0.1", env="FREEMOCAP_API_HOST")
    API_PORT: int = Field(default=8765, env="FREEMOCAP_API_PORT")
    API_PREFIX: str = Field(default="/api/v1", env="FREEMOCAP_API_PREFIX")

    # CORS Configuration
    CORS_ORIGINS: list = Field(default=["http://localhost:5173", "http://127.0.0.1:5173"])

    # Processing Configuration
    OUTPUT_DIR: str = Field(default="./freemocap_output", env="FREEMOCAP_OUTPUT_DIR")
    CALIBRATION_TOML_PATH: Optional[str] = Field(default=None, env="FREEMOCAP_CALIBRATION_PATH")

    # Camera Configuration
    USE_CALIBRATION: bool = Field(default=False, env="FREEMOCAP_USE_CALIBRATION")
    SAVE_VIDEO: bool = Field(default=True, env="FREEMOCAP_SAVE_VIDEO")

    # Debug Mode
    DEBUG: bool = Field(default=False, env="FREEMOCAP_DEBUG")

    class Config:
        env_file = ".env"
        case_sensitive = True


# Global settings instance
settings = Settings()