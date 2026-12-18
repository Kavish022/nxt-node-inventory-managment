import asyncio
import sys
from sqlalchemy import text
from app.core.database import engine

if sys.platform.startswith("win"):
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())


async def migrate():
    statements = [
        "ALTER TABLE users ADD COLUMN phone VARCHAR(40) NULL AFTER avatarUrl",
        "ALTER TABLE users ADD COLUMN jobTitle VARCHAR(120) NULL AFTER phone",
        "ALTER TABLE users ADD COLUMN department VARCHAR(120) NULL AFTER jobTitle",
    ]
    async with engine.begin() as conn:
        for sql in statements:
            try:
                await conn.execute(text(sql))
                print("Applied:", sql)
            except Exception as exc:
                print("Skipped (already exists or error):", exc)
    await engine.dispose()


if __name__ == "__main__":
    asyncio.run(migrate())