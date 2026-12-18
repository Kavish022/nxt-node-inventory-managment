from datetime import datetime
from decimal import Decimal
from typing import Any
from sqlalchemy import JSON, DateTime, ForeignKey, Integer, Numeric, String, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class Vendor(Base):
    __tablename__ = "vendors"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class InventoryActivity(Base):
    __tablename__ = "inventory_activities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    vendorId: Mapped[int] = mapped_column(ForeignKey("vendors.id", ondelete="CASCADE"), nullable=False)
    userId: Mapped[int | None] = mapped_column(Integer, nullable=True)
    warehouseId: Mapped[int | None] = mapped_column(Integer, nullable=True)
    productId: Mapped[int | None] = mapped_column(Integer, nullable=True)
    type: Mapped[str] = mapped_column(String(40), nullable=False)
    severity: Mapped[str] = mapped_column(String(30), default="INFO", nullable=False)
    title: Mapped[str] = mapped_column(String(180), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    productSku: Mapped[str | None] = mapped_column(String(64), nullable=True)
    productName: Mapped[str | None] = mapped_column(String(180), nullable=True)
    warehouseName: Mapped[str | None] = mapped_column(String(160), nullable=True)
    userName: Mapped[str | None] = mapped_column(String(120), nullable=True)
    quantityDelta: Mapped[Decimal | None] = mapped_column(Numeric(14, 4), nullable=True)
    metadata_json: Mapped[dict[str, Any] | None] = mapped_column("metadata", JSON, nullable=True)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
