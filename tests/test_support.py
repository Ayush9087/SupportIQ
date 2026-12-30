import pytest
from fastapi.testclient import TestClient
from backend import db, agent, search, mcp_server
from backend.main import app, user


@pytest.fixture()
def client(monkeypatch):
    assert not db.CLOUD, "Tests require the isolated SQLite demo database"
    monkeypatch.setattr(
        db, "DB_PATH", db.ROOT / ".local" / ("unit-" + db.uid() + ".sqlite")
    )
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    db.DB_PATH.unlink(missing_ok=True)


def ask(c, q):
    r = c.post("/api/ask", json={"question": q, "thread": "case-1"})
    assert r.status_code == 200
    return r.json()


def test_seeds(client):
    info = client.get("/api/admin").json()
    assert (len(info["orders"]), len(info["customers"])) == (1000, 100)
    assert len(client.get("/api/home").json()["orders"]) == 10
    db.setup()
    assert len(client.get("/api/home").json()["docs"]) == 8


def test_scope(client):
    assert ask(client, "Track ORD1034")["reply"]["order"] is None
    assert ask(client, "Track order #1024")["reply"]["order"]["status"] == "In transit"
    assert mcp_server.lookup_order("ORD1034").get("error")
    assert mcp_server.lookup_order("ORD1024")["id"] == "ORD1024"


def test_chat_response_matches_persisted_message(client):
    result = ask(client, "Mera order ORD1024 kab aayega?")
    saved = client.get("/api/home").json()["messages"][-1]
    assert result == saved
    reply = result["reply"]
    assert reply["order"]["eta"] in reply["answer"]
    assert reply["order"]["eta"] in reply["order_summary"]
    assert reply["answer"].startswith(reply["order_summary"])
    assert not ask(client, "Track ORD1034")["reply"].get("order_summary")


def test_confirmation(client):
    m = ask(client, "Can I return ORD1025?")
    assert "within the 7-day" in m["reply"]["answer"]
    assert m["reply"]["sources"][0]["document"] == "returns"
    assert "closed" in ask(client, "Return ORD1027")["reply"]["answer"]
    assert not client.get("/api/home").json()["tickets"]
    data = {"message": m["id"], "details": "Please check"}
    assert client.post("/api/tickets", json=data).status_code == 422
    data["confirmed"] = True
    t = client.post("/api/tickets", json=data).json()
    assert t == client.post("/api/tickets", json=data).json()
    assert t["order_id"] == "ORD1025"
    client.patch(
        "/api/admin/tickets/" + t["id"], json={"note": "Checked", "status": "Resolved"}
    ).raise_for_status()
    assert mcp_server.ticket_status(t["id"])["note"] == "Checked"
    app.dependency_overrides[user] = lambda: dict(id="demo-1", admin=False, name="Test")
    assert client.get("/api/admin").status_code == 403
    assert client.post("/api/tickets", json=data).status_code == 404
    assert client.post("/api/feedback/" + m["id"], json={"value": 1}).status_code == 404
    assert client.get("/api/home").json()["messages"] == []


def test_eval(client):
    rows = client.post("/api/admin/evaluate").json()["rows"]
    assert len(rows) == 20
    assert all(x["source"] and x["tool"] and x["content"] for x in rows)


def test_edge_cases(client):
    assert (
        "couldn’t verify"
        in ask(client, "Who won Wimbledon in 2024?")["reply"]["answer"]
    )
    assert "carrier" in ask(client, "Mera order #1028 kab aayega?")["reply"]["answer"]
    assert (
        client.post(
            "/api/admin/policies", files={"file": ("bad.pdf", b"bad")}
        ).status_code
        == 422
    )
    assert (
        client.post("/api/ask", json={"question": " ", "thread": "x"}).status_code
        == 422
    )
    assert "unavailable" in ask(client, "Cancel ORD1024")["reply"]["answer"]
    assert "request cancellation" in ask(client, "Cancel ORD1026")["reply"]["answer"]


def test_gemini_contract(client, monkeypatch):
    monkeypatch.setattr(agent, "gemini_ready", lambda: True)

    def fake(prompt, tools=None):
        if tools:
            return {
                "functionCall": {"name": "search_policy", "args": {"topic": "warranty"}}
            }
        return {"text": "Covered for 12 months."}

    monkeypatch.setattr(agent, "generate", fake)
    response = ask(client, "How long is the guarantee?")["reply"]
    assert response["provider"] == "Gemini"
    assert response["answer"] == "Covered for 12 months."
    monkeypatch.setattr(agent, "generate", lambda *a: {})
    assert (
        ask(client, "How long for a refund?")["reply"]["provider"] == "Local fallback"
    )


def test_uploaded_text(client):
    with db.connect() as c:
        db.add_doc(
            c,
            "winter",
            "Winter rewards",
            "Snowflake rewards are available every December.",
        )
    assert (
        ask(client, "Snowflake rewards?")["reply"]["sources"][0]["document"] == "winter"
    )
