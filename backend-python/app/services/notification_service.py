from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.notification_repository import NotificationRepository


class NotificationService:
    @staticmethod
    async def list_for_user(
        db: AsyncSession, user_id: int, page: int = 1, limit: int = 20, unread_only: bool = False
    ) -> tuple[list[dict], int]:
        items, total = await NotificationRepository.find_for_user(db, user_id, page, limit, unread_only)
        serialized = [
            {
                "id": n.id,
                "eventType": n.eventType,
                "title": n.title,
                "message": n.message,
                "payload": n.payload,
                "readAt": n.readAt.isoformat() if n.readAt else None,
                "createdAt": n.createdAt.isoformat() if n.createdAt else None,
            }
            for n in items
        ]
        return serialized, total

    @staticmethod
    async def mark_read(db: AsyncSession, notification_id: int, user_id: int) -> None:
        await NotificationRepository.mark_read(db, notification_id, user_id)

    @staticmethod
    async def mark_all_read(db: AsyncSession, user_id: int) -> None:
        await NotificationRepository.mark_all_read(db, user_id)
