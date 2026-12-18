from datetime import datetime, timezone
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.user import Notification, Role, RolePermission, User


class NotificationRepository:
    @staticmethod
    async def find_for_user(
        db: AsyncSession, user_id: int, page: int, limit: int, unread_only: bool = False
    ) -> tuple[list[Notification], int]:
        filters = [Notification.userId == user_id]
        if unread_only:
            filters.append(Notification.readAt.is_(None))

        stmt = (
            select(Notification)
            .where(*filters)
            .order_by(Notification.createdAt.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        count_stmt = select(func.count(Notification.id)).where(*filters)
        items = list((await db.execute(stmt)).scalars().all())
        total = int((await db.execute(count_stmt)).scalar() or 0)
        return items, total

    @staticmethod
    async def mark_read(db: AsyncSession, notification_id: int, user_id: int) -> None:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.execute(
            update(Notification)
            .where(Notification.id == notification_id, Notification.userId == user_id)
            .values(readAt=now)
        )
        await db.commit()

    @staticmethod
    async def mark_all_read(db: AsyncSession, user_id: int) -> None:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        await db.execute(
            update(Notification)
            .where(Notification.userId == user_id, Notification.readAt.is_(None))
            .values(readAt=now)
        )
        await db.commit()

    @staticmethod
    async def create_for_permission(
        db: AsyncSession,
        permission_key: str,
        event_type: str,
        title: str,
        message: str,
        payload: dict | None = None,
    ) -> None:
        stmt = (
            select(User.id)
            .join(User.role)
            .outerjoin(Role.permissions)
            .outerjoin(RolePermission.permission)
            .where(User.deletedAt.is_(None), User.accountStatus == "ACTIVE")
        )
        # Notify SUPER_ADMINs and users with the specific permission
        users_res = await db.execute(
            select(User)
            .options(selectinload(User.role).selectinload(Role.permissions).selectinload(RolePermission.permission))
            .where(User.deletedAt.is_(None), User.accountStatus == "ACTIVE")
        )
        users = users_res.scalars().all()
        for u in users:
            perms = {rp.permission.key for rp in u.role.permissions}
            if u.role.name == "SUPER_ADMIN" or permission_key in perms:
                db.add(
                    Notification(
                        userId=u.id,
                        eventType=event_type,
                        title=title,
                        message=message,
                        payload=payload,
                    )
                )
        await db.commit()
