const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

let pool = null;
let initPromise = null;

function shouldUseSsl(connectionString) {
  if (!connectionString) return false;
  if (process.env.DB_SSL === 'false' || /sslmode=disable/i.test(connectionString)) {
    return false;
  }
  if (
    process.env.DB_SSL === 'true' ||
    /sslmode=(require|verify-ca|verify-full)/i.test(connectionString) ||
    /neon\.tech/i.test(connectionString) ||
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.VERCEL)
  ) {
    return true;
  }
  return !/localhost|127\.0\.0\.1/i.test(connectionString);
}

function getPool() {
  if (pool) return pool;

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL ist nicht konfiguriert.');
  }

  pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 10000,
    ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : false,
  });

  pool.on('error', (err) => {
    console.error('[DB] Unerwarteter Pool-Fehler:', err.message);
  });

  return pool;
}

async function query(text, params = []) {
  return getPool().query(text, params);
}

async function withTransaction(callback) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error('[DB] Rollback fehlgeschlagen:', rollbackErr.message);
    }
    throw err;
  } finally {
    client.release();
  }
}

async function seedAdminAccount() {
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPassword = (process.env.ADMIN_PASSWORD || '').trim();
  const adminName = (process.env.ADMIN_NAME || 'LAST CALL Admin').trim();

  if (!adminEmail || !adminPassword) {
    return;
  }

  const existing = await query('SELECT id, role, is_verified FROM users WHERE LOWER(email) = $1 LIMIT 1', [adminEmail]);
  if (existing.rows.length > 0) {
    const row = existing.rows[0];
    if (row.role !== 'admin' || !row.is_verified) {
      await query('UPDATE users SET role = $1, is_verified = TRUE WHERE id = $2', ['admin', row.id]);
    }
    return;
  }

  const { hashPassword } = require('./auth');
  const passwordHash = await hashPassword(adminPassword);

  await query(
    `INSERT INTO users (full_name, email, phone, password_hash, role, is_verified)
     VALUES ($1, $2, '', $3, 'admin', TRUE)
     ON CONFLICT (email) DO NOTHING`,
    [adminName, adminEmail, passwordHash]
  );
  console.log(`[DB] Initialer Admin-Account sichergestellt: ${adminEmail}`);
}

async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      await query(schemaSql);
      await seedAdminAccount();
      return true;
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

async function checkHealth() {
  const started = Date.now();
  try {
    await ensureInitialized();
    await query('SELECT 1 AS ok');
    return {
      status: 'ok',
      database: 'connected',
      latencyMs: Date.now() - started,
      smtpConfigured: Boolean(process.env.SMTP_HOST),
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    return {
      status: 'degraded',
      database: 'error',
      error: err.message,
      latencyMs: Date.now() - started,
      smtpConfigured: Boolean(process.env.SMTP_HOST),
      timestamp: new Date().toISOString(),
    };
  }
}

module.exports = {
  getPool,
  query,
  withTransaction,
  ensureInitialized,
  checkHealth,
};
