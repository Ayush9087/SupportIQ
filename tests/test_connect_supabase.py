from unittest.mock import MagicMock

import httpx
import psycopg
import pytest

from backend import connect_supabase as setup


@pytest.fixture
def wizard(monkeypatch, tmp_path):
    config = tmp_path / ".env"
    config.write_text(
        "APP_MODE=demo\nSUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co\n"
        "SUPABASE_POOLER_URI=postgresql://postgres.abcdefghijklmnopqrst:"
        "[YOUR-DATABASE-PASSWORD]@aws-1-eu-west-1.pooler.supabase.com:5432/postgres\n"
    )
    monkeypatch.setattr(setup, "CONFIG", config)
    monkeypatch.setattr(setup.sys.stdin, "isatty", lambda: True)
    monkeypatch.setattr(setup.httpx, "get", lambda *a, **k: httpx.Response(200))
    monkeypatch.setattr("builtins.input", lambda prompt: "")

    def run(first_password, *results):
        inputs = iter(["sb_publishable_demo", first_password, "second@pass"])
        monkeypatch.setattr(setup, "getpass", lambda prompt: next(inputs))
        monkeypatch.setattr(psycopg, "connect", MagicMock(side_effect=results))
        before = config.read_bytes()
        setup.main()
        assert config.read_bytes() == before

    return run


@pytest.mark.parametrize(
    "reason, code",
    [
        ("FATAL: Tenant or user not found", "DB_PROJECT"),
        ("connection timeout expired", "DB_TIMEOUT"),
        ("SSL error: certificate verify failed", "DB_TLS"),
        ("could not translate host name", "DB_DNS"),
        ("FATAL: too many clients already", "DB_BUSY"),
        ("connection refused", "DB_NETWORK"),
        ("unrecognized error", "DB_LOGIN"),
    ],
)
def test_login_diagnostic_without_sqlstate(wizard, capsys, reason, code):
    wizard("private-value", psycopg.OperationalError(reason + " private-value"))
    output = capsys.readouterr().out
    assert code in output
    assert "private-value" not in output


def test_reenter_password_after_rejection_then_cancel(wizard, capsys):
    error = psycopg.OperationalError("FATAL: password authentication failed for user")
    wizard("wrong", error, MagicMock())
    output = capsys.readouterr().out
    assert "DB_PASSWORD" in output
    assert "Cancelled" in output


def test_reprompt_locally_for_pasted_publishable_key(wizard, capsys):
    wizard("sb_publishable_demo", MagicMock())
    output = capsys.readouterr().out
    assert "API key" in output
    assert "Cancelled" in output
    assert "sb_publishable_demo" not in output
