FROM node:22-bookworm-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY vite.config.js index.html ./
COPY frontend ./frontend
COPY public ./public
RUN npm run build

FROM python:3.13-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 APP_MODE=supabase PORT=8141
COPY requirements.txt requirements-hybrid.txt ./
ARG HYBRID=0
RUN pip install --no-cache-dir -r requirements.txt && \
    if [ "$HYBRID" = "1" ]; then \
      pip install --no-cache-dir torch --index-url https://download.pytorch.org/whl/cpu && \
      pip install --no-cache-dir -r requirements-hybrid.txt; \
    fi
RUN useradd --create-home --uid 10001 supportiq
COPY backend ./backend
COPY supabase/schema.sql ./supabase/schema.sql
COPY --from=frontend /app/dist ./dist
USER supportiq
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD python -c "import os,urllib.request; urllib.request.urlopen('http://127.0.0.1:'+os.environ['PORT']+'/api/config',timeout=3).close()"
CMD ["sh", "-c", "test \"$APP_MODE\" = supabase || exit 1; exec python -m uvicorn backend.main:app --host 0.0.0.0 --port \"$PORT\""]
