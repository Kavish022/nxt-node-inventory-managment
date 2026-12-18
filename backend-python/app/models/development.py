from datetime import datetime
from decimal import Decimal
from typing import Any
from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, Numeric, String, Text, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class DevelopmentProject(Base):
    __tablename__ = "development_projects"
    __table_args__ = (UniqueConstraint("companyId", "projectNumber"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    companyId: Mapped[int] = mapped_column(ForeignKey("companies.id", ondelete="RESTRICT"), nullable=False)
    branchId: Mapped[int | None] = mapped_column(Integer, nullable=True)
    customerId: Mapped[int] = mapped_column(Integer, nullable=False)
    productId: Mapped[int | None] = mapped_column(Integer, nullable=True)
    projectNumber: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="DRAFT", nullable=False)
    createdById: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    ownerId: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=True)
    plannedStartAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    plannedEndAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completedAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    cancelledAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class ProjectRequirementRevision(Base):
    __tablename__ = "project_requirement_revisions"
    __table_args__ = (UniqueConstraint("projectId", "revision"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    projectId: Mapped[int] = mapped_column(ForeignKey("development_projects.id", ondelete="RESTRICT"), nullable=False)
    revision: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    requirements: Mapped[str] = mapped_column(Text, nullable=False)
    requestedQuantity: Mapped[Decimal | None] = mapped_column(Numeric(14, 4), nullable=True)
    unitOfMeasure: Mapped[str | None] = mapped_column(String(32), nullable=True)
    requestedDeliveryAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    specifications: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    attachments: Mapped[list[Any] | None] = mapped_column(JSON, nullable=True)
    changeSummary: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    submittedById: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    submittedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class ProjectStage(Base):
    __tablename__ = "project_stages"
    __table_args__ = (UniqueConstraint("projectId", "position"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    projectId: Mapped[int] = mapped_column(ForeignKey("development_projects.id", ondelete="RESTRICT"), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="NOT_STARTED", nullable=False)
    requiresCustomerApproval: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    ownerId: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=True)
    plannedStartAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    plannedEndAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    startedAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    completedAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class StageSubmission(Base):
    __tablename__ = "stage_submissions"
    __table_args__ = (UniqueConstraint("stageId", "revision"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    projectId: Mapped[int] = mapped_column(Integer, nullable=False)
    customerId: Mapped[int] = mapped_column(Integer, nullable=False)
    stageId: Mapped[int] = mapped_column(Integer, nullable=False)
    requirementRevisionId: Mapped[int] = mapped_column(Integer, nullable=False)
    revision: Mapped[int] = mapped_column(Integer, nullable=False)
    reviewerContactId: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    summary: Mapped[str] = mapped_column(Text, nullable=False)
    proposedStartAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    proposedEndAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    proposedAmount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(3), default="INR", nullable=False)
    deliverables: Mapped[Any | None] = mapped_column(JSON, nullable=True)
    attachments: Mapped[Any | None] = mapped_column(JSON, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="PENDING_REVIEW", nullable=False)
    submittedById: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    submittedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())


class StageReview(Base):
    __tablename__ = "stage_reviews"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    submissionId: Mapped[int] = mapped_column(Integer, unique=True, nullable=False)
    reviewerContactId: Mapped[int] = mapped_column(Integer, nullable=False)
    decision: Mapped[str] = mapped_column(String(30), nullable=False)
    feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
