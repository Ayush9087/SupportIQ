import { defineConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
export default defineConfig({
  testDir: "tests",
  timeout: 45000,
  use: { channel: "chrome", baseURL: "http://127.0.0.1:8148" },
  webServer: {
    command:
      (process.platform === "win32"
        ? ".venv\\Scripts\\python.exe"
        : ".venv/bin/python") +
      " -m uvicorn backend.main:app --port 8148 --host 127.0.0.1",
    url: "http://127.0.0.1:8148/api/config",
    env: {
      APP_MODE: "demo",
      SUPPORTIQ_DEMO_DB: ".local/test-" + randomUUID() + ".sqlite",
      EMBEDDINGS: "off",
      GEMINI_API_KEY: "",
    },
  },
});
