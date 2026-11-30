# syntax=docker/dockerfile:1.7
# ---------- bağımlılıklar ----------
FROM node:22-alpine AS bagimliliklar
WORKDIR /app
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json ./
RUN npm ci

# ---------- derleme ----------
FROM node:22-alpine AS derleme
WORKDIR /app
COPY --from=bagimliliklar /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_TENANT_MODE=subdomain
ARG NEXT_PUBLIC_ROOT_DOMAIN=localhost:3000
ARG NEXT_PUBLIC_PRODUCT_NAME="SwipeVerse ERP"
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone \
    NEXT_PUBLIC_TENANT_MODE=$NEXT_PUBLIC_TENANT_MODE \
    NEXT_PUBLIC_ROOT_DOMAIN=$NEXT_PUBLIC_ROOT_DOMAIN \
    NEXT_PUBLIC_PRODUCT_NAME=$NEXT_PUBLIC_PRODUCT_NAME
RUN npm run build

# ---------- çalıştırma ----------
FROM node:22-alpine AS calistir
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S erp && adduser -S erp -G erp
COPY --from=derleme /app/public ./public
COPY --from=derleme --chown=erp:erp /app/.next/standalone ./
COPY --from=derleme --chown=erp:erp /app/.next/static ./.next/static
# PDF yazı tipleri ve migration çalıştırıcısının bağımlılıkları (standalone izlemesi dışında kalabilir)
COPY --from=derleme /app/node_modules/pdfmake ./node_modules/pdfmake
COPY --from=derleme /app/node_modules/drizzle-orm ./node_modules/drizzle-orm
COPY --from=derleme /app/node_modules/postgres ./node_modules/postgres
COPY --from=derleme /app/drizzle ./drizzle
COPY --from=derleme /app/scripts/migrate.mjs ./scripts/migrate.mjs
USER erp
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1:3000/api/saglik || exit 1
# Önce migration'ları uygula, sonra sunucuyu başlat
CMD ["sh", "-c", "node scripts/migrate.mjs && node server.js"]
