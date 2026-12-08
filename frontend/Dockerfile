# ── Stage 1: build Vite app ──────────────────────────────────────────────────
FROM node:22-alpine AS builder
WORKDIR /app

# Accept API URL at build time for environments where the API is on a separate domain.
# Leave empty if nginx proxies /api (recommended — avoids CORS).
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ── Stage 2: serve with nginx ─────────────────────────────────────────────────
FROM nginx:1.27-alpine AS runner
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
