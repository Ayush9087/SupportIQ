"""Local, interactive Supabase onboarding. No secrets in arguments or logs."""

import os
import re
import sys
import tempfile
from getpass import getpass
from pathlib import Path
from urllib.parse import quote, urlsplit

import httpx
import psycopg
from dotenv import dotenv_values, set_key

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / ".env"


def session_host(ref, pasted):
    # Only accept the displayed Session pooler host, never arbitrary URI parameters.
    cleaned = re.sub(r"\[YOUR-(?:DATABASE-)?PASSWORD\]", "placeholder", pasted.strip())
    uri = urlsplit(cleaned)
    host = uri.hostname or ""
    if (
        uri.scheme not in ("postgresql", "postgres")
        or not re.fullmatch(r"aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com", host)
        or uri.username != "postgres." + ref
        or uri.port != 5432
        or uri.path != "/postgres"
    ):
        raise ValueError("Invalid session pooler")
    return host


def connection_uri(ref, pasted, password):
    host = session_host(ref, pasted)
    if not password:
        raise ValueError("Missing password")
    return (
        f"postgresql://postgres.{ref}:{quote(password, safe='')}@{host}:5432/postgres"
    )


def save_config(key, uri):
    with tempfile.TemporaryDirectory(dir=ROOT / ".local") as temp:
        draft = Path(temp) / ".env"
        draft.write_bytes(CONFIG.read_bytes())
        for name, value in [
            ("SUPABASE_PUBLISHABLE_KEY", key),
            ("DATABASE_URL", uri),
            ("APP_MODE", "supabase"),
        ]:
            set_key(str(draft), name, value)
        os.replace(draft, CONFIG)


def login_error(exc):
    # libpq often returns no SQLSTATE during startup. Never echo the raw exception.
    msg = str(exc).lower()
    if "tenant or user not found" in msg or "tenant not found" in msg:
        return "DB_PROJECT", "Check the project's Session pooler URI in Connect."
    if exc.sqlstate == "53300" or any(
        part in msg
        for part in ("too many clients", "max client", "maxclients", "circuit breaker")
    ):
        return "DB_BUSY", "Pooler temporarily unavailable. Wait before retrying."
    if exc.sqlstate == "28P01" or any(
        part in msg
        for part in (
            "password authentication failed",
            "invalid password",
            "wrong password",
        )
    ):
        return (
            "DB_PASSWORD",
            "Password rejected. Use the original project database password.",
        )
    if any(
        part in msg
        for part in ("translate host", "getaddrinfo", "resolve host", "name resolution")
    ):
        return (
            "DB_DNS",
            "Cannot resolve the pooler host. Check DNS or try another network.",
        )
    if "timeout" in msg or "timed out" in msg:
        return (
            "DB_TIMEOUT",
            "Pooler timed out. Check project status and network access to port 5432.",
        )
    if "certificate" in msg or "ssl error" in msg or "tls error" in msg:
        return "DB_TLS", "Secure connection failed. Check the certificate and network."
    if any(
        part in msg
        for part in ("refused", "unreachable", "connection reset", "network is down")
    ):
        return "DB_NETWORK", "Check access to the Session pooler on port 5432."
    return "DB_LOGIN", "Login failed. Check project status and Session pooler settings."


def database_login(ref, pasted, key):
    print(
        "Enter the project's database password exactly as created, without URL encoding."
    )
    for attempt in range(2):
        password = getpass("Database password (Enter to cancel): ")
        if not password:
            print("Cancelled. No changes made.")
            return None
        if password == key:
            print("DB_PASSWORD - You pasted the API key. Use the database password.")
            continue
        uri = connection_uri(ref, pasted, password)
        try:
            con = psycopg.connect(
                uri, sslmode="require", connect_timeout=12, prepare_threshold=None
            )
            return con, uri
        except psycopg.Error as exc:
            code, hint = login_error(exc)
            print(code, "-", hint, "SQLSTATE:", exc.sqlstate or "unavailable")
            if code != "DB_PASSWORD":
                return None
            if attempt == 0:
                print("You can try once more.")
    return None


def main():
    if not sys.stdin.isatty():
        print("Open connect-supabase.cmd directly on your computer.")
        return
    cfg = dotenv_values(CONFIG)
    url = (cfg.get("SUPABASE_URL") or "").rstrip("/")
    match = re.fullmatch(r"https://([a-z0-9]{20})\.supabase\.co", url)
    if not match:
        print("Set SUPABASE_URL in the local .env first.")
        return
    print("SupportIQ | Supabase project:", url)
    print("This checks your connection and asks before applying supabase/schema.sql.")
    print("Inputs are hidden. Paste each value and press Enter.")
    pasted = (cfg.get("SUPABASE_POOLER_URI") or "").strip()
    if pasted:
        try:
            host = session_host(match[1], pasted)
            print("Using saved Session pooler:", host)
        except ValueError:
            print("Saved Session pooler is invalid for this project. Copy a new URI.")
            pasted = ""
    if not pasted:
        pasted = getpass(
            "Connect > Session pooler URI (keep password placeholder): "
        ).strip()
    try:
        session_host(match[1], pasted)
    except ValueError:
        print("Choose Session pooler under Direct and copy the full postgresql:// URI.")
        print("The host should end in .pooler.supabase.com with port 5432.")
        return
    key = getpass("Publishable key (sb_publishable_...): ").strip()
    if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+", key):
        print("Use the publishable key from Settings > API Keys.")
        return
    try:
        response = httpx.get(
            url + "/auth/v1/settings", headers={"apikey": key}, timeout=12
        )
        if not response.is_success:
            print("Publishable key check failed. HTTP", response.status_code)
            return
    except httpx.HTTPError:
        print("Could not reach Supabase Auth. Check the network.")
        return
    print("Publishable key verified.")
    login = database_login(match[1], pasted, key)
    if login is None:
        return
    connection, uri = login
    stage = "database login"
    try:
        with connection as con:
            print("Auth and database login verified.")
            print("Setup creates a private supportiq schema with 7 tables, enables")
            print("pgvector and row-level security, and adds a private PDF bucket.")
            print(
                "The connection string including the password will be stored in .env."
            )
            print("Keep that local file private. No customer orders will be copied.")
            if (
                input(
                    "Type SETUP to apply to this project, or Enter to cancel: "
                ).strip()
                != "SETUP"
            ):
                print("Cancelled. No changes made.")
                return
            stage = "schema installation"
            con.execute((ROOT / "supabase/schema.sql").read_text(encoding="utf8"))
            for table in (
                "profiles",
                "products",
                "orders",
                "documents",
                "chunks",
                "messages",
                "tickets",
            ):
                con.execute(f"select 1 from supportiq.{table} limit 0")
    except psycopg.Error as exc:
        print(
            "Could not complete",
            stage,
            ". Error code:",
            exc.sqlstate or "connection failed",
        )
        return
    (ROOT / ".local").mkdir(exist_ok=True)
    save_config(key, uri)
    print("Setup complete. Restart SupportIQ to enable Supabase sign-in.")


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        print("Stopped.")
    except Exception as error:  # noqa: BLE001 - keep credentials out of CLI tracebacks
        print("Setup stopped. Error type:", type(error).__name__)
