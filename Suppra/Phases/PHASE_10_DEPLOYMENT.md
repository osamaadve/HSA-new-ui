# 🚀 Phase 10: Production Deployment

**Status:** 🟡 10% Complete  
**Hours Remaining:** 26-40 hours  
**Required For:** All packages  
**Priority:** 🔴 HIGH

---

## 📋 Overview

Self-hosted production deployment on VPS for cost-effective operation.

---

## 🔧 Implementation Tasks

### 10.1 VPS Setup (2-3 hours)

**Recommended Provider:** Hetzner Cloud

| Spec | Requirement |
|------|-------------|
| RAM | 8GB minimum |
| CPU | 4 vCPU |
| Storage | 80GB SSD |
| OS | Ubuntu 22.04 LTS |
| Cost | ~$15/month |

**Initial Setup:**
```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install essentials
sudo apt install -y git curl wget htop

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
sudo usermod -aG docker $USER

# Install Docker Compose
sudo apt install -y docker-compose-plugin

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs
```

### 10.2 Docker Configuration (4-6 hours)

**File to Create:** `deployment/docker-compose.yml`

```yaml
version: '3.8'

services:
  # PostgreSQL Database
  postgres:
    image: postgres:15
    restart: always
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: suppra
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  # Supabase Studio (Optional)
  supabase-studio:
    image: supabase/studio:latest
    restart: always
    environment:
      SUPABASE_URL: http://kong:8000
      STUDIO_PG_META_URL: http://postgres:5432
    ports:
      - "3001:3000"
    depends_on:
      - postgres

  # Next.js Application
  web:
    build:
      context: ../apps/admin
      dockerfile: Dockerfile
    restart: always
    environment:
      NODE_ENV: production
      NEXT_PUBLIC_SUPABASE_URL: ${SUPABASE_URL}
      NEXT_PUBLIC_SUPABASE_ANON_KEY: ${SUPABASE_ANON_KEY}
    ports:
      - "3000:3000"
    depends_on:
      - postgres

  # WAHA WhatsApp Gateway
  waha:
    image: devlikeapro/waha:latest
    restart: always
    environment:
      WHATSAPP_API_KEY: ${WAHA_API_KEY}
    volumes:
      - waha_data:/app/.waha
    ports:
      - "3002:3000"

  # Nginx Reverse Proxy
  nginx:
    image: nginx:alpine
    restart: always
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf
      - ./nginx/sites:/etc/nginx/sites-enabled
      - ./certbot/conf:/etc/letsencrypt
      - ./certbot/www:/var/www/certbot
    depends_on:
      - web
      - waha

volumes:
  postgres_data:
  waha_data:
```

### 10.3 Nginx Configuration (2-3 hours)

**File to Create:** `deployment/nginx/sites/suppra.conf`

```nginx
# Suppra Main App
server {
    listen 80;
    server_name suppra.app www.suppra.app;
    
    location /.well-known/acme-challenge/ {
        root /var/www/certbot;
    }
    
    location / {
        return 301 https://$host$request_uri;
    }
}

server {
    listen 443 ssl http2;
    server_name suppra.app www.suppra.app;
    
    ssl_certificate /etc/letsencrypt/live/suppra.app/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/suppra.app/privkey.pem;
    
    location / {
        proxy_pass http://web:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}

# WAHA WhatsApp API
server {
    listen 443 ssl http2;
    server_name waha.suppra.app;
    
    ssl_certificate /etc/letsencrypt/live/suppra.app/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/suppra.app/privkey.pem;
    
    location / {
        proxy_pass http://waha:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
    }
}
```

### 10.4 SSL Certificates (1-2 hours)

```bash
# Install Certbot
sudo apt install -y certbot python3-certbot-nginx

# Get certificates
sudo certbot --nginx -d suppra.app -d www.suppra.app -d waha.suppra.app

# Auto-renewal (already set up by Certbot)
sudo certbot renew --dry-run
```

### 10.5 Environment Variables (1-2 hours)

**File to Create:** `deployment/.env.example`

```env
# Database
POSTGRES_USER=suppra
POSTGRES_PASSWORD=your_secure_password
POSTGRES_HOST=postgres
POSTGRES_PORT=5432

# Supabase
SUPABASE_URL=https://suppra.app
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_key

# WAHA
WAHA_API_KEY=your_waha_api_key

# AI
GOOGLE_AI_KEY=your_gemini_api_key

# Domain
DOMAIN=suppra.app
```

### 10.6 CI/CD Pipeline (4-6 hours)

**File to Create:** `.github/workflows/deploy.yml`

```yaml
name: Deploy to Production

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      - name: Deploy to VPS
        uses: appleboy/ssh-action@master
        with:
          host: ${{ secrets.VPS_HOST }}
          username: ${{ secrets.VPS_USER }}
          key: ${{ secrets.VPS_SSH_KEY }}
          script: |
            cd /opt/suppra
            git pull origin main
            docker-compose -f deployment/docker-compose.yml build
            docker-compose -f deployment/docker-compose.yml up -d
```

### 10.7 Monitoring Setup (3-4 hours)

**Options:**
| Tool | Cost | Purpose |
|------|------|---------|
| Uptime Kuma | Free | Uptime monitoring |
| Prometheus + Grafana | Free | Metrics |
| Sentry (Free tier) | Free | Error tracking |

### 10.8 Backup Strategy (2-3 hours)

**Daily Backup Script:**
```bash
#!/bin/bash
# /opt/suppra/scripts/backup.sh

DATE=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR=/opt/backups

# Backup PostgreSQL
docker exec postgres pg_dump -U suppra suppra > $BACKUP_DIR/db_$DATE.sql

# Compress
gzip $BACKUP_DIR/db_$DATE.sql

# Keep only last 7 days
find $BACKUP_DIR -name "db_*.sql.gz" -mtime +7 -delete

echo "Backup completed: db_$DATE.sql.gz"
```

---

## 📁 Deployment Structure

```
deployment/
├── docker-compose.yml
├── docker-compose.prod.yml
├── .env.example
├── nginx/
│   ├── nginx.conf
│   └── sites/
│       └── suppra.conf
├── scripts/
│   ├── deploy.sh
│   ├── backup.sh
│   └── restore.sh
├── certbot/
│   ├── conf/
│   └── www/
└── README.md
```

---

## 💰 Monthly Costs (Self-Hosted)

| Service | Cost |
|---------|------|
| Hetzner VPS | $15 |
| Domain | $1.25 |
| Gemini AI | $10-20 |
| **Total** | **$26-36** |

---

**Dependencies:** Phases 1-9 complete  
**Depended by:** Phase 11 (Marketing)
