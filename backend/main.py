from contextlib import asynccontextmanager
from datetime import date
import os, json, io, threading
from typing import Literal
from fastapi import FastAPI, Depends, HTTPException, Header, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.responses import JSONResponse
from pydantic import BaseModel, Field, ConfigDict
import httpx
from pypdf import PdfReader
from . import db, agent, search, evaluate


@asynccontextmanager
async def lifespan(app):
    with db.connection_pool():
        db.setup()
        threading.Thread(target=search.index, daemon=True).start()
        yield


app = FastAPI(title="SupportIQ", lifespan=lifespan)
if not db.CLOUD:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])

    @app.middleware("http")
    async def local_only(request, call_next):
        if request.client and request.client.host not in {"127.0.0.1", "::1", "testclient"}:
            return JSONResponse({"detail": "Demo is local only."}, status_code=403)
        return await call_next(request)

if os.getenv("WEB_ORIGIN"):
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[os.environ["WEB_ORIGIN"]],
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "Authorization"],
    )


@app.get("/api/config")
def config():
    return dict(
        mode=db.MODE,
        url=os.getenv("SUPABASE_URL") if db.CLOUD else None,
        key=os.getenv("SUPABASE_PUBLISHABLE_KEY") if db.CLOUD else None,
        ai="Gemini" if agent.gemini_ready() else "Local",
        hybrid=search.encoder is not None,
    )


def user(authorization: str = Header("")):
    if not db.CLOUD:
        return dict(id="demo-0", name="Ayush Panchal", admin=True)
    if not authorization.startswith("Bearer "):
        raise HTTPException(401, "Log in to continue.")
    try:
        r = httpx.get(
            os.environ["SUPABASE_URL"].rstrip("/") + "/auth/v1/user",
            headers={
                "apikey": os.environ["SUPABASE_PUBLISHABLE_KEY"],
                "Authorization": authorization,
            },
            timeout=8,
        )
        r.raise_for_status()
        info = r.json()
    except httpx.HTTPError:
        raise HTTPException(401, "Could not verify this session. Please sign in again.")
    owner = info["id"]
    name = (
        info.get("user_metadata", {}).get("full_name")
        or info.get("email", "Customer").split("@")[0]
    )
    with db.connect(single=True) as c:
        c.run(
            "insert into profiles values(?,?) on conflict(id) do nothing",
            owner,
            str(name)[:80],
        )
    return dict(
        id=owner, name=str(name)[:80], admin=owner == os.getenv("ADMIN_USER_ID")
    )


def admin(u=Depends(user)):
    if not u["admin"]:
        raise HTTPException(403, "Administrator access required.")
    return u


@app.get("/api/home")
def home(u=Depends(user)):
    with db.connect() as c:
        orders = c.rows(db.ORDER_SQL + " where o.owner=? order by o.id", u["id"])
        docs = c.rows("select id,title,body from documents order by title")
        messages = c.rows(
            "select * from messages where owner=? order by created", u["id"]
        )
        for m in messages:
            m["reply"] = json.loads(m["reply"])
        tickets = c.rows(
            "select * from tickets where owner=? order by created desc", u["id"]
        )
    return dict(
        profile=u,
        orders=orders,
        docs=docs,
        messages=messages,
        tickets=tickets,
        config=config(),
    )


class Form(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Query(Form):
    question: str = Field(min_length=1, max_length=650)
    thread: str = Field(pattern=r"^[a-zA-Z0-9-]{1,64}$")
    order_id: str = Field(default="", pattern=r"^(ORD[0-9]{4,8})?$")


@app.post("/api/ask")
def ask(body: Query, u=Depends(user)):
    reply = agent.ask(u["id"], body.question, body.order_id)
    created = db.now()
    with db.connect(single=True) as c:
        key = db.uid()
        c.run(
            "insert into messages values(?,?,?,?,?,?,null)",
            key,
            u["id"],
            body.thread,
            body.question,
            json.dumps(reply),
            created,
        )
    return dict(
        id=key, owner=u["id"], thread=body.thread, question=body.question,
        reply=reply, created=created, feedback=None,
    )


class Rating(Form):
    value: Literal[-1, 0, 1]


@app.post("/api/feedback/{key}")
def feedback(key: str, rating: Rating, u=Depends(user)):
    with db.connect(single=True) as c:
        if not c.run(
            "update messages set feedback=? where id=? and owner=?",
            rating.value,
            key,
            u["id"],
        ).rowcount:
            raise HTTPException(404, "Unknown message.")
    return {"saved": True}


class Ticket(Form):
    message: str = Field(min_length=1, max_length=64)
    details: str = Field(min_length=4, max_length=1000)
    confirmed: Literal[True]


@app.post("/api/tickets")
def create_ticket(body: Ticket, u=Depends(user)):
    with db.connect() as c:
        m = c.one(
            "select question,reply from messages where owner=? and id=?",
            u["id"],
            body.message,
        )
        if not m:
            raise HTTPException(404, "Unknown message.")
        item = json.loads(m["reply"])["order"]
        oid = item["id"] if item else None
        c.run(
            "insert into tickets values(?,?,?,?,?,?,?,?,?) on conflict(message) do nothing",
            "T-" + db.uid()[:8].upper(),
            u["id"],
            body.message,
            oid,
            m["question"][:100],
            body.details,
            "Open",
            "",
            db.now(),
        )
        return c.one("select * from tickets where message=?", body.message)


@app.get("/api/admin")
def console(u=Depends(admin)):
    with db.connect() as c:
        return dict(
            orders=c.rows(db.ORDER_SQL + " order by o.id"),
            customers=c.rows("select id,name from profiles order by id"),
            tickets=c.rows("select * from tickets order by created desc"),
            logs=[
                dict(feedback=m["feedback"], ms=json.loads(m["reply"])["ms"])
                for m in c.rows("select feedback,reply from messages")
            ],
        )


class TicketUpdate(Form):
    note: str = Field(min_length=1, max_length=1200)
    status: Literal["Open", "In review", "Resolved"]


@app.patch("/api/admin/tickets/{key}")
def update(key: str, body: TicketUpdate, u=Depends(admin)):
    with db.connect() as c:
        if not c.run(
            "update tickets set status=?,note=? where id=?", body.status, body.note, key
        ).rowcount:
            raise HTTPException(404, "Ticket not found.")
    return {"saved": True}


class OrderUpdate(Form):
    status: Literal["Processing", "In transit", "Delayed", "Delivered", "Cancelled"]


@app.patch("/api/admin/orders/{key}")
def update_order(key: str, body: OrderUpdate, u=Depends(admin)):
    with db.connect() as c:
        if not c.run(
            "update orders set status=?,delivered=case when ?='Delivered' then coalesce(delivered,?) else null end where id=?",
            body.status,
            body.status,
            str(date.today()),
            key,
        ).rowcount:
            raise HTTPException(404, "Order not found.")
    return {"saved": True}


@app.post("/api/admin/policies")
def policy(file: UploadFile, u=Depends(admin)):
    raw = file.file.read(3_000_001)
    if len(raw) > 3_000_000 or not raw.startswith(b"%PDF"):
        raise HTTPException(422, "Choose a text PDF under 3 MB.")
    try:
        reader = PdfReader(io.BytesIO(raw))
        if len(reader.pages) > 25:
            raise ValueError()
        text = "\n".join((page.extract_text() or "") for page in reader.pages).strip()
        if not 10 <= len(text) <= 40000:
            raise ValueError()
    except Exception:
        raise HTTPException(
            422, "Upload a readable PDF with 1–25 pages and 10–40,000 text characters."
        )
    key = db.uid()
    path = None
    if db.CLOUD and os.getenv("SUPABASE_SERVICE_ROLE_KEY"):
        path = key + ".pdf"
        token = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
        res = httpx.post(
            os.environ["SUPABASE_URL"].rstrip("/")
            + "/storage/v1/object/supportiq-policies/"
            + path,
            headers={
                "Authorization": "Bearer " + token,
                "apikey": token,
                "Content-Type": "application/pdf",
            },
            content=raw,
            timeout=25,
        )
        if not res.is_success:
            raise HTTPException(
                502, "Could not archive PDF. Check the private Storage bucket."
            )
    with db.connect() as c:
        db.add_doc(c, key, (file.filename or "Policy.pdf")[:-4][:100], text, path)
    threading.Thread(target=search.index, daemon=True).start()
    return {"id": key}


@app.post("/api/admin/evaluate")
def evaluations(u=Depends(admin)):
    return evaluate.run()


if (db.ROOT / "dist").is_dir():
    app.mount("/", StaticFiles(directory=db.ROOT / "dist", html=True), name="web")
