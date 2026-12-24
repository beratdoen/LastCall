# Regeln für LastCall
- Arbeite ausschließlich in ~/lastcall. Ändere niemals ~/kalorien, kalorien.db oder bestehende systemd-Dienste.
- Führe vor neuen Aufgaben zuerst `git pull` aus.
- Git-Regel: Nach jeder abgeschlossenen und getesteten Änderung führe automatisch `git add -A && git commit -m "<kurze Beschreibung>" && git push origin main` aus. Committe niemals `.env`, `node_modules/`, `data/` oder `.vercel/`.
