from datetime import datetime
from decimal import Decimal
from typing import Any
from sqlalchemy import JSON, DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class PaymentGeneration(Base):
    __tablename__ = "payment_generations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    receiptNumber: Mapped[str] = mapped_column(String(36), unique=True, nullable=False)
    status: Mapped[str] = mapped_column(String(30), nullable=False)
    failureCode: Mapped[str | None] = mapped_column(String(100), nullable=True)
    failureReason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    fileKey: Mapped[str | None] = mapped_column(String(500), nullable=True)
    generatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    snapshot: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    documentHtml: Mapped[str | None] = mapped_column(Text, nullable=True)


class Payment(Base):
    __tablename__ = "payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    reference: Mapped[str] = mapped_column(String(36), unique=True, nullable=False)
    senderId: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    receiverId: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="PENDING", nullable=False)
    paymentMethod: Mapped[str | None] = mapped_column(String(50), nullable=True)
    transactionReference: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    stripeCheckoutSessionId: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    stripePaymentIntentId: Mapped[str | None] = mapped_column(String(255), unique=True, nullable=True)
    stripeDestinationAccountId: Mapped[str | None] = mapped_column(String(255), nullable=True)
    receiptId: Mapped[int | None] = mapped_column(
        ForeignKey("payment_generations.id", ondelete="RESTRICT"), unique=True, nullable=True
    )
    processedAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class PaymentAttempt(Base):
    __tablename__ = "payment_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    paymentId: Mapped[int] = mapped_column(ForeignKey("payments.id", ondelete="RESTRICT"), nullable=False)
    outcomeKey: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    stripePaymentIntentId: Mapped[str] = mapped_column(String(255), nullable=False)
    stripeChargeId: Mapped[str | None] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(30), nullable=False)
    receiptId: Mapped[int] = mapped_column(
        ForeignKey("payment_generations.id", ondelete="RESTRICT"), unique=True, nullable=False
    )
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class PaymentReceiptJob(Base):
    __tablename__ = "payment_receipt_jobs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    receiptId: Mapped[int] = mapped_column(
        ForeignKey("payment_generations.id", ondelete="RESTRICT"), unique=True, nullable=False
    )
    status: Mapped[str] = mapped_column(String(30), default="PENDING", nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    nextAttemptAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    lockedAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    lastError: Mapped[str | None] = mapped_column(String(500), nullable=True)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class StripeEvent(Base):
    __tablename__ = "stripe_events"

    id: Mapped[str] = mapped_column(String(255), primary_key=True)
    type: Mapped[str] = mapped_column(String(100), nullable=False)
    paymentId: Mapped[int] = mapped_column(ForeignKey("payments.id", ondelete="RESTRICT"), nullable=False)
    eventCreatedAt: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    processedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
