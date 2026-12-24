# LAST CALL

Beauty-Last-Minute-Plattform für Kunden und Studios.

## Architektur

- **Frontend:** statische Website auf Netlify
- **Datenbank:** Neon PostgreSQL
- **Backend:** Netlify Functions
- **Login:** Supabase Auth
- **KI:** Google Gemini

Supabase wird nur für Anmeldung, Registrierung, E-Mail-Verifizierung und Passwort-Reset verwendet. Studios, Termine und Buchungen liegen in Neon.

## Lokale Einrichtung

1. Abhängigkeiten installieren:

   ```bash
   npm install
   ```

2. `.env.example` nach `.env` kopieren. Für den Start DATABASE_URL, SUPABASE_URL
   und SUPABASE_ANON_KEY eintragen. Gemini bleibt ohne API-Key deaktiviert und
   kann später ergänzt werden.

3. Neon-Schema ausführen:

   ```text
   database/schema.sql
   ```

   Das SQL kann in der Neon-Konsole geöffnet und ausgeführt werden.

4. Lokal starten:

   ```bash
   npm run dev
   ```

Vor dem Start der API müssen DATABASE_URL, SUPABASE_URL und
SUPABASE_ANON_KEY in `.env` gesetzt sein. Die öffentliche Website funktioniert
auch ohne Zugangsdaten mit den eingebauten Vorschau-Terminen.

## Netlify-Umgebung

Unter **Netlify → Site configuration → Environment variables** müssen gesetzt werden:

| Variable | Zweck |
|---|---|
| `DATABASE_URL` | Neon-Verbindungsstring |
| `SUPABASE_URL` | Supabase-Projekt-URL |
| `SUPABASE_ANON_KEY` | Supabase anon/public key |
| `GEMINI_API_KEY` | Optional; schaltet die KI-Suche frei |
| `GEMINI_MODEL` | Optional, Standard: `gemini-2.5-flash` |

Die Werte müssen als Netlify-Umgebungsvariablen gesetzt werden. `SUPABASE_URL`
und `SUPABASE_ANON_KEY` müssen dieselben öffentlichen Supabase-Werte sein, die
im vorhandenen Frontend für die Anmeldung verwendet werden. Die Neon- und
Gemini-Schlüssel dürfen nie in `app.js`, HTML oder CSS stehen.

Supabase Auth muss in den Auth-URL-Einstellungen die Netlify-Produktionsadresse
als Site URL und Redirect URL erlauben. Die kostenlose Netlify-Adresse unter
`*.netlify.app` reicht zum Start; eine eigene Domain kann später verbunden werden.

## Datenbank initialisieren

Nach dem Anlegen eines Neon-Projekts wird `database/schema.sql` einmalig in der Neon-Konsole ausgeführt.

Der Produktionsstart sollte mit echten Studio-Profilen erfolgen. Die Vorschau-Termine bleiben sichtbar, bis echte Neon-Termine vorhanden sind.

Netlify hostet die Website dauerhaft und führt API-Aufrufe als Serverless
Functions aus; ein eigener Rechner oder ein dauerhaft laufender Server ist dafür
nicht erforderlich. Neon stellt die PostgreSQL-Datenbank bereit. Externe Dienste
müssen nach dem Anlegen ihrer Projekte mit den oben genannten Variablen verbunden
werden, bevor echte Daten gespeichert werden können.

## Veröffentlichung

Das GitHub-Repository in Netlify importieren und den Build-Befehl
`npm run build` sowie das Publish-Verzeichnis `dist` verwenden (beides steht
bereits in `netlify.toml`). Wenn Netlify mit dem GitHub-Repository verbunden ist,
startet jeder Push auf den konfigurierten Produktions-Branch automatisch einen
neuen Deploy. Eine eigene Domain kann später in den Domain-Einstellungen der
Netlify-Site verbunden werden; bis dahin funktioniert die kostenlose
`*.netlify.app`-Adresse.

Die rechtlichen Texte im Footer sind ausdrücklich Entwürfe. Vor echten
Registrierungen oder Buchungen müssen Unternehmensdaten, Datenschutz,
Nutzungsbedingungen und die tatsächliche Anbieter-Konfiguration ergänzt und
rechtlich geprüft werden.

## Wichtige API-Endpunkte

- `GET /api/deals` – öffentliche freie Termine
- `POST /api/gemini/search` – natürliche Beauty-Suche
- `GET /api/customer/bookings` – eigene Buchungen
- `GET /api/studio/deals` – Termine eines Studios
- `POST /api/studios` – Studio-Profil speichern
- `POST /api/deals` – Termin veröffentlichen
- `PUT /api/deals` – Termin bearbeiten
- `POST /api/bookings` – Termin buchen
