FROM node:25-slim

# set workdir to /app
WORKDIR /app

# copy package files first for caching
COPY package*.json ./
RUN npm ci --omit=dev

COPY app.ts ./
COPY app ./app
COPY frontend ./frontend
COPY modules ./modules
COPY routes ./routes

# build frontend
RUN cd frontend && npm ci && npm run build

EXPOSE 3000

CMD ["node", "app.ts"]