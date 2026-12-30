import os

import httpx
import pytest
from dotenv import dotenv_values

from backend import agent


@pytest.fixture
def settings(monkeypatch):
    monkeypatch.setenv("GEMINI_MODEL", "gemini-3.1-flash-lite")
    monkeypatch.setenv("GEMINI_API_KEY", "fictional-private-key-123456")


def test_ignore_thoughts_and_combine_public_text(settings, monkeypatch):
    def reply(url, **kwargs):
        parts = [
            {"text": "Shipping "},
            {"text": "takes 3 days."},
            {"thought": True, "text": "hidden"},
        ]
        return httpx.Response(
            200,
            request=httpx.Request("POST", url),
            json={"candidates": [{"content": {"parts": parts}}]},
        )

    monkeypatch.setattr(httpx, "post", reply)
    assert agent.generate("How long?") == {"text": "Shipping takes 3 days."}


@pytest.mark.parametrize("status", [200, 403, 429])
def test_setup_saves_only_after_both_checks(
    settings, tmp_path, monkeypatch, capsys, status
):
    from backend import connect_gemini as setup

    config = tmp_path / ".env"
    original = (
        "APP_MODE=supabase\nDATABASE_URL=untouched\nGEMINI_API_KEY=\nGEMINI_MODEL=\n"
    )
    config.write_text(original)
    key = os.environ["GEMINI_API_KEY"]
    monkeypatch.setattr(setup, "CONFIG", config)
    monkeypatch.setattr(setup.sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(setup, "getpass", lambda prompt: key)
    monkeypatch.setattr("builtins.input", lambda prompt: "ENABLE")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("GEMINI_MODEL", "")

    def google(url, headers, json, **kwargs):
        assert key not in url and headers["x-goog-api-key"] == key
        assert "untouched" not in str(json)
        assert url.endswith("/gemini-3.1-flash-lite:generateContent")
        part = {"text": "Shipping takes 3 days."}
        if "tools" in json:
            part = {
                "functionCall": {"name": "search_policy", "args": {"topic": "delivery"}}
            }
        return httpx.Response(
            200 if "tools" in json else status,
            request=httpx.Request("POST", url),
            json={"candidates": [{"content": {"parts": [part]}}]},
        )

    monkeypatch.setattr(httpx, "post", google)
    setup.main()
    output = capsys.readouterr().out
    assert key not in output
    if status == 200:
        assert dotenv_values(config) == {
            "APP_MODE": "supabase",
            "DATABASE_URL": "untouched",
            "GEMINI_API_KEY": key,
            "GEMINI_MODEL": "gemini-3.1-flash-lite",
        }
    else:
        assert str(status) in output
        assert config.read_text() == original
