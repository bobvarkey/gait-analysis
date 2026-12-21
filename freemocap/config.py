"""
Configuration settings for FreeMoCap integration.
"""

from typing import List, Optional

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings with environment variable support."""

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="ignore",
    )

    API_HOST: str = Field(default="127.0.0.1", validation_alias="FREEMOCAP_API_HOST")
    API_PORT: int = Field(default=8765, validation_alias="FREEMOCAP_API_PORT")
    API_PREFIX: str = Field(default="/api/v1", validation_alias="FREEMOCAP_API_PREFIX")

    CORS_ORIGINS: List[str] = Field(
        default=[
            "http://localhost:8080",
            "http://127.0.0.1:8080",
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
        ]
    )

    OUTPUT_DIR: str = Field(default="./freemocap_output", validation_alias="FREEMOCAP_OUTPUT_DIR")
    CALIBRATION_TOML_PATH: Optional[str] = Field(
        default=None, validation_alias="FREEMOCAP_CALIBRATION_PATH"
    )

    USE_CALIBRATION: bool = Field(default=False, validation_alias="FREEMOCAP_USE_CALIBRATION")
    SAVE_VIDEO: bool = Field(default=True, validation_alias="FREEMOCAP_SAVE_VIDEO")
    DEBUG: bool = Field(default=False, validation_alias="FREEMOCAP_DEBUG")


settings = Settings()
