import { neon } from "@neondatabase/serverless";

let pgPool = null;
let neonClient = null;
let neonClientUrl = null;
let cachedDriver = null;
let cachedDriverUrl = null;

function cleanDatabaseUrl(raw) {
  let value = String(raw || "").trim();
  if (!value) return "";
  value = value.replace(/^(?:export\s+)?[A-Z0-9_]*DATABASE_URL\s*=\s*/i, "").trim();
  value = value.replace(/^psql\s+/i, "").trim();
  if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

/**
 * Ermittelt die PostgreSQL-Verbindungs-URL aus den gängigen Umgebungsvariablen
 * (inkl. Netlify DB / Neon-Integration) und bereinigt typische Kopierfehler.
 */
export function getDatabaseUrl() {
  const candidates = [
    process.env.DATABASE_URL,
    process.env.NETLIFY_DATABASE_URL,
    process.env.NETLIFY_DATABASE_URL_UNPOOLED,
    process.env.NEON_DATABASE_URL,
    process.env.POSTGRES_URL,
  ];
  for (const candidate of candidates) {
    const cleaned = cleanDatabaseUrl(candidate);
    if (cleaned) return cleaned;
  }
  return "";
}

function requireValidDatabaseUrl() {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error("DATABASE_URL ist nicht konfiguriert.");
  }
  if (!/^postgres(?:ql)?:\/\//i.test(url)) {
    const err = new Error(
      "DATABASE_URL ist keine gültige PostgreSQL-URL (muss mit postgresql:// oder postgres:// beginnen).",
    );
    err.code = "INVALID_DB_URL";
    throw err;
  }
  return url;
}

/**
 * Erkennt automatisch den optimalen PostgreSQL-Treiber:
 * - "neon" auf Netlify Functions oder bei Neon-URLs (serverless HTTP, kein Connection-Limit)
 * - "pg" auf einem 24/7-Server, Docker oder lokalem PostgreSQL (schneller Connection-Pool)
 */
export function resolveDriver() {
  const url = getDatabaseUrl();
  if (cachedDriver && cachedDriverUrl === url) return cachedDriver;

  const explicit = String(process.env.DB_DRIVER || "").toLowerCase().trim();
  if (explicit === "neon" || explicit === "pg") {
    cachedDriver = explicit;
    cachedDriverUrl = url;
    return cachedDriver;
  }

  const isNetlify = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const isNeonHost = /neon\.tech|\.neon\.|neon\.database/i.test(url) || Boolean(process.env.NETLIFY_DATABASE_URL);

  cachedDriver = isNetlify && isNeonHost ? "neon" : isNeonHost ? "neon" : "pg";
  cachedDriverUrl = url;
  return cachedDriver;
}

function getNeon() {
  const url = requireValidDatabaseUrl();
  if (!neonClient || neonClientUrl !== url) {
    neonClient = neon(url);
    neonClientUrl = url;
  }
  return neonClient;
}

async function getPool() {
  const url = requireValidDatabaseUrl();
  if (!pgPool) {
    // Dynamischer Import über Variable, damit Netlify esbuild pg-native nicht mitbündelt
    const pgModuleName = "pg";
    const pgMod = await import(pgModuleName);
    const Pool = pgMod.Pool || pgMod.default?.Pool;
    const isNetlify = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const needsSsl = /sslmode=require/i.test(url) || process.env.DB_SSL === "true";
    pgPool = new Pool({
      connectionString: url,
      max: Number(process.env.DB_POOL_MAX || (isNetlify ? 3 : 12)),
      idleTimeoutMillis: isNetlify ? 1000 : 30000,
      connectionTimeoutMillis: 8000,
      allowExitOnIdle: true,
      ssl: needsSsl ? { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false" } : undefined,
    });

    pgPool.on("error", (err) => {
      console.error("[DB Pool Error]", err.message);
    });
  }
  return pgPool;
}

/**
 * Einheitliche parametrisierte SQL-Abfrage für Neon und pg ($1, $2, ...).
 * Gibt immer ein Array von Zeilen zurück.
 */
export async function query(text, params = []) {
  const driver = resolveDriver();
  if (driver === "neon") {
    const sql = getNeon();
    return sql.query(text, params);
  }

  const pool = await getPool();
  const result = await pool.query(text, params);
  return result.rows;
}

/**
 * Führt eine oder mehrere SQL-Anweisungen direkt aus (z. B. für Migrationen).
 */
export async function execScript(sqlScript) {
  const driver = resolveDriver();
  if (driver === "pg") {
    const pool = await getPool();
    await pool.query(sqlScript);
    return;
  }

  const sql = getNeon();
  const statements = splitSqlStatements(sqlScript);
  for (const stmt of statements) {
    await sql.query(stmt);
  }
}

function splitSqlStatements(script) {
  const cleaned = script
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

  const statements = [];
  let current = "";
  let inSingleQuote = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (ch === "'" && cleaned[i - 1] !== "\\") {
      inSingleQuote = !inSingleQuote;
    }
    if (ch === ";" && !inSingleQuote) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = "";
    } else {
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

/**
 * Health-Check für /api/health, Docker HEALTHCHECK und Uptime-Monitoring.
 */
export async function checkDbHealth() {
  if (!getDatabaseUrl()) {
    return {
      configured: false,
      connected: false,
      driver: resolveDriver(),
      latencyMs: null,
      error: "DATABASE_URL fehlt",
    };
  }

  const start = Date.now();
  try {
    await query("select 1 as ok");
    return {
      configured: true,
      connected: true,
      driver: resolveDriver(),
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      driver: resolveDriver(),
      latencyMs: Date.now() - start,
      error: err.message,
    };
  }
}

export async function closeDb() {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
}
