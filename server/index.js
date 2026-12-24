import http from "node:http";
import path from "node:path";
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { handleApiRequest, expirePastDeals } from "./api.js";
import { closeDb, resolveDriver, getDatabaseUrl } from "./db.js";
import { runMigrations } from "../scripts/migrate.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const STATIC_DIR = process.env.STATIC_DIR ? path.resolve(ROOT_DIR, process.env.STATIC_DIR) : ROOT_DIR;
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "0.0.0.0";
const MAX_BODY_BYTES = 1024 * 512; // 512 KB

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
};

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

// Erlaubte statische Dateien im Root-Verzeichnis (damit Server-Dateien niemals ausgeliefert werden)
const ALLOWED_PUBLIC_FILES = new Set(["/index.html", "/app.js", "/style.css", "/favicon.ico", "/robots.txt"]);

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function serveStatic(req, res, pathname) {
  const targetPath = pathname === "/" ? "/index.html" : pathname;
  if (!ALLOWED_PUBLIC_FILES.has(targetPath)) {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8", ...SECURITY_HEADERS });
    res.end("Not Found");
    return;
  }

  // Prefer dist/ if built, otherwise fall back to repo root
  const distCandidate = path.join(ROOT_DIR, "dist", targetPath.slice(1));
  const rootCandidate = path.join(STATIC_DIR, targetPath.slice(1));

  let filePath = rootCandidate;
  try {
    await stat(distCandidate);
    filePath = distCandidate;
  } catch {
    // use rootCandidate
  }

  try {
    const content = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "content-type": MIME_TYPES[ext] || "application/octet-stream",
      "cache-control": ext === ".html" ? "no-cache" : "public, max-age=3600",
      ...SECURITY_HEADERS,
    });
    res.end(content);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8", ...SECURITY_HEADERS });
    res.end("Not Found");
  }
}

async function bootstrap() {
  if (process.env.AUTO_MIGRATE === "true" && getDatabaseUrl()) {
    console.info("[LAST CALL Server] AUTO_MIGRATE aktiv – prüfe Datenbank-Migrationen...");
    await runMigrations();
  }

  const server = http.createServer(async (req, res) => {
    const parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    if (parsedUrl.pathname.startsWith("/api/")) {
      let rawBody = "";
      if (req.method !== "GET" && req.method !== "HEAD") {
        try {
          rawBody = await readRequestBody(req);
        } catch (err) {
          res.writeHead(413, { "content-type": "application/json; charset=utf-8", ...SECURITY_HEADERS });
          res.end(JSON.stringify({ error: "Anfrage zu groß." }));
          return;
        }
      }

      const result = await handleApiRequest({
        method: req.method,
        rawPath: parsedUrl.pathname,
        queryString: parsedUrl.search.replace(/^\?/, ""),
        headers: req.headers,
        rawBody,
      });

      res.writeHead(result.statusCode, { ...SECURITY_HEADERS, ...result.headers });
      res.end(result.body);
      return;
    }

    if (req.method === "GET" || req.method === "HEAD") {
      await serveStatic(req, res, parsedUrl.pathname);
      return;
    }

    res.writeHead(405, { "content-type": "text/plain; charset=utf-8", ...SECURITY_HEADERS });
    res.end("Method Not Allowed");
  });

  // Hintergrund-Job für 24/7-Betrieb: abgelaufene Termine alle 5 Minuten aufräumen
  const cleanupTimer = setInterval(() => {
    if (getDatabaseUrl()) {
      expirePastDeals();
    }
  }, 5 * 60 * 1000);
  cleanupTimer.unref();

  server.listen(PORT, HOST, () => {
    console.info(`[LAST CALL 24/7 Server] Läuft auf http://${HOST}:${PORT} (DB-Treiber: ${resolveDriver()})`);
  });

  const shutdown = async (signal) => {
    console.info(`[LAST CALL Server] Empfangen: ${signal} – fahre sauber herunter...`);
    clearInterval(cleanupTimer);
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 8000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

bootstrap().catch((err) => {
  console.error("[LAST CALL Server Fatal]", err);
  process.exit(1);
});
