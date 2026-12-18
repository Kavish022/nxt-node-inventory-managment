from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    NODE_ENV: str = "development"
    PORT: int = 5001
    DATABASE_URL: str = "mysql+aiomysql://root:1234@localhost:3306/inventory_management_db"
    JWT_SECRET: str = "super-secret-jwt-key-for-interview-demo-change-in-prod-12345"
    JWT_EXPIRES_MINUTES: int = 15
    JWT_REFRESH_SECRET: str = "super-secret-refresh-key-for-interview-demo-change-in-prod-12345"
    JWT_REFRESH_EXPIRES_DAYS: int = 7
    CORS_ORIGIN: str = "http://localhost:3000"
    COOKIE_DOMAIN: str | None = None
    ALLOW_PUBLIC_REGISTER: bool = True
    APP_BASE_URL: str = "http://localhost:3000"
    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @property
    def async_database_url(self) -> str:
        url = self.DATABASE_URL
        if url.startswith("mysql://"):
            url = url.replace("mysql://", "mysql+aiomysql://", 1)
        # Strip Prisma-specific query param if copied directly
        if "sslaccept=" in url:
            base, _, query = url.partition("?")
            parts = [p for p in query.split("&") if not p.startswith("sslaccept=")]
            url = f"{base}?{'&'.join(parts)}" if parts else base
        return url

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGIN.split(",") if origin.strip()]


settings = Settings()
