import os, sqlite3
from contextlib import contextmanager
from datetime import date, timedelta, datetime, timezone
from pathlib import Path
from uuid import uuid4
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")
MODE = os.getenv("APP_MODE", "demo")
if MODE not in ("demo", "supabase"):
    raise RuntimeError("Choose demo or supabase in APP_MODE.")
CLOUD = MODE == "supabase"
if CLOUD and not all(
    os.getenv(k) for k in ("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "DATABASE_URL")
):
    raise RuntimeError(
        "Set Supabase URL, publishable key and server DATABASE_URL first."
    )
DB_PATH = Path(os.getenv("SUPPORTIQ_DEMO_DB", ROOT / ".local" / "support.sqlite"))


_pool = None


def _configure_session(con):
    # The app uses direct Postgres or the Supabase Session pooler.
    con.execute("set search_path = supportiq, extensions, public")


@contextmanager
def connection_pool():
    """Bound connections to the API lifespan. CLI scripts still connect directly."""
    global _pool
    if not CLOUD:
        yield
        return
    from psycopg.rows import dict_row
    from psycopg_pool import ConnectionPool

    with ConnectionPool(
        os.environ["DATABASE_URL"],
        kwargs={
            "row_factory": dict_row,
            "prepare_threshold": None,
            "connect_timeout": 10,
            "sslmode": "require",
            "autocommit": True,
        },
        configure=_configure_session,
        check=ConnectionPool.check_connection,
        min_size=1,
        max_size=4,
        timeout=15,
        open=False,
    ) as pool:
        _pool = pool
        try:
            yield
        finally:
            _pool = None


def uid():
    return uuid4().hex


def now():
    return datetime.now(timezone.utc).isoformat()


class DB:
    def __init__(self, con):
        self.con = con

    def run(self, sql, *args):
        return self.con.execute(sql.replace("?", "%s") if CLOUD else sql, args)

    def rows(self, sql, *args):
        return [dict(r) for r in self.run(sql, *args).fetchall()]

    def one(self, sql, *args):
        r = self.run(sql, *args).fetchone()
        return dict(r) if r else None


@contextmanager
def connect(*, single=False):
    if CLOUD and _pool is not None:
        with _pool.connection() as con:
            if single:
                yield DB(con)
            else:
                with con.transaction():
                    yield DB(con)
        return
    if CLOUD:
        import psycopg
        from psycopg.rows import dict_row

        con = psycopg.connect(
            os.environ["DATABASE_URL"],
            row_factory=dict_row,
            prepare_threshold=None,
            connect_timeout=10,
            sslmode="require",
        )
    else:
        DB_PATH.parent.mkdir(exist_ok=True, parents=True)
        con = sqlite3.connect(DB_PATH, timeout=15)
        con.row_factory = sqlite3.Row
        con.execute("pragma foreign_keys=on")
    try:
        if CLOUD:
            con.execute("set local search_path = supportiq, extensions, public")
        yield DB(con)
        con.commit()
    except Exception:
        con.rollback()
        raise
    finally:
        con.close()


POLICIES = {
    "delivery": (
        "Shipping & delivery",
        "Standard shipping takes 3–5 business days. Track a shipment using your order number in My orders. If it has not arrived by the estimated date, open a delivery ticket for a carrier check.",
    ),
    "returns": (
        "Returns & exchanges",
        "Return or exchange unused items with original packaging within 7 days of delivery. The team checks the item's condition before approval. A return request does not issue a refund.",
    ),
    "refund": (
        "Refund timelines",
        "After your return passes inspection, refunds take 5–7 business days to reach the original payment method. If the credit is missing after 7 business days, open a refund ticket.",
    ),
    "cancel": (
        "Order cancellation",
        "Orders can be cancelled only while processing. Once shipped, wait for delivery and request a return instead. A support agent must confirm any cancellation.",
    ),
    "damaged": (
        "Damaged or wrong item",
        "Report a damaged, missing or incorrect item within 48 hours of delivery. Keep the packaging and photos of the item for the support team.",
    ),
    "payment": (
        "Payments & duplicate charges",
        "For a duplicate payment, check whether both charges settled. If both were posted, open a payment ticket with the order number. Never share your PIN, OTP or full card number.",
    ),
    "warranty": (
        "Product warranty",
        "Electronics include a 12-month warranty for manufacturing defects. Keep the invoice and open a warranty ticket. Accidental damage is excluded.",
    ),
    "address": (
        "Change delivery address",
        "You can request an address change while an order is processing. Once shipped, the delivery address cannot be changed. Contact support before dispatch.",
    ),
}


def add_doc(db, key, title, body, file_key=None):
    db.run("insert into documents values(?,?,?,?)", key, title, body, file_key)
    for i in range(0, len(body), 700):
        db.run(
            "insert into chunks values(?,?,?,null)",
            f"{key}-{i}",
            key,
            body[max(i - 100, 0) : i + 700],
        )


def setup():
    with connect() as db:
        if not CLOUD:
            schema = (ROOT / "supabase/schema.sql").read_text()
            schema = schema[
                schema.index("create table") : schema.index("do $block$")
            ].replace("vector(384)", "text")
            db.con.executescript(schema)
        if not db.one("select id from documents limit 1"):
            for key, (title, body) in POLICIES.items():
                add_doc(db, key, title, body)
        if CLOUD or db.one("select id from profiles limit 1"):
            return
        goods = [
            ("Studio Wireless Headphones", 4999, "audio"),
            ("Orbit Smartwatch", 3299, "watch"),
            ("Canvas Daypack", 1999, "bag"),
            ("Pulse Bluetooth Speaker", 2499, "audio"),
            ("Metro Running Shoes", 2799, "shoe"),
        ]
        for i in range(50):
            name, price, kind = goods[i % 5]
            db.run(
                "insert into products values(?,?,?,?)",
                f"P{i}",
                name + ("" if i < 5 else f" {i // 5 + 1}"),
                price + i // 5 * 100,
                kind,
            )
        today = date.today()
        for i in range(100):
            owner = f"demo-{i}"
            db.run(
                "insert into profiles values(?,?)",
                owner,
                f"Customer {i + 1}" if i else "Ayush Panchal",
            )
            for j, age in enumerate([2, 6, 1, 19, 8, 13, 26, 34, 48, 62]):
                state = [
                    "In transit",
                    "Delivered",
                    "Processing",
                    "Delivered",
                    "Delayed",
                    "Delivered",
                    "Cancelled",
                    "Delivered",
                    "Delivered",
                    "Delivered",
                ][j]
                start = today - timedelta(days=age)
                eta = start + timedelta(days=4)
                delivered = str(eta) if state == "Delivered" else None
                db.run(
                    "insert into orders values(?,?,?,?,?,?,?)",
                    f"ORD{1024 + i * 10 + j}",
                    owner,
                    f"P{(i * 3 + j) % 50}",
                    state,
                    str(start),
                    str(eta),
                    delivered,
                )


ORDER_SQL = (
    "select o.*,p.name,p.price,p.kind from orders o join products p on p.id=o.product"
)


def order(db, owner, oid):
    return db.one(ORDER_SQL + " where o.owner=? and o.id=?", owner, oid)
