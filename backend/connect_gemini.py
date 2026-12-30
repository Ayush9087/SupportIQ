"""Interactive local Gemini setup. No keys in shell arguments or error messages."""

import os
import re
import sys
import tempfile
from getpass import getpass
from pathlib import Path

import httpx
from dotenv import dotenv_values, set_key

from .agent import generate

CONFIG = Path(__file__).resolve().parents[1] / ".env"
DEFAULT_MODEL = "gemini-3.1-flash-lite"


def verify(key, model):
    tools = [
        {
            "name": "search_policy",
            "description": "Find the shipping policy.",
            "parameters": {
                "type": "OBJECT",
                "properties": {"topic": {"type": "STRING", "enum": ["delivery"]}},
                "required": ["topic"],
            },
        }
    ]
    call = generate(
        "Find the shipping policy using search_policy.", tools, key=key, model=model
    )["functionCall"]
    if call.get("name") != "search_policy" or call.get("args") != {"topic": "delivery"}:
        raise ValueError("Unexpected tool response")
    generate(
        "Policy: Shipping takes 3 days. How long is shipping? Answer in one sentence.",
        key=key,
        model=model,
    )


def main():
    if not sys.stdin.isatty():
        print("Open connect-gemini.cmd on your computer.")
        return
    if not CONFIG.exists():
        print("Set up the local .env first.")
        return
    original = CONFIG.read_bytes()
    cfg = dotenv_values(CONFIG)
    model = cfg.get("GEMINI_MODEL") or DEFAULT_MODEL
    if not re.fullmatch(r"gemini-[a-zA-Z0-9._-]+", model):
        print("Check GEMINI_MODEL in .env. Use a model ID without the models/ prefix.")
        return
    print("SupportIQ | Gemini setup |", model)
    print("Get your Gemini key at https://aistudio.google.com/apikey")
    print(
        "Two short synthetic requests will test Google Gemini. Usage may incur charges."
    )
    print("When enabled, live questions and matching policy excerpts go to Google.")
    print("Use fictional data. Keep your local .env private.")
    if cfg.get("GEMINI_API_KEY"):
        print("A successful test will replace the existing Gemini key.")
    if input("Type ENABLE to continue or press Enter to cancel: ").strip() != "ENABLE":
        print("Cancelled. No changes made.")
        return
    key = getpass("Paste Gemini API key (hidden), then press Enter: ").strip()
    if not re.fullmatch(r"[A-Za-z0-9_.=-]{20,512}", key) or key.startswith(
        ("sb_", "sk-")
    ):
        print("Use only the Gemini key from Google AI Studio. No changes made.")
        return
    print("Checking function calling and text generation...")
    try:
        verify(key, model)
    except httpx.HTTPStatusError as exc:
        code = exc.response.status_code
        hint = {
            400: "Check the key and model compatibility.",
            401: "Check the API key.",
            403: "Check project permissions and key restrictions.",
            404: "Check model availability in AI Studio.",
            429: "Check your project's quota and rate limits before retrying.",
            503: "Model busy. Try again later.",
        }.get(code, "Check Gemini API availability.")
        print("Gemini HTTP", code, "-", hint, "No changes made.")
        return
    except httpx.HTTPError:
        print("Could not reach Google. Check the network. No changes made.")
        return
    except (ValueError, KeyError, IndexError, TypeError):
        print("Model did not complete both checks. No changes made.")
        return
    with tempfile.TemporaryDirectory(dir=CONFIG.parent) as folder:
        draft = Path(folder) / ".env"
        draft.write_bytes(original)
        set_key(str(draft), "GEMINI_MODEL", model)
        set_key(str(draft), "GEMINI_API_KEY", key)
        if CONFIG.read_bytes() != original:
            print("Settings changed during setup. Run setup again.")
            return
        os.replace(draft, CONFIG)
    print("Gemini verified and saved. Restart SupportIQ to activate it.")


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        print("Cancelled.")
    except Exception as exc:  # noqa: BLE001 - never expose sensitive exception details
        print("Setup stopped. Error type:", type(exc).__name__)
