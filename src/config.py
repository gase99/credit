"""Environment-backed application settings."""

from __future__ import annotations

import re
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv
from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        validate_default=True,
        hide_input_in_errors=True,
    )

    bot_token: str = Field(validation_alias="BOT_TOKEN", min_length=10)
    webhook_url: str = Field(default="", validation_alias="WEBHOOK_URL")
    webhook_secret: str = Field(default="", validation_alias="WEBHOOK_SECRET")
    port: int = Field(default=8080, validation_alias="PORT", ge=1, le=65535)
    db_path: Path = Field(
        default=Path("./data/nabzcoin.db"), validation_alias="DB_PATH"
    )
    log_level: str = Field(default="INFO", validation_alias="LOG_LEVEL")
    coingecko_base: str = Field(
        default="https://api.coingecko.com/api/v3",
        validation_alias="COINGECKO_BASE",
    )

    @field_validator("bot_token")
    @classmethod
    def clean_bot_token(cls, value: str) -> str:
        token = value.strip()
        if not token or token == "your_telegram_bot_token":
            raise ValueError("BOT_TOKEN must contain a valid Telegram bot token")
        return token

    @field_validator("webhook_url")
    @classmethod
    def clean_webhook_url(cls, value: str) -> str:
        return value.strip()

    @field_validator("webhook_secret")
    @classmethod
    def clean_webhook_secret(cls, value: str) -> str:
        return value.strip()

    @field_validator("log_level")
    @classmethod
    def clean_log_level(cls, value: str) -> str:
        level = value.strip().upper()
        if level not in {
            "TRACE",
            "DEBUG",
            "INFO",
            "SUCCESS",
            "WARNING",
            "ERROR",
            "CRITICAL",
        }:
            raise ValueError("LOG_LEVEL must be a supported loguru level")
        return level

    @field_validator("coingecko_base")
    @classmethod
    def clean_coingecko_base(cls, value: str) -> str:
        base = value.strip().rstrip("/")
        parsed = urlsplit(base)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("COINGECKO_BASE must be an absolute HTTP(S) URL")
        return base

    @model_validator(mode="after")
    def validate_webhook_settings(self) -> Settings:
        if not self.webhook_url:
            return self
        parsed = urlsplit(self.webhook_url)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError("WEBHOOK_URL must be an absolute HTTPS URL")
        if parsed.query or parsed.fragment:
            raise ValueError("WEBHOOK_URL must not include a query string or fragment")
        if parsed.path in {"", "/", "/healthz"}:
            raise ValueError(
                "WEBHOOK_URL must include an endpoint path such as /webhook"
            )
        if not self.webhook_secret:
            raise ValueError("WEBHOOK_SECRET is required when WEBHOOK_URL is set")
        if len(self.webhook_secret) > 256 or not re.fullmatch(
            r"[A-Za-z0-9_-]+", self.webhook_secret
        ):
            raise ValueError("WEBHOOK_SECRET must use Telegram's supported characters")
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Load the project .env file once, then read validated environment settings."""
    load_dotenv(override=False)
    return Settings()
