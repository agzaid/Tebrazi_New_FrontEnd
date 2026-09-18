# 🚀 Tebrazi — Deployment Guide

> Production deployment instructions for Tebrazi by MicroMind.

---

## Production Checklist

Before deploying, verify:

- [x] All features tested locally (Live QA: 46/46 passed)
- [x] Security hardening applied (helmet, rate limiting, CORS)
- [ ] Environment variables configured for production
- [ ] PostgreSQL instance provisioned
- [ ] SSL certificate obtained
- [ ] Domain DNS configured
- [ ] Database backup strategy in place
- [ ] Monitoring configured

---

## Option 1: Docker (Recommended)

### Prerequisites
- Docker 20+ and Docker Compose v2

### Quick Deploy

```bash
# 1. Clone the repository
git clone <repository-url>
cd Tebrazi

# 2. Configure environment
cp server/.env.example .env
# Edit .env with production values (see Environment Variables below)

# 3. Start everything
docker compose up -d

# 4. Run database migrations
docker compose exec app npx prisma migrate deploy

# 5. Seed initial data (optional — for demo)
docker compose exec app npm run prisma:seed
```

**That's it.** The app is running at `http://localhost:3000`.

### Docker Services

| Service | Image | Port | Purpose |
|---------|-------|------|---------|
| `db` | `postgres:16-alpine` | 5432 | Database with persistent volume |
| `app` | Multi-stage Dockerfile | 3000 | API + built frontend |

### Docker Commands

```bash
# View logs
docker compose logs -f app

# Restart
docker compose restart app

# Rebuild after code changes
docker compose up -d --build app

# Stop everything
docker compose down

# Stop and remove data (⚠️ deletes database)
docker compose down -v
```

---

## Option 2: VPS / Bare Metal (PM2)

### Prerequisites
- Ubuntu 22.04+ or CentOS 8+
- Node.js 18+, npm 9+
- PostgreSQL 14+
- PM2 (`npm install -g pm2`)

### Setup

```bash
# 1. Clone and install
git clone <repository-url>
cd Tebrazi
cd server && npm ci --production
cd ../client && npm ci && npm run build

# 2. Configure
cp server/.env.example server/.env
# Edit server/.env with production values

# 3. Database
cd server
npx prisma migrate deploy
npm run prisma:seed  # optional

# 4. Start with PM2
cd ..
pm2 start ecosystem.config.js --env production
pm2 save
pm2 startup  # auto-start on reboot
```

### PM2 Commands

```bash
pm2 status          # Process list
pm2 monit           # Real-time dashboard
pm2 logs tebrazi-api # Stream logs
pm2 restart all     # Restart
pm2 reload all      # Zero-downtime reload
```

---

## Option 3: Cloud PaaS

### Railway (Recommended PaaS)

1. Push code to GitHub
2. Connect repository in [Railway](https://railway.app)
3. Add PostgreSQL plugin
4. Set environment variables in Railway dashboard
5. Deploy

### Render

1. Create a **Web Service** from your GitHub repo
2. Build command: `cd client && npm install && npm run build && cd ../server && npm install && npx prisma generate`
3. Start command: `cd server && npx prisma migrate deploy && node src/index.js`
4. Add a **PostgreSQL** database
5. Set `DATABASE_URL` from Render's connection string

### Vercel + Railway (Split)

| Service | Platform | Purpose |
|---------|----------|---------|
| Frontend | Vercel | Static React hosting |
| Backend | Railway | Express API |
| Database | Railway | PostgreSQL |

> **Note:** Split deployment requires configuring `VITE_API_URL` in the client to point to the Railway backend URL.

---

## Environment Variables (Production)

| Variable | Required | Example |
|----------|----------|---------|
| `DATABASE_URL` | ✅ | `postgresql://user:pass@host:5432/tebrazi` |
| `JWT_SECRET` | ✅ | Random 64+ char string |
| `JWT_EXPIRES_IN` | ✅ | `7d` |
| `NODE_ENV` | ✅ | `production` |
| `PORT` | ❌ | `3000` |
| `CORS_ORIGIN` | ✅ | `https://tebrazi.yourdomain.com` |
| `AI_API_URL` | ❌ | `https://dev.aimicromind.com` |
| `AI_API_KEY` | ❌ | Your MicroMind key |
| `RESEND_API_KEY` | ❌ | For email notifications |
| `CLIENT_URL` | ❌ | `https://tebrazi.yourdomain.com` |

Generate a secure JWT secret:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Database Migrations

```bash
# Production — apply pending migrations (no data loss)
npx prisma migrate deploy

# Check migration status
npx prisma migrate status

# Open visual database browser
npx prisma studio
```

> ⚠️ **Never run `prisma migrate dev` in production.** Use `migrate deploy` only.

---

## SSL / HTTPS (Nginx Reverse Proxy)

### Install Nginx + Certbot

```bash
sudo apt install nginx certbot python3-certbot-nginx
```

### Nginx Config

```nginx
server {
    listen 80;
    server_name tebrazi.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### Enable SSL

```bash
sudo certbot --nginx -d tebrazi.yourdomain.com
```

Certbot auto-renews the certificate. Verify:
```bash
sudo certbot renew --dry-run
```

---

## Monitoring

### Health Check

```bash
curl http://localhost:3000/api/health
# Returns: { "status": "ok", "timestamp": "...", "version": "1.0.0" }
```

### PM2 Monitoring

```bash
pm2 monit                    # Real-time CPU/memory dashboard
pm2 logs tebrazi-api --lines 100  # Recent logs
```

### Docker Monitoring

```bash
docker compose logs -f app   # Stream app logs
docker stats                 # CPU/memory per container
```

### Uptime Monitoring (External)

Set up a free uptime monitor (e.g., [UptimeRobot](https://uptimerobot.com)):
- URL: `https://tebrazi.yourdomain.com/api/health`
- Interval: 5 minutes
- Alert: Email/Slack on downtime

---

## Backup Strategy

### Database Backup

```bash
# Manual backup
pg_dump -U tebrazi -h localhost tebrazi > backup_$(date +%Y%m%d).sql

# Restore from backup
psql -U tebrazi -h localhost tebrazi < backup_20260427.sql
```

### Automated Daily Backup (cron)

```bash
crontab -e
# Add:
0 2 * * * pg_dump -U tebrazi tebrazi | gzip > /backups/tebrazi_$(date +\%Y\%m\%d).sql.gz
```

---

## Serving Static Frontend in Production

The Dockerfile copies the built client into `./public`. To serve it from Express, add this **after** all API routes in `server/src/index.js`:

```javascript
// Serve built client in production
if (process.env.NODE_ENV === 'production') {
    const path = require('path');
    app.use(express.static(path.join(__dirname, '../public')));
    app.get('*', (req, res) => {
        res.sendFile(path.join(__dirname, '../public', 'index.html'));
    });
}
```

> This enables client-side routing (React Router) to work with direct URL access in production.

---

<p align="center">
  Built with ❤️ by <strong>MicroMind</strong>
</p>
