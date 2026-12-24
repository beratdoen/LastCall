# LAST CALL — Beauty-Termine & Last-Minute-Deals

Full-Stack-Web-App für Beauty-Termine & kurzfristig abgesagte Last-Minute-Deals, optimiert für **Vercel** (Static Frontend + Express Serverless Function) und **Neon PostgreSQL**.

## Projektstruktur

- `public/` — Frontend ohne Build-Schritt (`index.html`, `style.css`, `app.js`, `admin.html`, `admin.js`)
- `api/index.js` — Express-App als Vercel Serverless Function (`module.exports = app`)
- `server.local.js` — Lokaler Server auf Port 3000 (`api/index.js` + statisches `public/`)
- `lib/db.js` — PostgreSQL Pool (`pg`, SSL für Neon, `max: 5`) + idempotente Auto-Initialisierung & Admin-Seed
- `lib/auth.js` — `crypto.scrypt` Passwort-Hashing, 6-stellige Codes, HS256 JWT HttpOnly-Cookie & `auth_logs`
- `lib/mailer.js` — Nodemailer SMTP + automatischer `dev_console`-Fallback & `email_logs`
- `database/schema.sql` — Komplettes PostgreSQL-Schema
- `vercel.json` — Rewrites für `/api/(.*)` und `/admin`

## Lokal starten

```bash
cp .env.example .env
# DATABASE_URL, JWT_SECRET, ADMIN_EMAIL & ADMIN_PASSWORD in .env eintragen
npm install
npm start
```

- Plattform: `http://localhost:3000`
- Admin-Zentrale: `http://localhost:3000/admin`
- Health-Check: `http://localhost:3000/api/health`

## Vercel Deployment

1. Repository mit Vercel verbinden (kein Framework-Build nötig).
2. Umgebungsvariablen in Vercel setzen: `DATABASE_URL` (Neon), `JWT_SECRET`, `APP_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` sowie optional `SMTP_*`.
3. Beim ersten Request legt `lib/db.js` alle Tabellen aus `database/schema.sql` sowie den Admin-Account automatisch und idempotent an.
