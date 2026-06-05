# ============================================
# Tebrazi — Production Dockerfile
# Multi-stage build: Client (Vite) + Server (Express)
# ============================================

# ── Stage 1: Build Client ──────────────────────
FROM node:18-alpine AS client-build

WORKDIR /app/client

# Install dependencies first (cache layer)
COPY client/package.json client/package-lock.json* ./
RUN npm install

# Copy source and build
COPY client/ ./
RUN npm run build

# ── Stage 2: Production Server ─────────────────
FROM node:18-alpine AS production

WORKDIR /app

# Install dumb-init + native build tools (bcrypt needs python3, make, g++)
RUN apk add --no-cache dumb-init python3 make g++

# Copy server package files and install production deps
COPY server/package.json server/package-lock.json* ./
RUN npm install --omit=dev

# Copy Prisma schema and generate client
COPY server/prisma ./prisma
RUN npx prisma generate

# Copy server source
COPY server/src ./src

# Copy built client from Stage 1
COPY --from=client-build /app/client/dist ./public

# Create non-root user for security
RUN addgroup -g 1001 -S tebrazi && \
    adduser -S tebrazi -u 1001 -G tebrazi
USER tebrazi

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3000/api/health || exit 1

# Start server with dumb-init (handles SIGTERM gracefully)
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "src/index.js"]
