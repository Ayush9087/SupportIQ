# SupportIQ

A support workspace for an online store. Customers check an order, read the policy behind an answer and choose whether to send a ticket. An agent can reply from the admin console. There is no payment or fulfilment integration.

![Tracking a sample order in the local demo](docs/tracking.png)

## Interview demo

| Ask the assistant | What to show |
| --- | --- |
| Mera order ORD1024 kab aayega? | Order status, estimated delivery and the shipping source |
| Can I return ORD1025? | Return eligibility computed from the stored delivery date |
| Can I cancel ORD1026? | Processing order with a cancellation request option |
| Where is ORD1028? | Delayed delivery, original estimate and manual escalation |
| Track ORD9999 | Unknown order handled without exposing another account |

These examples assume the original seed statuses. Return eligibility changes with the date. The assistant can explain a policy and prepare a ticket. Customers confirm before sending.

## Windows quick start

1. Windows par **start.cmd** double-click karo. Server ready hone par [local app](http://127.0.0.1:8141) kholo. Pehle se chal raha ho toh seedha link kholo.
2. **Return an item** par click karo aur **Orbit Smartwatch** select karo. Reply mein order ka status aur policy source dekho. Demo dates pehli baar database banne ke din se start hoti hain.
3. **Create ticket → Confirm and send** se request banti hai. **Admin console → Tickets** mein ticket kholkar reply save karo.
4. **Customer view → My tickets** mein reply check karo. **Admin console → Evaluations** mein local test suite chala sakte ho.
5. Demo account shared hai. Isme sirf fictional data use karo. Demo ko public internet par host mat karo.

## How it works

- React, Vite and Tailwind provide the customer and admin screens. FastAPI serves the built UI and the API on one origin.
- LangGraph routes each question to a scoped order lookup or policy search. An explicit order number overrides the selected order. Access is checked against the user on the server. The assistant cannot write to the database through a tool call.
- The application stores eight starter policies, splits new text PDFs into overlapping excerpts, and searches them with BM25. With the optional 384-dimensional MiniLM encoder it also ranks by cosine similarity. Reciprocal-rank fusion combines the ranked results. Known policy intents prefer the relevant built-in article. SQLite stores local vectors and Supabase uses pgvector. The small-corpus approach scans excerpts and is intended for portfolio-sized datasets.
- With Gemini configured, the server requests a scoped tool call and generates the policy answer from the retrieved excerpt. Local mode uses routing rules and source text, with no generative model. Order details and return deadlines come from backend code. The explicit ticket endpoint checks ownership, requires confirmation and deduplicates by message.
- The admin reply replaces the previous note. Status is refreshed when opening the corresponding view. Return or cancellation eligibility is a recommendation. No money moves and no real order is cancelled.
- Demo DB is local at .local/support.sqlite. It contains 100 fictional customers, 50 products and 1,000 orders. The customer demo uses one account with ten orders. Its admin switch is for localhost only.

## Local development

Use Python 3.13 and a recent Node.js version with npm. In a fresh Windows checkout, run these commands in PowerShell from the project root.

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run build
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8141
~~~

After source changes, rebuild the frontend and restart the server. For frontend hot reload, run **npm.cmd run dev** in a second terminal. Vite uses port 5181 and proxies the API to 8141. Open [API docs](http://127.0.0.1:8141/docs) for request schemas. Stop a foreground process with Ctrl+C.

**Optional hybrid search** — install requirements-hybrid.txt in the venv. Set EMBEDDINGS=download in .env for the first run if MiniLM is not cached. This downloads model weights from Hugging Face. Subsequent runs can use EMBEDDINGS=cached. The backend starts keyword search immediately, then loads the model in the background. Refresh the page and click Demo mode to check readiness. EMBEDDINGS=off forces BM25.

## Connect accounts when ready

Copy .env.example to .env and edit only the local copy. Keep database passwords, tokens and service keys off Git and out of the React app. Never share them in chat.

1. **Gemini** — create a key in [Google AI Studio](https://aistudio.google.com/apikey). Run `connect-gemini.cmd`, type `ENABLE`, then paste the key into the hidden prompt. The setup checks tool calling and text generation with two fictional prompts before saving `GEMINI_API_KEY` and `GEMINI_MODEL` in the private local `.env`. It defaults to `gemini-3.1-flash-lite`. You can set a different compatible model ID in `.env` before running setup. Restart the backend, then ask a new policy question and check the provider label. Live questions and matching policy excerpts go to Google. Usage may incur charges. Use fictional inputs. If generation fails the UI marks the answer as a local fallback. [Function calling](https://ai.google.dev/gemini-api/docs/function-calling)
2. **Supabase** — run supabase/schema.sql in a fresh Supabase project's SQL editor. The private schema has RLS enabled with no browser grants. Use the schema owner's server-side Postgres connection string for DATABASE_URL and set SUPABASE_URL plus SUPABASE_PUBLISHABLE_KEY. Use an SSL-capable direct or session pooler connection. The API keeps one to four PostgreSQL connections per worker and sets the private schema on each session. Transaction pooling is incompatible with that session setting. Set APP_MODE=supabase. Restart the backend. [Connection options](https://supabase.com/docs/guides/database/connecting-to-postgres)
3. **Accounts** — sign up with a test email, complete any email confirmation, sign in and open the customer dashboard. The backend verifies the access token through Supabase Auth. Copy the administrator's user UUID to ADMIN_USER_ID and restart. The cloud database starts without demo customers or orders. Optionally replace the UUID placeholder in a private SQL Editor copy of `supabase/sample.sql` to seed 50 fictional products and 10 orders for one test account. Keep the placeholder in Git. Rerunning the script preserves existing orders and their dates. Test a second account to verify it cannot see them.
4. **PDF upload** — upload only public-facing store policies. All customers can read the extracted text. Use text PDFs under 3 MB, up to 25 pages and 40,000 characters. Scanned pages need OCR first. Store the optional legacy SUPABASE_SERVICE_ROLE_KEY server-side only if you want original PDFs archived in the private supportiq-policies bucket. Otherwise only the extracted text is retained.
5. **Hosting** — deploy only after configuring and testing cloud mode. For a single web service install Python dependencies, run npm ci and npm run build, then launch uvicorn backend.main:app --host 0.0.0.0 --port $PORT. For separate hosting set WEB_ORIGIN on the backend and VITE_API_BASE at frontend build time to their respective exact counterpart origins. Add usage limits, monitoring, redaction, retention controls and file-scanning before real customer use.

## Container deployment

The Dockerfile builds the React client and runs FastAPI as a non-root user. The container requires Supabase mode. Supply secrets at runtime using the host's environment settings. The default image uses BM25. For hybrid retrieval, build with `--build-arg HYBRID=1` and set `EMBEDDINGS=download` for initial model loading. Cache the model directory across restarts if the host supports persistent storage.

~~~sh
docker build -t supportiq .
docker run --rm --env-file .env.container -p 127.0.0.1:8142:8141 supportiq
~~~

Use a private, untracked `.env.container` with plain unquoted values for `APP_MODE=supabase`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL` and `ADMIN_USER_ID`. Add `GEMINI_API_KEY` and `GEMINI_MODEL` for live generation. Use port 8142 for this local container check. On a host, the process listens on the supplied `PORT`. Confirm `/api/config` reports Supabase mode and that signed-out requests to `/api/home` and `/api/admin` return HTTP 401. Configure the Supabase Auth site URL and allowed redirects for your deployment before inviting users.

## Verification

~~~powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe tests/mcp_smoke.py
.\node_modules\.bin\playwright.cmd test
~~~

The assistant timer measures routing, order lookup, retrieval and answer generation. Authentication, message persistence and browser rendering fall outside that timer. The chat appends the saved message returned by the API and refreshes order details from that reply.

The UI test requires Chrome and a current frontend build. It starts an isolated demo database and checks a return inquiry, policy excerpt, feedback, ticket, admin reply, evaluation and mobile navigation. The eval dashboard uses 20 fixed questions to check local source selection, expected phrases and tool selection. This is a regression suite, not an independent accuracy estimate. The Gemini contract test uses a fake provider.

## MCP tools

From the project root run the venv Python with **-m backend.mcp_server** as a stdio MCP client command. For a desktop client set the working directory to this project. The tools are lookup_order, search_policies and ticket_status. There are no write tools. The local default account is demo-0. In cloud mode set MCP_OWNER_ID only in a trusted operator's process for one verified user. Never expose this fixed-identity process as a shared service.

## Interview walkthrough

“Customer order number select karta hai. Server pehle ownership verify karta hai. Policy search se relevant paragraph milta hai aur app source bhi dikhati hai. Order aur refund ke facts database aur business rules se aate hain. Customer ki confirmation ke baad hi support ticket banta hai.”

Show one valid order, one inaccessible order and one unrelated question. Explain what failed, what the tests check and how the local assistant differs from a connected Gemini account.
