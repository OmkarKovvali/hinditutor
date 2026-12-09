FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/voice-relay/package.json packages/voice-relay/
COPY packages/web/package.json packages/web/
COPY packages/mcp/package.json packages/mcp/

RUN npm install --no-audit --no-fund --no-package-lock

COPY packages ./packages
RUN npm run build --workspace=@hinditutor/web

ENV VOICE_RELAY_PORT=3001
ENV HINDITUTOR_DATA_DIR=/app/data
EXPOSE 3001

CMD ["npx", "tsx", "packages/voice-relay/src/server.ts"]
