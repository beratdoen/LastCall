# LAST CALL v4.0

Feminine, auffallende **Beauty-Buchungsplattform in Bordeaux** für reguläre Beauty-Termine und kurzfristig abgesagte Last-Minute-Angebote (Nägel, Wimpern, Hautpflege & weitere Beauty-Behandlungen – langfristig erweiterbar auf Gastronomie, Restaurants & Services).

Läuft mit **eigenständiger PostgreSQL-Datenbank** und **eingebauter Authentifizierung** im **Dual-Betrieb**:

1. **Jetzt kostenlos starten auf Netlify** (`*.netlify.app` – keine eigene Domain nötig) + kostenloser Neon PostgreSQL-Datenbank.
2. **Später 1:1 umziehen auf deinen eigenen 24/7-Server** (VPS / Root-Server) mit einem einzigen Befehl via `docker compose up -d` oder `npm start` – ohne Code-Änderungen!

---

## Architektur

- **Frontend:** `index.html`, `app.js`, `style.css` (Apple/macOS Pro Dark & Light Mode, keine Drittanbieter-Auth-SDKs)
- **Gemeinsames Backend:** `server/api.js`, `server/auth.js`, `server/db.js`, `server/mailer.js`
  - Läuft auf **Netlify** über den dünnen Adapter `netlify/functions/api.js`
  - Läuft auf deinem **24/7-Server** über `server/index.js` (inkl. Static-Hosting, Security-Header & automatischem Ablauf-Cleanup)
- **Datenbank (PostgreSQL):**
  - Automatische Treiberwahl in `server/db.js`: `@neondatabase/serverless` auf Netlify/Neon, `pg` Connection-Pool auf 24/7-Server/Docker
  - Versionierte Migrationen in `database/migrations/` + Komplettschema in `database/schema.sql`
  - Tabellen: `users`, `studios`, `studio_services`, `deals`, `bookings`, `favorites`, `reviews`, `audit_logs`, `schema_migrations`
- **Studio-Portal:** Eigenes Unternehmer-Formular inkl. Partnervertrag-Zustimmung, eigener Leistungskatalog (1-Klick-Freigabe als regulärer Termin oder Last-Call-Deal), Provisions-Übersicht & CSV-Export
- **Admin-Zentrale:** Studios prüfen & verifizieren, Nutzer inkl. 1-Klick-Passwort-Reset, Buchungen, Audit-Log & interaktive **Gründungs-Checkliste (Österreich / WKO)**
- **Authentifizierung:** 100 % eigenständig in PostgreSQL (`crypto.scrypt` Passwort-Hashing + HS256 JWT in HttpOnly-Cookie & Bearer-Header) – keine Abhängigkeit mehr von Supabase!
- **Provisions-Logik (automatisch in SQL):**
  - **5,0 %** Standard (Stammkunde)
  - **10,0 %** Neukunde (automatisch erkannt, wenn der Kunde noch nie bei diesem Studio gebucht hat)
  - **10,1 %** Last-Minute-Slot
- **Vertrauen & Steuerung:** Verifizierte Bewertungen (nur nach erledigter Buchung), Studio-Verifizierung (`✓ Verifiziert`), Stornofristen pro Studio, Buchungscodes (`LC-XXXXXX`), CSV-Abrechnung, `.ics`-Kalenderexport und **Admin-Zentrale** (`role = 'admin'`).

---

## Phase 1: Jetzt kostenlos auf Netlify (ohne eigene Domain)

### 1. Kostenlose PostgreSQL-Datenbank bei Neon anlegen
1. Kostenloses Projekt auf [neon.tech](https://neon.tech) anlegen.
2. Den `DATABASE_URL` Verbindungsstring kopieren (`postgresql://...`).

Die Tabellen & Indizes legt jeder Netlify-Deploy automatisch an (`npm run migrate` im Build-Command). Bereits angewendete Migrationen werden übersprungen. Achtung: Auch Deploy Previews nutzen die in `DATABASE_URL` eingetragene Datenbank.

### 2. Netlify verbinden & Umgebungsvariablen setzen
Das GitHub-Repository in Netlify importieren (Build-Command und Publish-Dir `dist` sind bereits in `netlify.toml` konfiguriert).

Unter **Netlify → Site configuration → Environment variables** eintragen:

| Variable | Pflicht? | Beschreibung |
|---|---|---|
| `DATABASE_URL` | **Ja** | Neon PostgreSQL Verbindungsstring |
| `AUTH_SECRET` | **Ja** | Zufälliger geheimer Schlüssel (mind. 32 Zeichen, z. B. `openssl rand -hex 32`) |
| `ADMIN_EMAIL` | Empfohlen | Deine E-Mail – bekommt bei Registrierung automatisch Admin-Rechte |
| `APP_URL` | Empfohlen | Deine kostenlose Netlify-URL, z. B. `https://lastcall.netlify.app` |
| `RESEND_API_KEY` | Optional | Für echte E-Mail-Buchungsbestätigungen & Passwort-Reset via Resend |
| `EMAIL_FROM` | Optional | Absenderadresse für E-Mails |
| `GEMINI_API_KEY` | Optional | Aktiviert die natürliche KI-Suche |

Danach **Trigger deploy** klicken – deine Plattform läuft sofort live unter `https://dein-projekt.netlify.app`! Den Live-Verbindungsstatus siehst du direkt unten im Footer und unter `/api/health`.

---

## Phase 2: 1:1 Umzug auf eigenen 24/7-Server

Sobald du bereit für deinen eigenen 24/7-Server (z. B. Hetzner, Netcup, Contabo oder eigener Linux-Server) bist:

### Variante A: Mit Docker Compose (empfohlen – 1 Befehl, inkl. eigener PostgreSQL 16!)
```bash
git clone <dein-repo> lastcall && cd lastcall
cp .env.example .env
# In .env: POSTGRES_PASSWORD, AUTH_SECRET, ADMIN_EMAIL & APP_URL setzen
docker compose up -d --build
```
- Startet **PostgreSQL 16** mit persistentem Volume + **LAST CALL Server** auf Port `3000`.
- `AUTO_MIGRATE=true` legt beim Start automatisch alle Tabellen an.
- `restart: unless-stopped` und eingebauter `HEALTHCHECK` (`/api/health`) sorgen für echten 24/7-Betrieb.

### Variante B: Direkt mit Node.js 20+ & lokalem PostgreSQL
```bash
npm install
cp .env.example .env
# DATABASE_URL und AUTH_SECRET eintragen
npm run migrate
npm run build
npm start
```
Eine fertige systemd-Vorlage liegt unter `deploy/lastcall.service.example`.

### Admin-Account anlegen oder hochstufen
```bash
npm run create-admin -- admin@deine-adresse.at "SicheresPasswort123" "Dein Name"
```
(Alternativ einfach mit der E-Mail aus `ADMIN_EMAIL` auf der Website registrieren.)

---

## API-Endpunkte (identisch auf Netlify & 24/7-Server)

- `GET /api/health` – Live-Status von Server & PostgreSQL-Datenbank (inkl. Latenz)
- `GET /api/stats` – Plattform-Kennzahlen
- `POST /api/auth/register` · `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me`
- `POST /api/auth/verify-email` · `POST /api/auth/forgot-password` · `POST /api/auth/reset-password`
- `GET /api/deals` · `GET /api/studios` · `GET /api/studios/:id` · `POST /api/gemini/search`
- `GET /api/favorites` · `POST /api/favorites/:dealId` · `DELETE /api/favorites/:dealId`
- `GET /api/customer/bookings` · `POST /api/bookings` · `POST /api/bookings/:id` · `POST /api/reviews`
- `GET /api/studios/me` · `POST /api/studios` · `GET /api/studio/deals` · `GET /api/studio/bookings` · `GET /api/studio/analytics`
- `POST /api/deals` · `PUT /api/deals` · `DELETE /api/deals/:id` · `POST /api/deals/seed`
- `GET /api/admin/overview` · `POST /api/admin/studios/:id`
