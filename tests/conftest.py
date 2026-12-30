"""Select isolated local data before any test module imports backend.db."""

import os

os.environ.update(
    APP_MODE="demo",
    EMBEDDINGS="off",
    GEMINI_API_KEY="",
    GEMINI_MODEL="",
    DATABASE_URL="",
    SUPABASE_URL="",
    SUPABASE_PUBLISHABLE_KEY="",
    SUPABASE_SERVICE_ROLE_KEY="",
    ADMIN_USER_ID="",
)
