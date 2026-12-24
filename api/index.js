require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const cookieParser = require('cookie-parser');

const { query, withTransaction, ensureInitialized, checkHealth } = require('../lib/db');
const {
  hashPassword,
  verifyPassword,
  generateSixDigitCode,
  hashVerificationCode,
  verifyCodeHash,
  setSessionCookie,
  clearSessionCookie,
  logAuthEvent,
  attachUser,
  requireAuth,
  requireRole,
} = require('../lib/auth');
const {
  isSmtpConfigured,
  sendVerificationCodeEmail,
  sendPasswordResetEmail,
  sendBookingConfirmationCustomer,
  sendBookingNotificationStudio,
  sendBookingCancellationEmails,
  sendAdminTestEmail,
} = require('../lib/mailer');

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

const VALID_CATEGORIES = ['Nägel', 'Wimpern', 'Hautpflege', 'Beauty'];
const CODE_EXPIRY_MINUTES = 15;
const CODE_RESEND_COOLDOWN_SEC = 60;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isValidUuid(id) {
  return typeof id === 'string' && UUID_RE.test(id);
}

function generateBookingCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'LC-';
  for (let i = 0; i < 6; i += 1) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

function csvCell(value) {
  const str = String(value == null ? '' : value).replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (safe.includes(';') || safe.includes('"') || safe.includes(',')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(';')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(';'));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

function formatIcsUtc(date) {
  const d = new Date(date);
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(str) {
  return String(str == null ? '' : str)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function canExposeDevCode() {
  return !isSmtpConfigured() && process.env.NODE_ENV !== 'production';
}

async function createVerificationCode({ userId, email, type }) {
  const code = generateSixDigitCode();
  const codeHash = hashVerificationCode(code);
  const expiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60 * 1000);

  await query(
    `INSERT INTO verification_codes (user_id, email, code_hash, type, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, email.toLowerCase(), codeHash, type, expiresAt.toISOString()]
  );

  return { code, expiresAt };
}

async function checkCodeRateLimit(email, type) {
  const recent = await query(
    `SELECT created_at FROM verification_codes
     WHERE LOWER(email) = $1 AND type = $2
     ORDER BY created_at DESC LIMIT 1`,
    [email.toLowerCase(), type]
  );

  if (recent.rows.length > 0) {
    const elapsedSec = Math.floor((Date.now() - new Date(recent.rows[0].created_at).getTime()) / 1000);
    if (elapsedSec < CODE_RESEND_COOLDOWN_SEC) {
      return {
        limited: true,
        retryAfterSec: CODE_RESEND_COOLDOWN_SEC - elapsedSec,
      };
    }
  }

  const hourly = await query(
    `SELECT COUNT(*)::int AS cnt FROM verification_codes
     WHERE LOWER(email) = $1 AND type = $2 AND created_at > NOW() - INTERVAL '1 hour'`,
    [email.toLowerCase(), type]
  );

  if (hourly.rows[0].cnt >= 6) {
    return {
      limited: true,
      retryAfterSec: 600,
    };
  }

  return { limited: false, retryAfterSec: 0 };
}

async function getUserStudio(userId) {
  const res = await query('SELECT * FROM studios WHERE owner_id = $1 LIMIT 1', [userId]);
  return res.rows[0] || null;
}

// ============================================================================
// Health-Check (immer erreichbar, misst DB-Verbindung & Latenz)
// ============================================================================

app.get('/api/health', async (req, res) => {
  const health = await checkHealth();
  res.status(health.status === 'ok' ? 200 : 503).json(health);
});

// ============================================================================
// DB Auto-Initialisierung & Optional User Attachment für alle anderen API-Routen
// ============================================================================

app.use('/api', async (req, res, next) => {
  try {
    await ensureInitialized();
    return next();
  } catch (err) {
    console.error('[API] DB-Initialisierung fehlgeschlagen:', err.message);
    return res.status(503).json({
      error: 'Datenbankverbindung derzeit nicht verfügbar.',
      details: process.env.NODE_ENV === 'production' ? undefined : err.message,
    });
  }
});

app.use('/api', attachUser);

// ============================================================================
// AUTH-ROUTEN
// ============================================================================

app.get('/api/auth/me', async (req, res, next) => {
  try {
    if (!req.user) {
      return res.json({ user: null, studio: null, smtpConfigured: isSmtpConfigured() });
    }
    const studio =
      req.user.role === 'studio' || req.user.role === 'admin'
        ? await getUserStudio(req.user.id)
        : null;
    return res.json({ user: req.user, studio, smtpConfigured: isSmtpConfigured() });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const fullName = String(req.body.fullName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');
    const role = req.body.role === 'studio' ? 'studio' : 'customer';

    const studioName = String(req.body.studioName || '').trim();
    const studioCity = String(req.body.city || '').trim();
    const studioCategory = VALID_CATEGORIES.includes(req.body.category)
      ? req.body.category
      : 'Beauty';

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Bitte gib deinen vollständigen Namen an.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Das Passwort muss mindestens 8 Zeichen lang sein.' });
    }
    if (role === 'studio' && studioName.length < 2) {
      return res.status(400).json({ error: 'Bitte gib deinen Studio-Namen an.' });
    }

    const existing = await query('SELECT id, is_verified FROM users WHERE LOWER(email) = $1 LIMIT 1', [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({
        error: 'Diese E-Mail-Adresse ist bereits registriert. Bitte melde dich an oder setze dein Passwort zurück.',
      });
    }

    const passwordHash = await hashPassword(password);

    const createdUser = await withTransaction(async (client) => {
      const userRes = await client.query(
        `INSERT INTO users (full_name, email, phone, password_hash, role, is_verified)
         VALUES ($1, $2, $3, $4, $5, FALSE)
         RETURNING id, full_name, email, phone, role, is_verified, created_at`,
        [fullName, email, phone, passwordHash, role]
      );
      const user = userRes.rows[0];

      if (role === 'studio') {
        await client.query(
          `INSERT INTO studios (owner_id, studio_name, category, city, phone, is_verified)
           VALUES ($1, $2, $3, $4, $5, FALSE)`,
          [user.id, studioName, studioCategory, studioCity, phone]
        );
      }
      return user;
    });

    const { code } = await createVerificationCode({
      userId: createdUser.id,
      email: createdUser.email,
      type: 'email_verify',
    });

    await logAuthEvent({
      userId: createdUser.id,
      email: createdUser.email,
      eventType: 'register',
      req,
    });

    const mailResult = await sendVerificationCodeEmail({
      to: createdUser.email,
      fullName: createdUser.full_name,
      code,
    });

    return res.status(201).json({
      ok: true,
      requiresVerification: true,
      email: createdUser.email,
      mailStatus: mailResult.status,
      devCode: canExposeDevCode() ? code : undefined,
      message: 'Registrierung erfolgreich! Wir haben dir einen 6-stelligen Verifizierungscode per E-Mail gesendet.',
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/auth/verify-email', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const code = String(req.body.code || '').replace(/\s+/g, '');

    if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Bitte gib deine E-Mail und den 6-stelligen Code ein.' });
    }

    const userRes = await query(
      `SELECT id, full_name, email, phone, role, is_verified, created_at
       FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );
    if (userRes.rows.length === 0) {
      await logAuthEvent({ email, eventType: 'verify_fail', req });
      return res.status(400).json({ error: 'Ungültiger oder abgelaufener Verifizierungscode.' });
    }

    const user = userRes.rows[0];
    const codeRes = await query(
      `SELECT * FROM verification_codes
       WHERE user_id = $1 AND type = 'email_verify' AND used_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 5`,
      [user.id]
    );

    const matched = codeRes.rows.find((row) => verifyCodeHash(code, row.code_hash));
    if (!matched) {
      await logAuthEvent({ userId: user.id, email, eventType: 'verify_fail', req });
      return res.status(400).json({ error: 'Ungültiger oder abgelaufener Code. Fordere ggf. einen neuen Code an.' });
    }

    await withTransaction(async (client) => {
      await client.query('UPDATE verification_codes SET used_at = NOW() WHERE id = $1', [matched.id]);
      await client.query(
        'UPDATE users SET is_verified = TRUE, last_login_at = NOW() WHERE id = $1',
        [user.id]
      );
    });

    user.is_verified = true;
    setSessionCookie(res, user);

    await logAuthEvent({ userId: user.id, email: user.email, eventType: 'verify_ok', req });

    const studio = user.role === 'studio' || user.role === 'admin' ? await getUserStudio(user.id) : null;
    return res.json({
      ok: true,
      user,
      studio,
      message: 'E-Mail erfolgreich bestätigt! Du bist jetzt eingeloggt.',
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/auth/resend-code', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const type = req.body.type === 'password_reset' ? 'password_reset' : 'email_verify';

    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
    }

    const rate = await checkCodeRateLimit(email, type);
    if (rate.limited) {
      return res.status(429).json({
        error: `Bitte warte noch ${rate.retryAfterSec} Sekunden, bevor du einen neuen Code anforderst.`,
        retryAfterSec: rate.retryAfterSec,
      });
    }

    const userRes = await query(
      'SELECT id, full_name, email, is_verified FROM users WHERE LOWER(email) = $1 LIMIT 1',
      [email]
    );
    if (userRes.rows.length === 0) {
      return res.json({
        ok: true,
        message: 'Falls ein Account mit dieser E-Mail existiert, wurde ein neuer 6-stelliger Code gesendet.',
      });
    }

    const user = userRes.rows[0];
    if (type === 'email_verify' && user.is_verified) {
      return res.status(400).json({ error: 'Diese E-Mail-Adresse ist bereits verifiziert. Du kannst dich direkt anmelden.' });
    }

    const { code } = await createVerificationCode({ userId: user.id, email: user.email, type });
    const mailResult =
      type === 'password_reset'
        ? await sendPasswordResetEmail({ to: user.email, fullName: user.full_name, code })
        : await sendVerificationCodeEmail({ to: user.email, fullName: user.full_name, code });

    return res.json({
      ok: true,
      mailStatus: mailResult.status,
      devCode: canExposeDevCode() ? code : undefined,
      message: 'Ein neuer 6-stelliger Code wurde per E-Mail versendet.',
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: 'Bitte gib E-Mail und Passwort ein.' });
    }

    const userRes = await query(
      `SELECT id, full_name, email, phone, password_hash, role, is_verified, created_at
       FROM users WHERE LOWER(email) = $1 LIMIT 1`,
      [email]
    );

    if (userRes.rows.length === 0) {
      await logAuthEvent({ email, eventType: 'login_fail', req });
      return res.status(401).json({ error: 'E-Mail oder Passwort ist ungültig.' });
    }

    const user = userRes.rows[0];
    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      await logAuthEvent({ userId: user.id, email, eventType: 'login_fail', req });
      return res.status(401).json({ error: 'E-Mail oder Passwort ist ungültig.' });
    }

    if (!user.is_verified) {
      await logAuthEvent({ userId: user.id, email, eventType: 'login_fail', req });
      return res.status(403).json({
        error: 'Deine E-Mail-Adresse ist noch nicht bestätigt. Gib bitte deinen 6-stelligen Verifizierungscode ein.',
        code: 'EMAIL_NOT_VERIFIED',
        email: user.email,
      });
    }

    await query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);
    delete user.password_hash;

    setSessionCookie(res, user);
    await logAuthEvent({ userId: user.id, email: user.email, eventType: 'login_ok', req });

    const studio = user.role === 'studio' || user.role === 'admin' ? await getUserStudio(user.id) : null;
    return res.json({ ok: true, user, studio });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/auth/logout', async (req, res) => {
  if (req.user) {
    await logAuthEvent({
      userId: req.user.id,
      email: req.user.email,
      eventType: 'logout',
      req,
    });
  }
  clearSessionCookie(res);
  return res.json({ ok: true });
});

app.post('/api/auth/forgot-password', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
    }

    const rate = await checkCodeRateLimit(email, 'password_reset');
    if (rate.limited) {
      return res.status(429).json({
        error: `Bitte warte noch ${rate.retryAfterSec} Sekunden, bevor du erneut einen Reset-Code anforderst.`,
        retryAfterSec: rate.retryAfterSec,
      });
    }

    const userRes = await query(
      'SELECT id, full_name, email FROM users WHERE LOWER(email) = $1 LIMIT 1',
      [email]
    );

    let devCode;
    if (userRes.rows.length > 0) {
      const user = userRes.rows[0];
      const { code } = await createVerificationCode({
        userId: user.id,
        email: user.email,
        type: 'password_reset',
      });
      await sendPasswordResetEmail({ to: user.email, fullName: user.full_name, code });
      if (canExposeDevCode()) devCode = code;
    }

    return res.json({
      ok: true,
      devCode,
      message: 'Falls ein Account existiert, wurde ein 6-stelliger Reset-Code per E-Mail gesendet.',
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/auth/reset-password', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const code = String(req.body.code || '').replace(/\s+/g, '');
    const newPassword = String(req.body.newPassword || '');

    if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Bitte gib E-Mail und den 6-stelligen Reset-Code ein.' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Das neue Passwort muss mindestens 8 Zeichen lang sein.' });
    }

    const userRes = await query('SELECT id, email FROM users WHERE LOWER(email) = $1 LIMIT 1', [email]);
    if (userRes.rows.length === 0) {
      return res.status(400).json({ error: 'Ungültiger oder abgelaufener Reset-Code.' });
    }

    const user = userRes.rows[0];
    const codeRes = await query(
      `SELECT * FROM verification_codes
       WHERE user_id = $1 AND type = 'password_reset' AND used_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 5`,
      [user.id]
    );

    const matched = codeRes.rows.find((row) => verifyCodeHash(code, row.code_hash));
    if (!matched) {
      return res.status(400).json({ error: 'Ungültiger oder abgelaufener Reset-Code.' });
    }

    const passwordHash = await hashPassword(newPassword);
    await withTransaction(async (client) => {
      await client.query('UPDATE verification_codes SET used_at = NOW() WHERE id = $1', [matched.id]);
      await client.query(
        'UPDATE users SET password_hash = $1, is_verified = TRUE WHERE id = $2',
        [passwordHash, user.id]
      );
    });

    await logAuthEvent({ userId: user.id, email: user.email, eventType: 'password_reset', req });
    return res.json({ ok: true, message: 'Passwort erfolgreich geändert! Du kannst dich jetzt anmelden.' });
  } catch (err) {
    return next(err);
  }
});

// ============================================================================
// ÖFFENTLICHE DEALS & SUCHE
// ============================================================================

app.get('/api/deals', async (req, res, next) => {
  try {
    const category = String(req.query.category || '').trim();
    const search = String(req.query.search || '').trim();
    const timeframe = String(req.query.timeframe || 'all').trim();
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const lastMinuteOnly = req.query.lastMinuteOnly === 'true';
    const sort = String(req.query.sort || 'soonest').trim();

    const totalLiveRes = await query(
      `SELECT COUNT(*)::int AS cnt FROM deals
       WHERE status = 'frei' AND appointment_time >= NOW() - INTERVAL '15 minutes'`
    );
    const totalLiveCount = totalLiveRes.rows[0].cnt;

    const conditions = ["d.status = 'frei'", "d.appointment_time >= NOW() - INTERVAL '15 minutes'"];
    const params = [];
    let idx = 1;

    if (category && category !== 'Alle' && VALID_CATEGORIES.includes(category)) {
      conditions.push(`d.category = $${idx++}`);
      params.push(category);
    }

    if (search) {
      conditions.push(
        `(d.title ILIKE $${idx} OR d.description ILIKE $${idx} OR s.studio_name ILIKE $${idx} OR s.city ILIKE $${idx})`
      );
      params.push(`%${search}%`);
      idx += 1;
    }

    if (timeframe === 'today') {
      conditions.push(
        `(d.appointment_time AT TIME ZONE 'Europe/Berlin')::date = (NOW() AT TIME ZONE 'Europe/Berlin')::date`
      );
    } else if (timeframe === 'tomorrow') {
      conditions.push(
        `(d.appointment_time AT TIME ZONE 'Europe/Berlin')::date = ((NOW() AT TIME ZONE 'Europe/Berlin')::date + INTERVAL '1 day')::date`
      );
    } else if (timeframe === 'week') {
      conditions.push(`d.appointment_time <= NOW() + INTERVAL '7 days'`);
    }

    if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice > 0) {
      conditions.push(`d.new_price <= $${idx++}`);
      params.push(maxPrice);
    }

    if (lastMinuteOnly) {
      conditions.push('d.is_last_minute = TRUE');
    }

    let orderBy = 'd.appointment_time ASC';
    if (sort === 'price_asc') orderBy = 'd.new_price ASC, d.appointment_time ASC';
    if (sort === 'discount_desc') {
      orderBy = 'CASE WHEN d.old_price > 0 THEN (d.old_price - d.new_price) / d.old_price ELSE 0 END DESC, d.appointment_time ASC';
    }

    const userId = req.user ? req.user.id : null;
    params.push(userId);
    const userParamIdx = idx;

    const result = await query(
      `SELECT
         d.id, d.studio_id, d.category, d.title, d.description,
         d.appointment_time, d.duration_min,
         d.old_price::float AS old_price,
         d.new_price::float AS new_price,
         d.is_last_minute, d.status, d.created_at,
         s.studio_name, s.city, s.address, s.phone AS studio_phone,
         s.instagram AS studio_instagram, s.description AS studio_description,
         s.logo_data_url AS studio_logo, s.is_verified AS studio_verified,
         CASE WHEN f.user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_favorite
       FROM deals d
       JOIN studios s ON s.id = d.studio_id
       LEFT JOIN favorites f ON f.deal_id = d.id AND f.user_id = $${userParamIdx}
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${orderBy}
       LIMIT 100`,
      params
    );

    return res.json({
      deals: result.rows,
      totalLiveCount,
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/deals/:id', async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Termin-ID.' });
    }
    const userId = req.user ? req.user.id : null;
    const result = await query(
      `SELECT
         d.*, d.old_price::float AS old_price, d.new_price::float AS new_price,
         s.studio_name, s.city, s.address, s.phone AS studio_phone,
         s.instagram AS studio_instagram, s.description AS studio_description,
         s.logo_data_url AS studio_logo, s.is_verified AS studio_verified,
         CASE WHEN f.user_id IS NOT NULL THEN TRUE ELSE FALSE END AS is_favorite
       FROM deals d
       JOIN studios s ON s.id = d.studio_id
       LEFT JOIN favorites f ON f.deal_id = d.id AND f.user_id = $2
       WHERE d.id = $1 LIMIT 1`,
      [req.params.id, userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Termin nicht gefunden.' });
    }
    return res.json({ deal: result.rows[0] });
  } catch (err) {
    return next(err);
  }
});

// ============================================================================
// MERKLISTE (FAVORITES)
// ============================================================================

app.get('/api/favorites', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      `SELECT
         d.id, d.studio_id, d.category, d.title, d.description,
         d.appointment_time, d.duration_min,
         d.old_price::float AS old_price, d.new_price::float AS new_price,
         d.is_last_minute, d.status,
         s.studio_name, s.city, s.address, s.logo_data_url AS studio_logo,
         s.is_verified AS studio_verified,
         f.created_at AS favorited_at
       FROM favorites f
       JOIN deals d ON d.id = f.deal_id
       JOIN studios s ON s.id = d.studio_id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    return res.json({ favorites: result.rows });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/favorites/:dealId', requireAuth, async (req, res, next) => {
  try {
    const { dealId } = req.params;
    if (!isValidUuid(dealId)) {
      return res.status(400).json({ error: 'Ungültige Termin-ID.' });
    }

    const existing = await query(
      'SELECT 1 FROM favorites WHERE user_id = $1 AND deal_id = $2',
      [req.user.id, dealId]
    );

    if (existing.rows.length > 0) {
      await query('DELETE FROM favorites WHERE user_id = $1 AND deal_id = $2', [req.user.id, dealId]);
      return res.json({ favorited: false });
    }

    const dealExists = await query('SELECT id FROM deals WHERE id = $1', [dealId]);
    if (dealExists.rows.length === 0) {
      return res.status(404).json({ error: 'Termin existiert nicht.' });
    }

    await query(
      'INSERT INTO favorites (user_id, deal_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [req.user.id, dealId]
    );
    return res.json({ favorited: true });
  } catch (err) {
    return next(err);
  }
});

// ============================================================================
// ATOMARE BUCHUNGEN, .ICS-EXPORT & STORNIERUNG
// ============================================================================

app.post('/api/bookings', requireAuth, async (req, res, next) => {
  try {
    const dealId = String(req.body.dealId || '');
    const customerName = String(req.body.customerName || req.user.full_name || '').trim();
    const customerPhone = String(req.body.customerPhone || req.user.phone || '').trim();
    const customerEmail = req.user.email;

    if (!isValidUuid(dealId)) {
      return res.status(400).json({ error: 'Ungültige Termin-ID.' });
    }
    if (customerName.length < 2) {
      return res.status(400).json({ error: 'Bitte gib deinen Namen für die Buchung an.' });
    }

    const txResult = await withTransaction(async (client) => {
      // Atomares Sperren der Deal-Zeile gegen Doppelbuchungen
      const dealRes = await client.query(
        `SELECT d.*, s.studio_name, s.address, s.city, s.phone AS studio_phone,
                u.email AS studio_email
         FROM deals d
         JOIN studios s ON s.id = d.studio_id
         JOIN users u ON u.id = d.owner_id
         WHERE d.id = $1
         FOR UPDATE OF d`,
        [dealId]
      );

      if (dealRes.rows.length === 0) {
        const err = new Error('Dieser Termin wurde nicht gefunden.');
        err.statusCode = 404;
        throw err;
      }

      const deal = dealRes.rows[0];
      if (deal.status !== 'frei') {
        const err = new Error('Dieser Termin wurde leider gerade schon vergeben.');
        err.statusCode = 409;
        throw err;
      }

      if (new Date(deal.appointment_time).getTime() < Date.now() - 15 * 60 * 1000) {
        const err = new Error('Dieser Termin liegt bereits in der Vergangenheit.');
        err.statusCode = 400;
        throw err;
      }

      if (deal.owner_id === req.user.id) {
        const err = new Error('Du kannst deinen eigenen Studio-Termin nicht buchen.');
        err.statusCode = 400;
        throw err;
      }

      // Provisionsberechnung:
      // 10,1 % bei kurzfristigem Last-Minute-Termin
      // 10,0 % bei Neukunde (erste Buchung dieses Kunden bei diesem Studio)
      //  5,0 % bei regulärem Folgetermin
      let bookingType = 'standard';
      let commissionRate = 5.0;

      if (deal.is_last_minute) {
        bookingType = 'last_minute';
        commissionRate = 10.1;
      } else {
        const priorRes = await client.query(
          `SELECT COUNT(*)::int AS cnt FROM bookings
           WHERE studio_id = $1
             AND (customer_id = $2 OR LOWER(customer_email) = LOWER($3))
             AND status != 'storniert'`,
          [deal.studio_id, req.user.id, customerEmail]
        );
        if (priorRes.rows[0].cnt === 0) {
          bookingType = 'neukunde';
          commissionRate = 10.0;
        } else {
          bookingType = 'standard';
          commissionRate = 5.0;
        }
      }

      const priceEur = Number(deal.new_price);
      const commissionEur = Math.round(priceEur * commissionRate) / 100;

      let bookingCode = generateBookingCode();
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const dup = await client.query('SELECT 1 FROM bookings WHERE booking_code = $1', [bookingCode]);
        if (dup.rows.length === 0) break;
        bookingCode = generateBookingCode();
      }

      await client.query("UPDATE deals SET status = 'gebucht' WHERE id = $1", [deal.id]);

      const bookingRes = await client.query(
        `INSERT INTO bookings (
           booking_code, deal_id, studio_id, customer_id,
           customer_name, customer_email, customer_phone,
           booking_type, commission_rate, price_eur, commission_eur, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'gebucht')
         RETURNING *, commission_rate::float AS commission_rate,
                   price_eur::float AS price_eur, commission_eur::float AS commission_eur`,
        [
          bookingCode,
          deal.id,
          deal.studio_id,
          req.user.id,
          customerName,
          customerEmail,
          customerPhone,
          bookingType,
          commissionRate,
          priceEur,
          commissionEur,
        ]
      );

      return {
        booking: bookingRes.rows[0],
        deal,
        studio: {
          studio_name: deal.studio_name,
          address: deal.address,
          city: deal.city,
          phone: deal.studio_phone,
        },
        studioEmail: deal.studio_email,
      };
    });

    // E-Mails an Kunde & Studio (nach Commit)
    await Promise.all([
      sendBookingConfirmationCustomer({
        booking: txResult.booking,
        deal: txResult.deal,
        studio: txResult.studio,
      }),
      sendBookingNotificationStudio({
        to: txResult.studioEmail,
        booking: txResult.booking,
        deal: txResult.deal,
        studio: txResult.studio,
      }),
    ]);

    return res.status(201).json({
      ok: true,
      booking: txResult.booking,
      deal: {
        id: txResult.deal.id,
        title: txResult.deal.title,
        appointment_time: txResult.deal.appointment_time,
        duration_min: txResult.deal.duration_min,
      },
      studio: txResult.studio,
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
});

app.get('/api/bookings/my', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      `SELECT
         b.id, b.booking_code, b.deal_id, b.studio_id,
         b.customer_name, b.customer_email, b.customer_phone,
         b.booking_type, b.commission_rate::float AS commission_rate,
         b.price_eur::float AS price_eur, b.commission_eur::float AS commission_eur,
         b.status, b.created_at,
         d.title AS deal_title, d.category AS deal_category,
         d.appointment_time, d.duration_min, d.is_last_minute,
         s.studio_name, s.city, s.address, s.phone AS studio_phone
       FROM bookings b
       JOIN deals d ON d.id = b.deal_id
       JOIN studios s ON s.id = b.studio_id
       WHERE b.customer_id = $1
       ORDER BY d.appointment_time DESC`,
      [req.user.id]
    );
    return res.json({ bookings: result.rows });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/bookings/:id/ics', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Buchungs-ID.' });
    }

    const result = await query(
      `SELECT b.*, d.title AS deal_title, d.description AS deal_description,
              d.appointment_time, d.duration_min, d.owner_id,
              s.studio_name, s.address, s.city
       FROM bookings b
       JOIN deals d ON d.id = b.deal_id
       JOIN studios s ON s.id = b.studio_id
       WHERE b.id = $1 LIMIT 1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Buchung nicht gefunden.' });
    }

    const row = result.rows[0];
    const isAllowed =
      row.customer_id === req.user.id ||
      row.owner_id === req.user.id ||
      req.user.role === 'admin';
    if (!isAllowed) {
      return res.status(403).json({ error: 'Kein Zugriff auf diese Buchung.' });
    }

    const start = new Date(row.appointment_time);
    const end = new Date(start.getTime() + Number(row.duration_min || 60) * 60 * 1000);
    const location = [row.studio_name, row.address, row.city].filter(Boolean).join(', ');
    const description = [
      `Buchungscode: ${row.booking_code}`,
      `Studio: ${row.studio_name}`,
      `Preis: ${Number(row.price_eur).toFixed(2).replace('.', ',')} EUR (Bezahlung vor Ort im Studio)`,
      row.deal_description ? `Hinweis: ${row.deal_description}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const icsLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//LAST CALL//Beauty Booking//DE',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${row.id}@lastcall-beauty.de`,
      `DTSTAMP:${formatIcsUtc(new Date())}`,
      `DTSTART:${formatIcsUtc(start)}`,
      `DTEND:${formatIcsUtc(end)}`,
      `SUMMARY:${escapeIcsText(`LAST CALL: ${row.deal_title} (${row.studio_name})`)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      `LOCATION:${escapeIcsText(location)}`,
      'STATUS:CONFIRMED',
      'END:VEVENT',
      'END:VCALENDAR',
    ];

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="lastcall-${row.booking_code}.ics"`);
    return res.send(icsLines.join('\r\n'));
  } catch (err) {
    return next(err);
  }
});

app.post('/api/bookings/:id/cancel', requireAuth, async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Buchungs-ID.' });
    }

    const txResult = await withTransaction(async (client) => {
      const resRow = await client.query(
        `SELECT b.*, d.title, d.appointment_time, d.duration_min, d.owner_id, d.status AS deal_status,
                s.studio_name, s.address, s.city, u.email AS studio_email
         FROM bookings b
         JOIN deals d ON d.id = b.deal_id
         JOIN studios s ON s.id = b.studio_id
         JOIN users u ON u.id = d.owner_id
         WHERE b.id = $1
         FOR UPDATE OF b`,
        [req.params.id]
      );

      if (resRow.rows.length === 0) {
        const err = new Error('Buchung nicht gefunden.');
        err.statusCode = 404;
        throw err;
      }

      const row = resRow.rows[0];
      let cancelledBy = null;
      if (row.customer_id === req.user.id) cancelledBy = 'customer';
      else if (row.owner_id === req.user.id) cancelledBy = 'studio';
      else if (req.user.role === 'admin') cancelledBy = 'admin';

      if (!cancelledBy) {
        const err = new Error('Keine Berechtigung zum Stornieren dieser Buchung.');
        err.statusCode = 403;
        throw err;
      }

      if (row.status !== 'gebucht') {
        const err = new Error(`Buchung kann im Status "${row.status}" nicht storniert werden.`);
        err.statusCode = 400;
        throw err;
      }

      await client.query("UPDATE bookings SET status = 'storniert' WHERE id = $1", [row.id]);

      // Slot wieder freigeben, wenn Termin noch in der Zukunft liegt
      const slotFreed = new Date(row.appointment_time).getTime() > Date.now();
      if (slotFreed && row.deal_status === 'gebucht') {
        await client.query("UPDATE deals SET status = 'frei' WHERE id = $1", [row.deal_id]);
      }

      return { row, cancelledBy, slotFreed };
    });

    await sendBookingCancellationEmails({
      booking: txResult.row,
      deal: txResult.row,
      studio: {
        studio_name: txResult.row.studio_name,
        address: txResult.row.address,
        city: txResult.row.city,
      },
      studioEmail: txResult.row.studio_email,
      cancelledBy: txResult.cancelledBy,
    });

    return res.json({
      ok: true,
      slotFreed: txResult.slotFreed,
      message: txResult.slotFreed
        ? 'Termin storniert – der Slot wurde wieder freigegeben und beide Seiten wurden informiert.'
        : 'Termin wurde storniert und beide Seiten wurden per E-Mail informiert.',
    });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ error: err.message });
    }
    return next(err);
  }
});

// ============================================================================
// STUDIO-PORTAL
// ============================================================================

async function ensureStudioForUser(user) {
  let studio = await getUserStudio(user.id);
  if (!studio) {
    const inserted = await query(
      `INSERT INTO studios (owner_id, studio_name, category, city, phone, is_verified)
       VALUES ($1, $2, 'Beauty', '', $3, $4)
       RETURNING *`,
      [user.id, `${user.full_name} Studio`, user.phone || '', user.role === 'admin']
    );
    studio = inserted.rows[0];
  }
  return studio;
}

app.get('/api/studio/profile', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    const studio = await ensureStudioForUser(req.user);
    return res.json({ studio });
  } catch (err) {
    return next(err);
  }
});

app.put('/api/studio/profile', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    const studio = await ensureStudioForUser(req.user);
    const studioName = String(req.body.studio_name || req.body.studioName || studio.studio_name).trim();
    const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : studio.category;
    const city = String(req.body.city ?? studio.city).trim().slice(0, 120);
    const address = String(req.body.address ?? studio.address).trim().slice(0, 240);
    const phone = String(req.body.phone ?? studio.phone).trim().slice(0, 60);
    const instagram = String(req.body.instagram ?? studio.instagram).trim().slice(0, 120);
    const description = String(req.body.description ?? studio.description).trim().slice(0, 1200);
    let logoDataUrl = studio.logo_data_url;

    if (typeof req.body.logo_data_url === 'string') {
      const candidate = req.body.logo_data_url.trim();
      if (candidate === '') {
        logoDataUrl = '';
      } else if (/^data:image\/(webp|png|jpeg|jpg);base64,/i.test(candidate) && candidate.length <= 350000) {
        logoDataUrl = candidate;
      } else {
        return res.status(400).json({
          error: 'Ungültiges Bildformat oder Bild zu groß (max. 400px WebP/JPEG/PNG).',
        });
      }
    }

    if (studioName.length < 2) {
      return res.status(400).json({ error: 'Bitte gib einen gültigen Studio-Namen an.' });
    }

    const updated = await query(
      `UPDATE studios
       SET studio_name = $1, category = $2, city = $3, address = $4,
           phone = $5, instagram = $6, description = $7, logo_data_url = $8
       WHERE id = $9
       RETURNING *`,
      [studioName, category, city, address, phone, instagram, description, logoDataUrl, studio.id]
    );

    return res.json({ ok: true, studio: updated.rows[0] });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/studio/deals', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    const studio = await ensureStudioForUser(req.user);
    const result = await query(
      `SELECT d.*, d.old_price::float AS old_price, d.new_price::float AS new_price,
              b.booking_code, b.customer_name, b.status AS booking_status
       FROM deals d
       LEFT JOIN LATERAL (
         SELECT booking_code, customer_name, status
         FROM bookings
         WHERE deal_id = d.id AND status != 'storniert'
         ORDER BY created_at DESC LIMIT 1
       ) b ON TRUE
       WHERE d.studio_id = $1
       ORDER BY d.appointment_time DESC`,
      [studio.id]
    );
    return res.json({ deals: result.rows, studio });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/studio/deals', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    const studio = await ensureStudioForUser(req.user);
    const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : 'Beauty';
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim().slice(0, 1000);
    const appointmentTime = new Date(req.body.appointment_time || req.body.appointmentTime);
    const durationMin = Math.min(480, Math.max(10, Number(req.body.duration_min || req.body.durationMin || 60)));
    const oldPrice = Number(req.body.old_price ?? req.body.oldPrice ?? 0);
    const newPrice = Number(req.body.new_price ?? req.body.newPrice ?? 0);
    const isLastMinute = req.body.is_last_minute !== undefined ? Boolean(req.body.is_last_minute) : true;

    if (title.length < 3) {
      return res.status(400).json({ error: 'Bitte gib einen aussagekräftigen Titel für den Termin an.' });
    }
    if (Number.isNaN(appointmentTime.getTime())) {
      return res.status(400).json({ error: 'Bitte wähle ein gültiges Datum und eine Uhrzeit.' });
    }
    if (!Number.isFinite(oldPrice) || !Number.isFinite(newPrice) || newPrice <= 0 || oldPrice < newPrice) {
      return res.status(400).json({
        error: 'Bitte prüfe die Preise (Deal-Preis muss > 0 und kleiner/gleich regulärem Preis sein).',
      });
    }

    const inserted = await query(
      `INSERT INTO deals (
         studio_id, owner_id, category, title, description,
         appointment_time, duration_min, old_price, new_price, is_last_minute, status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'frei')
       RETURNING *, old_price::float AS old_price, new_price::float AS new_price`,
      [
        studio.id,
        req.user.id,
        category,
        title,
        description,
        appointmentTime.toISOString(),
        durationMin,
        oldPrice,
        newPrice,
        isLastMinute,
      ]
    );

    return res.status(201).json({ ok: true, deal: inserted.rows[0] });
  } catch (err) {
    return next(err);
  }
});

app.put('/api/studio/deals/:id', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Termin-ID.' });
    }
    const studio = await ensureStudioForUser(req.user);

    const existing = await query('SELECT * FROM deals WHERE id = $1 AND studio_id = $2', [
      req.params.id,
      studio.id,
    ]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Termin nicht gefunden.' });
    }
    const current = existing.rows[0];

    const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : current.category;
    const title = String(req.body.title ?? current.title).trim();
    const description = String(req.body.description ?? current.description).trim().slice(0, 1000);
    const appointmentTime = req.body.appointment_time
      ? new Date(req.body.appointment_time)
      : new Date(current.appointment_time);
    const durationMin = Math.min(480, Math.max(10, Number(req.body.duration_min ?? current.duration_min)));
    const oldPrice = Number(req.body.old_price ?? current.old_price);
    const newPrice = Number(req.body.new_price ?? current.new_price);
    const isLastMinute =
      req.body.is_last_minute !== undefined ? Boolean(req.body.is_last_minute) : current.is_last_minute;

    if (title.length < 3 || Number.isNaN(appointmentTime.getTime()) || newPrice <= 0 || oldPrice < newPrice) {
      return res.status(400).json({ error: 'Bitte prüfe Titel, Zeitpunkt und Preise.' });
    }

    const updated = await query(
      `UPDATE deals
       SET category = $1, title = $2, description = $3, appointment_time = $4,
           duration_min = $5, old_price = $6, new_price = $7, is_last_minute = $8
       WHERE id = $9 AND studio_id = $10
       RETURNING *, old_price::float AS old_price, new_price::float AS new_price`,
      [
        category,
        title,
        description,
        appointmentTime.toISOString(),
        durationMin,
        oldPrice,
        newPrice,
        isLastMinute,
        current.id,
        studio.id,
      ]
    );

    return res.json({ ok: true, deal: updated.rows[0] });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/studio/deals/:id/duplicate', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Termin-ID.' });
    }
    const studio = await ensureStudioForUser(req.user);

    const existing = await query('SELECT * FROM deals WHERE id = $1 AND studio_id = $2', [
      req.params.id,
      studio.id,
    ]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Termin nicht gefunden.' });
    }
    const src = existing.rows[0];
    const baseTime = Math.max(Date.now() + 2 * 60 * 60 * 1000, new Date(src.appointment_time).getTime() + 24 * 60 * 60 * 1000);

    const duplicated = await query(
      `INSERT INTO deals (
         studio_id, owner_id, category, title, description,
         appointment_time, duration_min, old_price, new_price, is_last_minute, status
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'frei')
       RETURNING *, old_price::float AS old_price, new_price::float AS new_price`,
      [
        studio.id,
        req.user.id,
        src.category,
        src.title,
        src.description,
        new Date(baseTime).toISOString(),
        src.duration_min,
        src.old_price,
        src.new_price,
        src.is_last_minute,
      ]
    );

    return res.status(201).json({ ok: true, deal: duplicated.rows[0] });
  } catch (err) {
    return next(err);
  }
});

app.delete('/api/studio/deals/:id', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Termin-ID.' });
    }
    const studio = await ensureStudioForUser(req.user);

    const existing = await query('SELECT id, status FROM deals WHERE id = $1 AND studio_id = $2', [
      req.params.id,
      studio.id,
    ]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Termin nicht gefunden.' });
    }
    if (existing.rows[0].status === 'gebucht') {
      return res.status(400).json({
        error: 'Ein aktiv gebuchter Termin kann nicht gelöscht werden. Bitte storniere zuerst die Buchung.',
      });
    }

    await query('DELETE FROM deals WHERE id = $1 AND studio_id = $2', [req.params.id, studio.id]);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/studio/deals/seed-examples', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    const studio = await ensureStudioForUser(req.user);
    const now = Date.now();
    const hour = 60 * 60 * 1000;

    const examples = [
      {
        category: 'Nägel',
        title: 'Shellac Maniküre & Gloss-Finish (Last Minute)',
        description: 'Kurzfristig freigewordener Slot inkl. Nagelhautpflege, Wunschfarbe und UV-Glanzversiegelung.',
        appointment_time: new Date(now + 3 * hour).toISOString(),
        duration_min: 50,
        old_price: 58,
        new_price: 39,
        is_last_minute: true,
      },
      {
        category: 'Wimpern',
        title: 'Wimpernlifting + Keratin-Boost & Färben',
        description: 'Natürlicher Schwung für bis zu 6 Wochen inkl. pflegendem Keratin-Serum.',
        appointment_time: new Date(now + 26 * hour).toISOString(),
        duration_min: 60,
        old_price: 75,
        new_price: 52,
        is_last_minute: true,
      },
      {
        category: 'Hautpflege',
        title: 'Hydra-Glow Facial & Enzympeeling',
        description: 'Tiefenreinigung, sanfte Ausreinigung, Hyaluron-Infusion und beruhigende LED-Lichtmaske.',
        appointment_time: new Date(now + 52 * hour).toISOString(),
        duration_min: 75,
        old_price: 119,
        new_price: 89,
        is_last_minute: false,
      },
    ];

    const created = [];
    for (const ex of examples) {
      const r = await query(
        `INSERT INTO deals (
           studio_id, owner_id, category, title, description,
           appointment_time, duration_min, old_price, new_price, is_last_minute, status
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'frei')
         RETURNING *, old_price::float AS old_price, new_price::float AS new_price`,
        [
          studio.id,
          req.user.id,
          ex.category,
          ex.title,
          ex.description,
          ex.appointment_time,
          ex.duration_min,
          ex.old_price,
          ex.new_price,
          ex.is_last_minute,
        ]
      );
      created.push(r.rows[0]);
    }

    return res.status(201).json({
      ok: true,
      deals: created,
      message: '3 Beispiel-Termine wurden erfolgreich angelegt!',
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/studio/bookings', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    const studio = await ensureStudioForUser(req.user);
    const result = await query(
      `SELECT
         b.id, b.booking_code, b.deal_id, b.customer_name, b.customer_email, b.customer_phone,
         b.booking_type, b.commission_rate::float AS commission_rate,
         b.price_eur::float AS price_eur, b.commission_eur::float AS commission_eur,
         b.status, b.created_at,
         d.title AS deal_title, d.category AS deal_category, d.appointment_time, d.duration_min
       FROM bookings b
       JOIN deals d ON d.id = b.deal_id
       WHERE b.studio_id = $1
       ORDER BY b.created_at DESC`,
      [studio.id]
    );

    const rows = result.rows;
    const activeRows = rows.filter((r) => r.status === 'gebucht' || r.status === 'erledigt');
    const completedRows = rows.filter((r) => r.status === 'erledigt');

    const kpis = {
      totalBookings: rows.length,
      activeBookings: rows.filter((r) => r.status === 'gebucht').length,
      completedBookings: completedRows.length,
      cancelledBookings: rows.filter((r) => r.status === 'storniert').length,
      noShowBookings: rows.filter((r) => r.status === 'nicht_erschienen').length,
      grossRevenueEur: Number(activeRows.reduce((s, r) => s + r.price_eur, 0).toFixed(2)),
      completedRevenueEur: Number(completedRows.reduce((s, r) => s + r.price_eur, 0).toFixed(2)),
      totalCommissionEur: Number(activeRows.reduce((s, r) => s + r.commission_eur, 0).toFixed(2)),
    };

    return res.json({ bookings: rows, kpis });
  } catch (err) {
    return next(err);
  }
});

app.patch('/api/studio/bookings/:id/status', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Buchungs-ID.' });
    }
    const newStatus = String(req.body.status || '');
    if (!['erledigt', 'nicht_erschienen'].includes(newStatus)) {
      return res.status(400).json({ error: 'Erlaubte Statuswerte: erledigt, nicht_erschienen.' });
    }

    const studio = await ensureStudioForUser(req.user);
    const updated = await withTransaction(async (client) => {
      const existing = await client.query(
        'SELECT * FROM bookings WHERE id = $1 AND studio_id = $2 FOR UPDATE',
        [req.params.id, studio.id]
      );
      if (existing.rows.length === 0) {
        const err = new Error('Buchung nicht gefunden.');
        err.statusCode = 404;
        throw err;
      }
      if (existing.rows[0].status === 'storniert') {
        const err = new Error('Eine stornierte Buchung kann nicht mehr geändert werden.');
        err.statusCode = 400;
        throw err;
      }

      const bRes = await client.query(
        `UPDATE bookings SET status = $1 WHERE id = $2
         RETURNING *, commission_rate::float AS commission_rate,
                   price_eur::float AS price_eur, commission_eur::float AS commission_eur`,
        [newStatus, req.params.id]
      );

      if (newStatus === 'erledigt') {
        await client.query("UPDATE deals SET status = 'erledigt' WHERE id = $1", [
          existing.rows[0].deal_id,
        ]);
      }

      return bRes.rows[0];
    });

    return res.json({ ok: true, booking: updated });
  } catch (err) {
    if (err.statusCode) return res.status(err.statusCode).json({ error: err.message });
    return next(err);
  }
});

app.get('/api/studio/bookings/export.csv', requireRole('studio', 'admin'), async (req, res, next) => {
  try {
    const studio = await ensureStudioForUser(req.user);
    const result = await query(
      `SELECT b.booking_code, b.created_at, d.appointment_time, d.title, d.category,
              b.customer_name, b.customer_email, b.booking_type,
              b.price_eur::float AS price_eur, b.commission_rate::float AS commission_rate,
              b.commission_eur::float AS commission_eur, b.status
       FROM bookings b
       JOIN deals d ON d.id = b.deal_id
       WHERE b.studio_id = $1
       ORDER BY b.created_at DESC`,
      [studio.id]
    );

    const headers = [
      'Buchungscode',
      'Gebucht am',
      'Termin',
      'Behandlung',
      'Kategorie',
      'Kunde',
      'Kunden-E-Mail',
      'Buchungstyp',
      'Preis (EUR)',
      'Provisionssatz (%)',
      'Provision (EUR)',
      'Netto Studio (EUR)',
      'Status',
    ];

    const rows = result.rows.map((r) => {
      const effectiveCommission = r.status === 'storniert' ? 0 : r.commission_eur;
      const net = r.status === 'storniert' ? 0 : Number((r.price_eur - effectiveCommission).toFixed(2));
      return [
        r.booking_code,
        new Date(r.created_at).toISOString(),
        new Date(r.appointment_time).toISOString(),
        r.title,
        r.category,
        r.customer_name,
        r.customer_email,
        r.booking_type,
        r.price_eur.toFixed(2).replace('.', ','),
        r.commission_rate.toFixed(1).replace('.', ','),
        effectiveCommission.toFixed(2).replace('.', ','),
        net.toFixed(2).replace('.', ','),
        r.status,
      ];
    });

    const csv = toCsv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lastcall-studio-abrechnung.csv"');
    return res.send(csv);
  } catch (err) {
    return next(err);
  }
});

// ============================================================================
// ADMIN-ZENTRALE (/api/admin/*)
// ============================================================================

app.get('/api/admin/overview', requireRole('admin'), async (req, res, next) => {
  try {
    const [usersRes, studiosRes, dealsRes, bookingsRes, emailsRes, authRes] = await Promise.all([
      query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_verified)::int AS verified FROM users`),
      query(`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_verified)::int AS verified FROM studios`),
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'frei' AND appointment_time >= NOW() - INTERVAL '15 minutes')::int AS open_upcoming
         FROM deals`
      ),
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'gebucht')::int AS active,
                COUNT(*) FILTER (WHERE status = 'erledigt')::int AS completed,
                COUNT(*) FILTER (WHERE status = 'storniert')::int AS cancelled,
                COUNT(*) FILTER (WHERE status = 'nicht_erschienen')::int AS no_show,
                COALESCE(SUM(price_eur) FILTER (WHERE status IN ('gebucht', 'erledigt')), 0)::float AS gross_revenue_eur,
                COALESCE(SUM(commission_eur) FILTER (WHERE status IN ('gebucht', 'erledigt')), 0)::float AS total_commission_eur
         FROM bookings`
      ),
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
                COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
                COUNT(*) FILTER (WHERE status = 'dev_console')::int AS dev_console
         FROM email_logs`
      ),
      query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE event_type = 'login_fail' AND created_at > NOW() - INTERVAL '24 hours')::int AS failed_24h
         FROM auth_logs`
      ),
    ]);

    return res.json({
      kpis: {
        users: usersRes.rows[0],
        studios: studiosRes.rows[0],
        deals: dealsRes.rows[0],
        bookings: bookingsRes.rows[0],
        emails: emailsRes.rows[0],
        auth: authRes.rows[0],
      },
      smtpConfigured: isSmtpConfigured(),
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/admin/email-logs', requireRole('admin'), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));

    const conds = [];
    const params = [];
    let idx = 1;

    if (q) {
      conds.push(
        `(recipient_email ILIKE $${idx} OR subject ILIKE $${idx} OR template_type ILIKE $${idx} OR preview_text ILIKE $${idx})`
      );
      params.push(`%${q}%`);
      idx += 1;
    }
    if (['sent', 'failed', 'dev_console'].includes(status)) {
      conds.push(`status = $${idx++}`);
      params.push(status);
    }

    params.push(limit);
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const result = await query(
      `SELECT * FROM email_logs ${where} ORDER BY created_at DESC LIMIT $${idx}`,
      params
    );

    return res.json({ logs: result.rows });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/admin/email-logs/test', requireRole('admin'), async (req, res, next) => {
  try {
    const recipient = String(req.body.email || req.user.email).trim().toLowerCase();
    if (!isValidEmail(recipient)) {
      return res.status(400).json({ error: 'Bitte gib eine gültige Empfänger-E-Mail-Adresse ein.' });
    }

    const result = await sendAdminTestEmail({
      to: recipient,
      triggeredBy: req.user.email,
    });

    return res.json({
      ok: true,
      result,
      message:
        result.status === 'sent'
          ? `Test-E-Mail an ${recipient} erfolgreich per SMTP versendet.`
          : result.status === 'dev_console'
            ? `Kein SMTP konfiguriert – Test-E-Mail wurde im dev_console-Modus protokolliert.`
            : `SMTP-Fehler beim Versand: ${result.error}`,
    });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/admin/auth-logs', requireRole('admin'), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const eventType = String(req.query.eventType || '').trim();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 100)));

    const conds = [];
    const params = [];
    let idx = 1;

    if (q) {
      conds.push(`(email ILIKE $${idx} OR ip_address ILIKE $${idx} OR user_agent ILIKE $${idx})`);
      params.push(`%${q}%`);
      idx += 1;
    }
    const validEvents = [
      'register',
      'verify_ok',
      'verify_fail',
      'login_ok',
      'login_fail',
      'logout',
      'password_reset',
    ];
    if (validEvents.includes(eventType)) {
      conds.push(`event_type = $${idx++}`);
      params.push(eventType);
    }

    params.push(limit);
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const result = await query(
      `SELECT * FROM auth_logs ${where} ORDER BY created_at DESC LIMIT $${idx}`,
      params
    );

    return res.json({ logs: result.rows });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/admin/users', requireRole('admin'), async (req, res, next) => {
  try {
    const [usersRes, studiosRes] = await Promise.all([
      query(
        `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.is_verified,
                u.created_at, u.last_login_at,
                s.id AS studio_id, s.studio_name, s.is_verified AS studio_verified
         FROM users u
         LEFT JOIN studios s ON s.owner_id = u.id
         ORDER BY u.created_at DESC`
      ),
      query(
        `SELECT s.*, u.full_name AS owner_name, u.email AS owner_email,
                (SELECT COUNT(*)::int FROM deals d WHERE d.studio_id = s.id) AS deal_count,
                (SELECT COUNT(*)::int FROM bookings b WHERE b.studio_id = s.id) AS booking_count
         FROM studios s
         JOIN users u ON u.id = s.owner_id
         ORDER BY s.created_at DESC`
      ),
    ]);

    return res.json({ users: usersRes.rows, studios: studiosRes.rows });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/admin/users/:id/verify', requireRole('admin'), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Nutzer-ID.' });
    }
    const updated = await query(
      `UPDATE users SET is_verified = TRUE WHERE id = $1
       RETURNING id, full_name, email, role, is_verified`,
      [req.params.id]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'Nutzer nicht gefunden.' });
    }
    await logAuthEvent({
      userId: updated.rows[0].id,
      email: updated.rows[0].email,
      eventType: 'verify_ok',
      req,
    });
    return res.json({ ok: true, user: updated.rows[0] });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/admin/users/:id/trigger-reset', requireRole('admin'), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Nutzer-ID.' });
    }
    const userRes = await query('SELECT id, full_name, email FROM users WHERE id = $1 LIMIT 1', [
      req.params.id,
    ]);
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'Nutzer nicht gefunden.' });
    }
    const user = userRes.rows[0];
    const { code } = await createVerificationCode({
      userId: user.id,
      email: user.email,
      type: 'password_reset',
    });
    const mailResult = await sendPasswordResetEmail({
      to: user.email,
      fullName: user.full_name,
      code,
    });

    return res.json({
      ok: true,
      mailStatus: mailResult.status,
      devCode: canExposeDevCode() ? code : undefined,
      message: `Passwort-Reset-Code wurde an ${user.email} gesendet.`,
    });
  } catch (err) {
    return next(err);
  }
});

app.post('/api/admin/studios/:id/verify', requireRole('admin'), async (req, res, next) => {
  try {
    if (!isValidUuid(req.params.id)) {
      return res.status(400).json({ error: 'Ungültige Studio-ID.' });
    }
    const verified = req.body.is_verified !== undefined ? Boolean(req.body.is_verified) : true;
    const updated = await query(
      'UPDATE studios SET is_verified = $1 WHERE id = $2 RETURNING *',
      [verified, req.params.id]
    );
    if (updated.rows.length === 0) {
      return res.status(404).json({ error: 'Studio nicht gefunden.' });
    }
    return res.json({ ok: true, studio: updated.rows[0] });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/admin/bookings', requireRole('admin'), async (req, res, next) => {
  try {
    const result = await query(
      `SELECT
         b.id, b.booking_code, b.customer_name, b.customer_email, b.customer_phone,
         b.booking_type, b.commission_rate::float AS commission_rate,
         b.price_eur::float AS price_eur, b.commission_eur::float AS commission_eur,
         b.status, b.created_at,
         d.title AS deal_title, d.category AS deal_category, d.appointment_time,
         s.studio_name, s.city AS studio_city
       FROM bookings b
       JOIN deals d ON d.id = b.deal_id
       JOIN studios s ON s.id = b.studio_id
       ORDER BY b.created_at DESC
       LIMIT 300`
    );
    return res.json({ bookings: result.rows });
  } catch (err) {
    return next(err);
  }
});

app.get('/api/admin/bookings/export.csv', requireRole('admin'), async (req, res, next) => {
  try {
    const result = await query(
      `SELECT
         b.booking_code, b.created_at, d.appointment_time,
         s.studio_name, s.city, d.title, d.category,
         b.customer_name, b.customer_email, b.booking_type,
         b.price_eur::float AS price_eur, b.commission_rate::float AS commission_rate,
         b.commission_eur::float AS commission_eur, b.status
       FROM bookings b
       JOIN deals d ON d.id = b.deal_id
       JOIN studios s ON s.id = b.studio_id
       ORDER BY b.created_at DESC`
    );

    const headers = [
      'Buchungscode',
      'Gebucht am',
      'Termin',
      'Studio',
      'Stadt',
      'Behandlung',
      'Kategorie',
      'Kunde',
      'Kunden-E-Mail',
      'Buchungstyp',
      'Preis (EUR)',
      'Provisionssatz (%)',
      'Provision (EUR)',
      'Status',
    ];

    const rows = result.rows.map((r) => {
      const effectiveCommission = r.status === 'storniert' ? 0 : r.commission_eur;
      return [
        r.booking_code,
        new Date(r.created_at).toISOString(),
        new Date(r.appointment_time).toISOString(),
        r.studio_name,
        r.city,
        r.title,
        r.category,
        r.customer_name,
        r.customer_email,
        r.booking_type,
        r.price_eur.toFixed(2).replace('.', ','),
        r.commission_rate.toFixed(1).replace('.', ','),
        effectiveCommission.toFixed(2).replace('.', ','),
        r.status,
      ];
    });

    const csv = toCsv(headers, rows);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="lastcall-gesamt-provisionen.csv"');
    return res.send(csv);
  } catch (err) {
    return next(err);
  }
});

// ============================================================================
// API 404 & Fehlerbehandlung
// ============================================================================

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API-Endpunkt nicht gefunden.' });
});

app.use((err, req, res, next) => {
  console.error('[API ERROR]', err);
  if (res.headersSent) return next(err);
  return res.status(err.statusCode || 500).json({
    error: err.statusCode ? err.message : 'Interner Serverfehler. Bitte versuche es später erneut.',
  });
});

module.exports = app;
