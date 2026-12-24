const crypto = require('crypto');
const { promisify } = require('util');
const { query } = require('./db');

const scryptAsync = promisify(crypto.scrypt);

const COOKIE_NAME = 'lc_session';
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 Tage
const FALLBACK_DEV_SECRET = 'lastcall-dev-secret-change-in-production';

function getJwtSecret() {
  return process.env.JWT_SECRET || FALLBACK_DEV_SECRET;
}

function isProduction() {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

// ============================================================================
// Passwort-Hashing mit Node crypto.scrypt
// ============================================================================

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(String(password), salt, 64);
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  const [, salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = await scryptAsync(String(password), salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

// ============================================================================
// 6-stellige Verifizierungs- & Reset-Codes
// ============================================================================

function generateSixDigitCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function hashVerificationCode(code) {
  return crypto
    .createHmac('sha256', getJwtSecret())
    .update(String(code).trim())
    .digest('hex');
}

function verifyCodeHash(code, storedHash) {
  if (!code || !storedHash) return false;
  const actual = Buffer.from(hashVerificationCode(code), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

// ============================================================================
// HS256 JWT (ohne externe Abhängigkeit)
// ============================================================================

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64').toString('utf8');
}

function signJwt(payload, expiresInSeconds = TOKEN_TTL_SECONDS) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + expiresInSeconds,
    })
  );
  const signature = crypto
    .createHmac('sha256', getJwtSecret())
    .update(`${header}.${body}`)
    .digest();
  return `${header}.${body}.${base64UrlEncode(signature)}`;
}

function verifyJwt(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, sig] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', getJwtSecret()).update(`${header}.${body}`).digest()
  );

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsedHeader = JSON.parse(base64UrlDecode(header));
    if (parsedHeader.alg !== 'HS256') return null;
    const payload = JSON.parse(base64UrlDecode(body));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

// ============================================================================
// Cookies & Express-Middlewares
// ============================================================================

function setSessionCookie(res, user) {
  const token = signJwt({
    sub: user.id,
    email: user.email,
    role: user.role,
  });

  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction(),
    path: '/',
    maxAge: TOKEN_TTL_SECONDS * 1000,
  });
}

function clearSessionCookie(res) {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction(),
    path: '/',
  });
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
}

async function logAuthEvent({ userId = null, email, eventType, req }) {
  try {
    await query(
      `INSERT INTO auth_logs (user_id, email, event_type, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        userId,
        String(email || '').trim().toLowerCase(),
        eventType,
        getClientIp(req),
        String(req.headers['user-agent'] || '').slice(0, 500),
      ]
    );
  } catch (err) {
    console.error('[AUTH_LOG] Fehler beim Speichern:', err.message);
  }
}

async function attachUser(req, res, next) {
  req.user = null;
  try {
    const token = req.cookies && req.cookies[COOKIE_NAME];
    if (!token) return next();

    const payload = verifyJwt(token);
    if (!payload || !payload.sub) {
      clearSessionCookie(res);
      return next();
    }

    const result = await query(
      `SELECT id, full_name, email, phone, role, is_verified, created_at, last_login_at
       FROM users WHERE id = $1 LIMIT 1`,
      [payload.sub]
    );
    if (result.rows.length === 0) {
      clearSessionCookie(res);
      return next();
    }

    req.user = result.rows[0];
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Bitte melde dich zuerst an.' });
  }
  if (!req.user.is_verified) {
    return res.status(403).json({
      error: 'Bitte bestätige zuerst deine E-Mail-Adresse.',
      code: 'EMAIL_NOT_VERIFIED',
      email: req.user.email,
    });
  }
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Bitte melde dich zuerst an.' });
    }
    if (!req.user.is_verified) {
      return res.status(403).json({
        error: 'Bitte bestätige zuerst deine E-Mail-Adresse.',
        code: 'EMAIL_NOT_VERIFIED',
        email: req.user.email,
      });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Keine Berechtigung für diesen Bereich.' });
    }
    return next();
  };
}

module.exports = {
  COOKIE_NAME,
  hashPassword,
  verifyPassword,
  generateSixDigitCode,
  hashVerificationCode,
  verifyCodeHash,
  signJwt,
  verifyJwt,
  setSessionCookie,
  clearSessionCookie,
  getClientIp,
  logAuthEvent,
  attachUser,
  requireAuth,
  requireRole,
};
