FROM node:22-bookworm-slim
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 python3-venv \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m venv /opt/venv
ENV PATH="/opt/venv/bin:${PATH}" \
    PYTHONUNBUFFERED=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    BACHATCOPILOT_API_ORIGIN=http://127.0.0.1:8000

COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY frontend/package.json frontend/package-lock.json frontend/
RUN npm ci --prefix frontend

COPY backend backend
COPY frontend frontend
COPY config config
COPY corpus corpus
COPY fixtures fixtures
COPY scripts/start-web.sh scripts/start-web.sh
RUN npm run build --prefix frontend && chown -R node:node /app/frontend/.next

USER node
ENV PORT=10000
EXPOSE 10000
CMD ["bash", "scripts/start-web.sh"]
