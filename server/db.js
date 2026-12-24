import { neon } from "@neondatabase/serverless";

let pgPool = null;
let neonClient = null;
let cachedDriver = null;

/**
 * Erkennt automatisch den optimalen PostgreSQL-Treiber:
 * - "neon" auf Netlify Functions oder bei Neon-URLs (serverless HTTP, kein Connection-Limit)
 * - "pg" auf einem 24/7-Server, Docker oder lokalem PostgreSQL (schneller Connection-Pool)
 */
export function resolveDriver() {
  if (cachedDriver) return cachedDriver;

  const explicit = String(process.env.DB_DRIVER || "").toLowerCase().trim();
  if (explicit === "neon" || explicit === "pg") {
    cachedDriver = explicit;
    return cachedDriver;
  }

  const url = process.env.DATABASE_URL || "";
  const isNetlify = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
  const isNeonHost = /neon\.tech/i.test(url);

  cachedDriver = isNetlify && isNeonHost ? "neon" : isNeonHost ? "neon" : "pg";
  return cachedDriver;
}

function getNeon() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL ist nicht konfiguriert.");
  }
  if (!neonClient) {
    neonClient = neon(process.env.DATABASE_URL);
  }
  return neonClient;
}

async function getPool() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL ist nicht konfiguriert.");
  }
  if (!pgPool) {
    // Dynamischer Import über Variable, damit Netlify esbuild pg-native nicht mitbündelt
    const pgModuleName = "pg";
    const pgMod = await import(pgModuleName);
    const Pool = pgMod.Pool || pgMod.default?.Pool;
    const url = process.env.DATABASE_URL;
    const needsSsl = /sslmode=require/i.test(url) || process.env.DB_SSL === "true";
    pgPool = new Pool({
      connectionString: url,
      max: Number(process.env.DB_POOL_MAX || 12),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 8000,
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
  if (!process.env.DATABASE_URL) {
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
