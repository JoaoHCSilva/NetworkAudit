FROM node:25-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY app.ts ./
COPY app ./app
COPY frontend ./frontend
COPY modules ./modules
COPY routes ./routes


EXPOSE 3000

CMD ["node", "app.ts"]