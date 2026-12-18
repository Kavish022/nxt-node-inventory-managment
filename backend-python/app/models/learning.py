from datetime import datetime
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Learning(Base):
    __tablename__ = "learnings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(220), unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    topic: Mapped[str | None] = mapped_column(String(100), nullable=True)
    thumbnailUrl: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    durationSeconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    videoId: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    videoStatus: Mapped[str] = mapped_column(String(30), default="PENDING_UPLOAD", nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="DRAFT", nullable=False)
    isFeatured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    sortOrder: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    createdById: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    publishedAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())
