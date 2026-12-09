from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="QM_")

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/qmap"
    default_locale: str = "sv"
    supported_locales: tuple[str, ...] = ("sv", "en")
    admin_api_key: str | None = None
    env: str = "development"
    jwt_secret: str = "dev-only-change-me-dev-only-change-me"
    jwt_ttl_minutes: int = 60 * 24 * 7
    cors_origins: str = "http://localhost:3000"
    anthropic_api_key: str | None = None
    advisor_model: str = "claude-sonnet-5-5"
    bootstrap_admin_email: str | None = None  # first registration with this email becomes admin


settings = Settings()
if settings.env == "production" and settings.jwt_secret.startswith("dev-only"):
    raise RuntimeError("QM_JWT_SECRET must be set in production")
# Railway/Heroku style URLs -> psycopg3 driver
if settings.database_url.startswith(("postgres://", "postgresql://")):
    settings.database_url = "postgresql+psycopg://" + settings.database_url.split("://", 1)[1]
