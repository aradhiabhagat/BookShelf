"""
Creates a default admin user for local development.

Usage:
    python -m app.scripts.seed_admin

Credentials (override via env vars ADMIN_EMAIL / ADMIN_PASSWORD):
    Email:    admin@bookshelf.dev
    Password: adminpass123
"""
import os
from sqlalchemy import select
from app.database import SessionLocal
from app.models.user import User
from app.services.auth import hash_password

EMAIL = os.getenv("ADMIN_EMAIL", "admin@bookshelf.dev")
PASSWORD = os.getenv("ADMIN_PASSWORD", "adminpass123")
USERNAME = os.getenv("ADMIN_USERNAME", "admin")


def run() -> None:
    db = SessionLocal()
    existing = db.execute(select(User).where(User.email == EMAIL)).scalar_one_or_none()
    if existing:
        print(f"Admin user '{EMAIL}' already exists.")
        db.close()
        return

    user = User(
        email=EMAIL,
        username=USERNAME,
        hashed_password=hash_password(PASSWORD),
        is_admin=True,
    )
    db.add(user)
    db.commit()
    print(f"Admin user created: {EMAIL} / {PASSWORD}")
    db.close()


if __name__ == "__main__":
    run()
