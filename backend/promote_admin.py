"""
CLI helper to safely promote a registered member to 'admin', 'lead', or 'member'.

Usage:
    docker exec saraang_backend python promote_admin.py you@rishihood.edu.in admin
"""
import asyncio
import os
import sys

import asyncpg

VALID_ROLES = {"member", "lead", "admin"}


async def promote(email: str, role: str) -> int:
    clean_email = email.strip().lower()
    clean_role = role.strip().lower()
    if clean_role not in VALID_ROLES:
        print(f"Error: role must be one of {sorted(VALID_ROLES)}")
        return 1

    dsn = os.getenv(
        "DATABASE_URL",
        f"postgresql://{os.getenv('POSTGRES_USER', 'postgres')}:{os.getenv('POSTGRES_PASSWORD', 'postgres')}@"
        f"{os.getenv('POSTGRES_HOST', 'localhost')}:{os.getenv('POSTGRES_PORT', '5432')}/"
        f"{os.getenv('POSTGRES_DB', 'saraang_db')}",
    )
    conn = await asyncpg.connect(dsn)
    try:
        row = await conn.fetchrow(
            "UPDATE users SET role = $1, is_active = TRUE WHERE lower(email) = $2 RETURNING id, name, email, role",
            clean_role,
            clean_email,
        )
        if not row:
            print(f"No user found with email '{clean_email}'. Sign in once via Google first.")
            return 1
        print(f"Updated #{row['id']} ({row['name']} <{row['email']}>) -> role='{row['role']}'")
        return 0
    finally:
        await conn.close()


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print("Usage: python promote_admin.py <email> <member|lead|admin>")
        raise SystemExit(1)
    raise SystemExit(asyncio.run(promote(sys.argv[1], sys.argv[2])))
