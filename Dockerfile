# syntax=docker/dockerfile:1

# ==========================================
# Stage 1: Build do Frontend (Vue 3 + Vite)
# ==========================================
FROM node:25-slim AS frontend-builder

WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build


# ==========================================
# Stage 2: Dependências de Produção (Backend)
# ==========================================
FROM node:25-slim AS backend-deps

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev


# ==========================================
# Stage 3: Desenvolvimento (Opcional — target: development)
# ==========================================
FROM node:25-slim AS development

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends iputils-ping \
    && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY . .

ENV NODE_ENV=development \
    PORT=3000

EXPOSE 3000

CMD ["npm", "run", "dev"]


# ==========================================
# Stage 4: Produção (Padrão — enxuto, non-root, healthcheck)
# ==========================================
FROM node:25-slim AS production

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends iputils-ping \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=3000

COPY --from=backend-deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json app.ts ./
COPY --chown=node:node app ./app
COPY --chown=node:node routes ./routes
COPY --from=frontend-builder --chown=node:node /app/frontend/dist ./frontend/dist

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "app.ts"]
