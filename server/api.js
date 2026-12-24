import { query, checkDbHealth, resolveDriver, getDatabaseUrl } from "./db.js";
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  extractTokenFromHeaders,
  buildSessionCookie,
  buildClearSessionCookie,
  generateRandomToken,
  hashToken,
  generateBookingCode,
  slugifyStudio,
} from "./auth.js";
import {
  isEmailConfigured,
  getEmailProviderName,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendBookingEmails,
} from "./mailer.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_BRANCHES = ["Beauty", "Wellness", "Gastronomie", "Services"];
const ALLOWED_CATEGORIES = ["Nägel", "Wimpern", "Hautpflege", "Beauty", "Wellness", "Gastronomie"];
const PARTNER_CONTRACT_VERSION = "v1.0-AT";

let schemaEnsured = false;
async function ensureV4Schema() {
  if (schemaEnsured || !getDatabaseUrl()) return;
  try {
    await query(`
      alter table studios
        add column if not exists contract_accepted_at timestamptz,
        add column if not exists contract_version text not null default ''
    `);
    await query(`
      create table if not exists studio_services (
        id uuid primary key default gen_random_uuid(),
        studio_id uuid not null references studios(id) on delete cascade,
        owner_id uuid not null references users(id) on delete cascade,
        category text not null default 'Nägel',
        title text not null,
        description text not null default '',
        duration_min integer not null default 60 check (duration_min >= 10 and duration_min <= 480),
        regular_price numeric(10,2) not null check (regular_price >= 1),
        suggested_last_minute_price numeric(10,2) not null check (suggested_last_minute_price >= 1),
        is_active boolean not null default true,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )
    `);
    schemaEnsured = true;
  } catch (err) {
    console.warn("[Schema Auto-Ensure]", err.message);
  }
}

// Einfaches In-Memory Rate-Limiting für sensible Auth-Endpunkte
const rateLimitStore = new Map();
function checkRateLimit(key, maxRequests = 15, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const entry = rateLimitStore.get(key);
  if (!entry || entry.resetAt <= now) {
    rateLimitStore.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  if (rateLimitStore.size > 5000) {
    for (const [k, v] of rateLimitStore) {
      if (v.resetAt <= now) rateLimitStore.delete(k);
    }
  }
  return entry.count <= maxRequests;
}

function json(statusCode, body, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

function isSecureRequest(headers = {}) {
  const proto = headers["x-forwarded-proto"] || headers["X-Forwarded-Proto"] || "";
  const host = headers.host || headers.Host || "";
  if (proto === "https") return true;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) return false;
  return Boolean(process.env.NETLIFY || process.env.NODE_ENV === "production");
}

function getRequestOrigin(headers = {}) {
  const origin = headers.origin || headers.Origin;
  if (origin) return origin;
  const host = headers.host || headers.Host || "localhost:3000";
  const proto = isSecureRequest(headers) ? "https" : "http";
  return `${proto}://${host}`;
}

function getClientIp(headers = {}) {
  return (
    headers["x-nf-client-connection-ip"] ||
    headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    headers["x-real-ip"] ||
    "unknown"
  );
}

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    phone: row.phone,
    role: row.role,
    email_verified: Boolean(row.email_verified),
    created_at: row.created_at,
  };
}

function normalizeDeal(row) {
  if (!row) return row;
  return {
    id: row.id,
    studio_id: row.studio_id,
    owner_id: row.owner_id,
    branch: row.branch || "Beauty",
    category: row.category,
    title: row.title,
    description: row.description,
    appointment_time: row.appointment_time,
    duration_min: Number(row.duration_min),
    old_price: Number(row.old_price),
    new_price: Number(row.new_price),
    is_last_minute: Boolean(row.is_last_minute),
    status: row.status,
    created_at: row.created_at,
    studios: row.studio_name
      ? {
          id: row.studio_id,
          slug: row.studio_slug,
          studio_name: row.studio_name,
          branch: row.studio_branch || row.branch || "Beauty",
          city: row.city,
          postal_code: row.postal_code || "",
          address: row.address,
          phone: row.phone,
          instagram: row.instagram,
          website: row.website || "",
          opening_hours: row.opening_hours || "",
          description: row.studio_description,
          cancellation_hours: Number(row.cancellation_hours ?? 2),
          is_verified: Boolean(row.is_verified),
          rating_avg: Number(row.rating_avg || 0),
          rating_count: Number(row.rating_count || 0),
        }
      : undefined,
  };
}

async function logAudit(actorId, action, entityType = "", entityId = "", metadata = {}) {
  try {
    await query(
      `insert into audit_logs (actor_id, action, entity_type, entity_id, metadata)
       values ($1, $2, $3, $4, $5::jsonb)`,
      [actorId || null, action, entityType, String(entityId || ""), JSON.stringify(metadata)],
    );
  } catch (err) {
    console.warn("[AuditLog skipped]", err.message);
  }
}

async function authenticateRequest(headers) {
  const token = extractTokenFromHeaders(headers);
  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const rows = await query(
    `select id, email, full_name, phone, role, email_verified, is_active, created_at
     from users where id = $1 limit 1`,
    [payload.sub],
  );
  const user = rows[0];
  if (!user || !user.is_active) return null;
  return user;
}

function validateStudio(body) {
  const required = ["studio_name", "city", "address"];
  if (required.some((key) => !String(body[key] || "").trim())) {
    return "Studio-Name, Stadt und Adresse sind erforderlich.";
  }
  if (String(body.studio_name).length > 120 || String(body.description || "").length > 1200) {
    return "Studio-Name oder Beschreibung ist zu lang.";
  }
  const branch = body.branch || "Beauty";
  if (!ALLOWED_BRANCHES.includes(branch)) {
    return "Ungültige Branche.";
  }
  const cancelHours = Number(body.cancellation_hours ?? 2);
  if (!Number.isInteger(cancelHours) || cancelHours < 0 || cancelHours > 72) {
    return "Die Stornofrist muss zwischen 0 und 72 Stunden liegen.";
  }
  return null;
}

function validateDeal(body) {
  const appointment = Date.parse(body.appointment_time);
  const duration = Number(body.duration_min);
  const oldPrice = Number(body.old_price);
  const newPrice = Number(body.new_price);

  if (!ALLOWED_CATEGORIES.includes(body.category)) {
    return "Bitte wähle eine gültige Kategorie.";
  }
  if (!String(body.title || "").trim() || String(body.title).length > 150) {
    return "Der Behandlungstitel fehlt oder ist zu lang.";
  }
  if (String(body.description || "").length > 1000) {
    return "Die Beschreibung ist zu lang.";
  }
  if (!Number.isFinite(appointment) || appointment <= Date.now()) {
    return "Der Termin muss in der Zukunft liegen.";
  }
  if (!Number.isInteger(duration) || duration < 10 || duration > 480) {
    return "Die Dauer muss zwischen 10 und 480 Minuten liegen.";
  }
  if (!Number.isFinite(oldPrice) || oldPrice < 1 || oldPrice > 10000) {
    return "Der Normalpreis ist ungültig.";
  }
  if (!Number.isFinite(newPrice) || newPrice < 1 || newPrice > 10000) {
    return "Der Angebotspreis ist ungültig.";
  }
  if (newPrice > oldPrice) {
    return "Der LAST CALL Preis darf nicht höher als der Normalpreis sein.";
  }
  if (typeof body.is_last_minute !== "boolean") {
    return "Der Last-Minute-Status ist ungültig.";
  }
  return null;
}

async function expirePastDeals() {
  try {
    await query(
      `update deals set status = 'abgelaufen', updated_at = now()
       where status = 'frei' and appointment_time < now()`,
    );
  } catch {
    // non-fatal
  }
}

async function handlePublicDeals(searchParams) {
  const conditions = [
    "d.status = 'frei'",
    "d.appointment_time > now()",
    "s.status = 'active'",
  ];
  const params = [];

  const category = searchParams.get("category");
  if (category && category !== "Alle" && category !== "Last-Minute") {
    params.push(category);
    conditions.push(`d.category = $${params.length}`);
  }
  if (category === "Last-Minute" || searchParams.get("lastMinute") === "true") {
    conditions.push("d.is_last_minute = true");
  }

  const branch = searchParams.get("branch");
  if (branch && branch !== "Alle" && ALLOWED_BRANCHES.includes(branch)) {
    params.push(branch);
    conditions.push(`d.branch = $${params.length}`);
  }

  const maxPrice = Number(searchParams.get("maxPrice"));
  if (Number.isFinite(maxPrice) && maxPrice > 0) {
    params.push(maxPrice);
    conditions.push(`d.new_price <= $${params.length}`);
  }

  const q = String(searchParams.get("q") || "").trim();
  if (q) {
    params.push(`%${q}%`);
    conditions.push(
      `(d.title ilike $${params.length} or d.description ilike $${params.length} or s.studio_name ilike $${params.length} or s.city ilike $${params.length} or s.address ilike $${params.length})`,
    );
  }

  const rows = await query(
    `select d.*,
        s.slug as studio_slug,
        s.studio_name,
        s.branch as studio_branch,
        s.city,
        s.postal_code,
        s.address,
        s.phone,
        s.instagram,
        s.website,
        s.opening_hours,
        s.description as studio_description,
        s.cancellation_hours,
        s.is_verified,
        s.rating_avg,
        s.rating_count
      from deals d
      join studios s on s.id = d.studio_id
      where ${conditions.join(" and ")}
      order by d.appointment_time asc
      limit 120`,
    params,
  );
  return rows.map(normalizeDeal);
}

async function handleGeminiSearch(queryText) {
  if (!queryText || queryText.length > 300) {
    return json(400, { error: "Bitte gib eine Suche mit maximal 300 Zeichen ein." });
  }
  if (!process.env.GEMINI_API_KEY) {
    return json(503, { error: "Die KI-Suche wird aktiviert, sobald GEMINI_API_KEY hinterlegt ist." });
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const prompt = `Interpretiere diese deutsche Beauty- & Last-Minute-Suche und antworte nur mit gültigem JSON:
{"keyword":"","category":"Alle|Nägel|Wimpern|Hautpflege|Beauty|Wellness|Gastronomie","time":"all|today|tomorrow|week"}
Suche: ${JSON.stringify(queryText)}`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": process.env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
      }),
    },
  );

  if (!response.ok) {
    return json(502, { error: "Gemini konnte die Suche gerade nicht verarbeiten." });
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  try {
    const parsed = JSON.parse(text);
    const categories = ["Alle", ...ALLOWED_CATEGORIES];
    const times = ["all", "today", "tomorrow", "week"];
    return json(200, {
      keyword: String(parsed.keyword || queryText).slice(0, 300),
      category: categories.includes(parsed.category) ? parsed.category : "Alle",
      time: times.includes(parsed.time) ? parsed.time : "all",
    });
  } catch {
    return json(200, { keyword: queryText, category: "Alle", time: "all" });
  }
}

/**
 * Universeller API-Handler für:
 * - Standalone 24/7 Node.js Server (server/index.js)
 * - Netlify Functions (netlify/functions/api.js)
 */
export async function handleApiRequest({ method, rawPath, queryString = "", headers = {}, rawBody = "" }) {
  try {
    const path = String(rawPath || "")
      .replace(/^.*\/api\/?/, "")
      .replace(/^\/+|\/+$/g, "");
    const searchParams = new URLSearchParams(queryString || "");
    const secure = isSecureRequest(headers);
    const origin = getRequestOrigin(headers);
    const clientIp = getClientIp(headers);

    // 1. Health-Check (funktioniert immer – auch ohne DB für Diagnostik)
    if (path === "health" && method === "GET") {
      const db = await checkDbHealth();
      const runtime = process.env.NETLIFY ? "netlify-functions" : "standalone-server";
      return json(db.connected ? 200 : 503, {
        ok: db.connected,
        service: "last-call-api",
        version: "3.0.0",
        runtime,
        database: db,
        features: {
          auth: "postgresql-jwt",
          aiSearch: Boolean(process.env.GEMINI_API_KEY),
          email: getEmailProviderName(),
        },
        timestamp: new Date().toISOString(),
      });
    }

    if (!getDatabaseUrl()) {
      return json(503, {
        error: "Datenbank ist noch nicht verbunden (DATABASE_URL fehlt in den Umgebungsvariablen).",
      });
    }

    await ensureV4Schema();

    let body = {};
    if (rawBody) {
      try {
        body = JSON.parse(rawBody);
      } catch {
        return json(400, { error: "Ungültiges JSON in der Anfrage." });
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json(400, { error: "Die Anfrage muss ein JSON-Objekt enthalten." });
      }
    }

    // 2. Öffentliche Plattform-Statistiken
    if (path === "stats" && method === "GET") {
      const rows = await query(`
        select
          (select count(*)::int from deals d join studios s on s.id = d.studio_id where d.status = 'frei' and d.appointment_time > now() and s.status = 'active') as open_deals,
          (select count(*)::int from studios where status = 'active') as active_studios,
          (select count(*)::int from studios where status = 'active' and is_verified = true) as verified_studios,
          (select count(*)::int from bookings where status in ('gebucht', 'erledigt')) as total_bookings,
          (select coalesce(round(avg(case when old_price > 0 and old_price > new_price then (1 - new_price / old_price) * 100 else 0 end)), 0)::int
           from deals where status = 'frei' and appointment_time > now()) as avg_discount
      `);
      return json(200, { data: rows[0] });
    }

    // 3. Öffentliche Deals & Studios
    if (path === "deals" && method === "GET") {
      return json(200, { data: await handlePublicDeals(searchParams) });
    }

    if (path === "studios" && method === "GET") {
      const rows = await query(`
        select s.id, s.slug, s.studio_name, s.branch, s.category, s.city, s.postal_code, s.address,
               s.instagram, s.website, s.opening_hours, s.description, s.cancellation_hours,
               s.is_verified, s.rating_avg, s.rating_count,
               count(d.id) filter (where d.status = 'frei' and d.appointment_time > now())::int as open_deals_count
        from studios s
        left join deals d on d.studio_id = s.id
        where s.status = 'active'
        group by s.id
        order by s.is_verified desc, open_deals_count desc, s.rating_avg desc
        limit 100
      `);
      return json(200, { data: rows });
    }

    if (path.startsWith("studios/") && path !== "studios/me" && method === "GET") {
      const studioId = path.slice("studios/".length);
      if (!UUID_RE.test(studioId)) {
        return json(400, { error: "Ungültige Studio-ID." });
      }
      const studioRows = await query(
        `select id, slug, studio_name, branch, category, city, postal_code, address,
                phone, instagram, website, opening_hours, description, cancellation_hours,
                is_verified, rating_avg, rating_count, created_at
         from studios where id = $1 and status = 'active' limit 1`,
        [studioId],
      );
      if (!studioRows[0]) return json(404, { error: "Studio nicht gefunden." });

      const [deals, reviews, services] = await Promise.all([
        query(
          `select * from deals where studio_id = $1 and status = 'frei' and appointment_time > now() order by appointment_time asc`,
          [studioId],
        ),
        query(
          `select r.id, r.rating, r.comment, r.created_at,
                  coalesce(nullif(split_part(u.full_name, ' ', 1), ''), 'Verifizierte Kundin') as author_name
           from reviews r
           join users u on u.id = r.customer_id
           where r.studio_id = $1
           order by r.created_at desc
           limit 25`,
          [studioId],
        ),
        query(
          `select id, category, title, description, duration_min, regular_price, suggested_last_minute_price
           from studio_services where studio_id = $1 and is_active = true order by category asc, title asc`,
          [studioId],
        ),
      ]);
      return json(200, { data: { studio: studioRows[0], deals, reviews, services } });
    }

    if (path === "gemini/search" && method === "POST") {
      return handleGeminiSearch(String(body.query || "").trim());
    }

    // 4. Eigenständige Authentifizierung (100 % PostgreSQL)
    if (path === "auth/register" && method === "POST") {
      if (!checkRateLimit(`reg:${clientIp}`, 10)) {
        return json(429, { error: "Zu viele Registrierungen. Bitte warte kurz." });
      }
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const fullName = String(body.full_name || "").trim();
      const phone = String(body.phone || "").trim();
      const requestedRole = body.role === "studio" ? "studio" : "customer";

      if (!EMAIL_RE.test(email) || email.length > 254) {
        return json(400, { error: "Bitte gib eine gültige E-Mail-Adresse ein." });
      }
      if (password.length < 8 || password.length > 128) {
        return json(400, { error: "Das Passwort muss mindestens 8 Zeichen lang sein." });
      }
      if (!fullName || fullName.length > 120) {
        return json(400, { error: "Bitte gib deinen Vor- und Nachnamen an." });
      }
      if (phone.length > 40) {
        return json(400, { error: "Die Telefonnummer ist zu lang." });
      }

      const existing = await query("select id from users where lower(email) = $1 limit 1", [email]);
      if (existing[0]) {
        return json(409, { error: "Diese E-Mail-Adresse ist bereits registriert." });
      }

      // Falls ADMIN_EMAIL gesetzt ist und übereinstimmt, automatisch Admin-Rolle vergeben
      const adminEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
      const role = adminEmail && email === adminEmail ? "admin" : requestedRole;

      const passwordHash = await hashPassword(password);
      const verifyToken = generateRandomToken();
      const requireVerify = process.env.REQUIRE_EMAIL_VERIFICATION === "true";

      const rows = await query(
        `insert into users (email, password_hash, full_name, phone, role, email_verified, verify_token_hash, verify_token_expires, last_login_at)
         values ($1, $2, $3, $4, $5, $6, $7, now() + interval '24 hours', now())
         returning id, email, full_name, phone, role, email_verified, created_at`,
        [email, passwordHash, fullName, phone, role, !requireVerify, verifyToken.hash],
      );
      const user = rows[0];

      await sendVerificationEmail(user, verifyToken.raw, origin);
      await logAudit(user.id, "user.register", "user", user.id, { role: user.role });

      if (requireVerify) {
        return json(201, {
          data: {
            user: sanitizeUser(user),
            requiresVerification: true,
            message: "Account erstellt! Bitte bestätige zuerst deine E-Mail-Adresse.",
          },
        });
      }

      const token = signSessionToken(user);
      return json(
        201,
        { data: { user: sanitizeUser(user), token } },
        { "set-cookie": buildSessionCookie(token, secure) },
      );
    }

    if (path === "auth/login" && method === "POST") {
      if (!checkRateLimit(`login:${clientIp}`, 20)) {
        return json(429, { error: "Zu viele Login-Versuche. Bitte warte einige Minuten." });
      }
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");

      const rows = await query(
        `select id, email, password_hash, full_name, phone, role, email_verified, is_active, created_at
         from users where lower(email) = $1 limit 1`,
        [email],
      );
      const user = rows[0];
      if (!user || !(await verifyPassword(password, user.password_hash))) {
        return json(401, { error: "E-Mail oder Passwort ist falsch." });
      }
      if (!user.is_active) {
        return json(403, { error: "Dieses Konto wurde deaktiviert." });
      }
      if (process.env.REQUIRE_EMAIL_VERIFICATION === "true" && !user.email_verified) {
        return json(403, { error: "Bitte bestätige zuerst deine E-Mail-Adresse." });
      }

      await query("update users set last_login_at = now(), updated_at = now() where id = $1", [user.id]);
      const token = signSessionToken(user);

      return json(
        200,
        { data: { user: sanitizeUser(user), token } },
        { "set-cookie": buildSessionCookie(token, secure) },
      );
    }

    if (path === "auth/logout" && method === "POST") {
      return json(
        200,
        { data: { loggedOut: true } },
        { "set-cookie": buildClearSessionCookie(secure) },
      );
    }

    if (path === "auth/verify-email" && method === "POST") {
      const rawToken = String(body.token || "").trim();
      if (!rawToken) return json(400, { error: "Verifizierungstoken fehlt." });
      const rows = await query(
        `update users
         set email_verified = true, verify_token_hash = null, verify_token_expires = null, updated_at = now()
         where verify_token_hash = $1 and verify_token_expires > now()
         returning id, email, full_name, phone, role, email_verified, created_at`,
        [hashToken(rawToken)],
      );
      if (!rows[0]) {
        return json(400, { error: "Der Bestätigungslink ist ungültig oder abgelaufen." });
      }
      const token = signSessionToken(rows[0]);
      return json(
        200,
        { data: { user: sanitizeUser(rows[0]), token } },
        { "set-cookie": buildSessionCookie(token, secure) },
      );
    }

    if (path === "auth/forgot-password" && method === "POST") {
      if (!checkRateLimit(`reset:${clientIp}`, 8)) {
        return json(429, { error: "Zu viele Anfragen. Bitte versuche es später erneut." });
      }
      if (!isEmailConfigured()) {
        return json(503, {
          error:
            "Der automatische E-Mail-Versand (BREVO_API_KEY oder RESEND_API_KEY) ist noch nicht eingerichtet. Ein Admin kann dir in der Admin-Zentrale sofort einen Reset-Link erzeugen – oder du änderst dein Passwort direkt eingeloggt im Kundenkonto.",
        });
      }

      const email = String(body.email || "").trim().toLowerCase();
      if (EMAIL_RE.test(email)) {
        const resetToken = generateRandomToken();
        const rows = await query(
          `update users
           set reset_token_hash = $1, reset_token_expires = now() + interval '60 minutes', updated_at = now()
           where lower(email) = $2
           returning id, email, full_name`,
          [resetToken.hash, email],
        );
        if (rows[0]) {
          await sendPasswordResetEmail(rows[0], resetToken.raw, origin);
        }
      }
      return json(200, {
        data: { message: "Falls die E-Mail registriert ist, wurde ein Link zum Zurücksetzen gesendet." },
      });
    }

    if (path === "auth/reset-password" && method === "POST") {
      const rawToken = String(body.token || "").trim();
      const newPassword = String(body.password || "");
      if (!rawToken || newPassword.length < 8 || newPassword.length > 128) {
        return json(400, { error: "Ungültiger Link oder Passwort zu kurz (mind. 8 Zeichen)." });
      }
      const passwordHash = await hashPassword(newPassword);
      const rows = await query(
        `update users
         set password_hash = $1, reset_token_hash = null, reset_token_expires = null, updated_at = now()
         where reset_token_hash = $2 and reset_token_expires > now()
         returning id, email, full_name, phone, role, email_verified, created_at`,
        [passwordHash, hashToken(rawToken)],
      );
      if (!rows[0]) {
        return json(400, { error: "Der Reset-Link ist ungültig oder abgelaufen." });
      }
      const token = signSessionToken(rows[0]);
      return json(
        200,
        { data: { user: sanitizeUser(rows[0]), token } },
        { "set-cookie": buildSessionCookie(token, secure) },
      );
    }

    // 5. Ab hier: Authentifizierte Endpunkte
    const user = await authenticateRequest(headers);
    if (!user) {
      return json(401, { error: "Nicht angemeldet. Bitte logge dich ein." });
    }

    if ((path === "auth/me" || path === "profiles/me") && method === "GET") {
      return json(200, { data: sanitizeUser(user) });
    }

    if (path === "auth/profile" && method === "PUT") {
      const fullName = String(body.full_name || "").trim();
      const phone = String(body.phone || "").trim();
      if (!fullName || fullName.length > 120 || phone.length > 40) {
        return json(400, { error: "Bitte prüfe Name und Telefonnummer." });
      }
      const rows = await query(
        `update users set full_name = $1, phone = $2, updated_at = now()
         where id = $3
         returning id, email, full_name, phone, role, email_verified, created_at`,
        [fullName, phone, user.id],
      );
      return json(200, { data: sanitizeUser(rows[0]) });
    }

    if (path === "auth/change-password" && method === "POST") {
      const currentPassword = String(body.current_password || "");
      const newPassword = String(body.new_password || "");
      if (newPassword.length < 8 || newPassword.length > 128) {
        return json(400, { error: "Das neue Passwort muss mindestens 8 Zeichen lang sein." });
      }
      const rows = await query("select password_hash from users where id = $1 limit 1", [user.id]);
      if (!rows[0] || !(await verifyPassword(currentPassword, rows[0].password_hash))) {
        return json(401, { error: "Dein aktuelles Passwort ist nicht korrekt." });
      }
      const newHash = await hashPassword(newPassword);
      await query("update users set password_hash = $1, updated_at = now() where id = $2", [newHash, user.id]);
      await logAudit(user.id, "user.password_change", "user", user.id);
      return json(200, { data: { updated: true } });
    }

    // 6. Serverseitige Merkliste (Favoriten)
    if (path === "favorites" && method === "GET") {
      const rows = await query(
        `select deal_id from favorites where user_id = $1 order by created_at desc`,
        [user.id],
      );
      return json(200, { data: rows.map((r) => r.deal_id) });
    }

    if (path.startsWith("favorites/") && (method === "POST" || method === "DELETE")) {
      const dealId = path.slice("favorites/".length);
      if (!UUID_RE.test(dealId)) return json(400, { error: "Ungültige Termin-ID." });
      if (method === "POST") {
        await query(
          `insert into favorites (user_id, deal_id) values ($1, $2) on conflict do nothing`,
          [user.id, dealId],
        );
      } else {
        await query(`delete from favorites where user_id = $1 and deal_id = $2`, [user.id, dealId]);
      }
      return json(200, { data: { deal_id: dealId, saved: method === "POST" } });
    }

    // 7. Kunden-Buchungen & Bewertungen
    if (path === "customer/bookings" && method === "GET") {
      const rows = await query(
        `select b.*,
                d.title as deal_title, d.appointment_time, d.duration_min, d.category,
                s.studio_name, s.city, s.postal_code, s.address, s.phone as studio_phone,
                s.cancellation_hours, s.is_verified,
                r.id as review_id, r.rating as review_rating
         from bookings b
         left join deals d on d.id = b.deal_id
         left join studios s on s.id = b.studio_id
         left join reviews r on r.booking_id = b.id
         where b.customer_id = $1
         order by b.created_at desc`,
        [user.id],
      );
      const data = rows.map((row) => ({
        ...row,
        price_eur: Number(row.price_eur),
        commission_rate: Number(row.commission_rate),
        commission_eur: Number(row.commission_eur),
        deals: row.deal_title
          ? {
              title: row.deal_title,
              appointment_time: row.appointment_time,
              duration_min: Number(row.duration_min),
              category: row.category,
            }
          : null,
        studios: {
          studio_name: row.studio_name,
          city: row.city,
          postal_code: row.postal_code || "",
          address: row.address,
          phone: row.studio_phone,
          cancellation_hours: Number(row.cancellation_hours ?? 2),
          is_verified: Boolean(row.is_verified),
        },
        review: row.review_id ? { id: row.review_id, rating: Number(row.review_rating) } : null,
      }));
      return json(200, { data });
    }

    if (path === "bookings" && method === "POST") {
      const name = String(body.name || user.full_name || "").trim();
      const email = String(body.email || user.email || "").trim().toLowerCase();
      const phone = String(body.phone || user.phone || "").trim();
      const note = String(body.note || "").trim().slice(0, 400);
      const dealId = String(body.deal_id || "");

      if (!name || name.length > 120 || !EMAIL_RE.test(email) || email.length > 254 || phone.length > 40) {
        return json(400, { error: "Bitte prüfe Name, E-Mail und Telefonnummer." });
      }
      if (!UUID_RE.test(dealId)) {
        return json(400, { error: "Die Termin-ID ist ungültig." });
      }

      // Prüfe Deal & verhindere Selbstbuchung durch eigenes Studio
      const dealCheck = await query(
        `select d.*, s.studio_name, s.address, s.city, s.owner_id as studio_owner_id, u.email as studio_owner_email
         from deals d
         join studios s on s.id = d.studio_id
         join users u on u.id = s.owner_id
         where d.id = $1 and s.status = 'active'
         limit 1`,
        [dealId],
      );
      const targetDeal = dealCheck[0];
      if (!targetDeal) return json(404, { error: "Termin nicht gefunden." });
      if (targetDeal.studio_owner_id === user.id) {
        return json(400, { error: "Du kannst keinen Termin deines eigenen Studios buchen." });
      }

      // Echte Provisionslogik:
      // 10,1 % Last-Minute | 10,0 % Neukunde beim Studio | 5,0 % bestehender Kunde (Standard)
      const prevBookings = await query(
        `select 1 from bookings
         where studio_id = $1 and customer_id = $2 and status in ('gebucht', 'erledigt')
         limit 1`,
        [targetDeal.studio_id, user.id],
      );
      const isNewCustomerForStudio = prevBookings.length === 0;
      const bookingType = targetDeal.is_last_minute
        ? "Last-Minute"
        : isNewCustomerForStudio
          ? "Neukunde"
          : "Standard";
      const commissionRate = bookingType === "Last-Minute" ? 10.1 : bookingType === "Neukunde" ? 10.0 : 5.0;
      const bookingCode = generateBookingCode();

      // Atomarer Slot-Lock + Insert in einer SQL-Anweisung (Race-Condition-sicher auf Neon & pg!)
      const rows = await query(
        `with locked_deal as (
           update deals
           set status = 'gebucht', updated_at = now()
           where id = $1 and status = 'frei' and appointment_time > now()
           returning *
         )
         insert into bookings (
           booking_code, deal_id, studio_id, customer_id,
           customer_name, customer_email, customer_phone, customer_note,
           price_eur, commission_rate, commission_eur, booking_type
         )
         select
           $2, id, studio_id, $3,
           $4, $5, $6, $7,
           new_price, $8, round(new_price * $8 / 100.0, 2), $9
         from locked_deal
         returning *`,
        [dealId, bookingCode, user.id, name, email, phone, note, commissionRate, bookingType],
      );

      if (!rows[0]) {
        return json(409, { error: "Dieser Termin wurde gerade von jemand anderem gebucht oder ist abgelaufen." });
      }

      const booking = rows[0];
      await query(
        `update users set full_name = case when $1 <> '' then $1 else full_name end,
                          phone = case when $2 <> '' then $2 else phone end,
                          updated_at = now()
         where id = $3`,
        [name, phone, user.id],
      );

      await sendBookingEmails({
        booking,
        deal: targetDeal,
        studio: targetDeal,
        studioOwnerEmail: targetDeal.studio_owner_email,
      });
      await logAudit(user.id, "booking.create", "booking", booking.id, {
        booking_code: booking.booking_code,
        booking_type: booking.booking_type,
        price_eur: Number(booking.price_eur),
      });

      return json(201, { data: booking });
    }

    if (path.startsWith("bookings/") && method === "POST") {
      const bookingId = path.slice("bookings/".length);
      if (!UUID_RE.test(bookingId)) return json(400, { error: "Die Buchungs-ID ist ungültig." });

      if (body.action === "cancel") {
        const infoRows = await query(
          `select b.id, b.deal_id, b.status, d.appointment_time, s.cancellation_hours
           from bookings b
           join deals d on d.id = b.deal_id
           join studios s on s.id = b.studio_id
           where b.id = $1 and b.customer_id = $2
           limit 1`,
          [bookingId, user.id],
        );
        const bookingInfo = infoRows[0];
        if (!bookingInfo || bookingInfo.status !== "gebucht") {
          return json(404, { error: "Buchung nicht gefunden oder bereits abgeschlossen." });
        }

        const cancelDeadlineMs =
          new Date(bookingInfo.appointment_time).getTime() -
          Number(bookingInfo.cancellation_hours ?? 2) * 3600 * 1000;
        if (Date.now() > cancelDeadlineMs) {
          return json(400, {
            error: `Kostenlose Online-Stornierung ist nur bis ${bookingInfo.cancellation_hours} Std. vor dem Termin möglich. Bitte kontaktiere das Studio telefonisch.`,
          });
        }

        const reason = String(body.reason || "").trim().slice(0, 300);
        const rows = await query(
          `with canceled as (
             update bookings
             set status = 'storniert', canceled_at = now(), cancel_reason = $3, updated_at = now()
             where id = $1 and customer_id = $2 and status = 'gebucht'
             returning id, deal_id, booking_code
           ),
           reopened as (
             update deals
             set status = 'frei', updated_at = now()
             where id in (select deal_id from canceled) and appointment_time > now()
             returning id
           )
           select id, deal_id, booking_code from canceled`,
          [bookingId, user.id, reason],
        );
        if (!rows[0]) return json(404, { error: "Buchung konnte nicht storniert werden." });

        await logAudit(user.id, "booking.cancel", "booking", bookingId, { reason });
        return json(200, { data: rows[0] });
      }

      if (body.action === "status" && body.status) {
        const allowed = ["erledigt", "nicht_erschienen"];
        if (!allowed.includes(body.status)) return json(400, { error: "Ungültiger Buchungsstatus." });
        if (user.role !== "studio" && user.role !== "admin") {
          return json(403, { error: "Für diese Aktion ist ein Studio- oder Admin-Konto erforderlich." });
        }

        const rows = await query(
          `with updated_booking as (
             update bookings b
             set status = $1,
                 completed_at = case when $1 = 'erledigt' then now() else completed_at end,
                 updated_at = now()
             from studios s
             where b.id = $2
               and b.studio_id = s.id
               and (s.owner_id = $3 or $4 = 'admin')
               and b.status = 'gebucht'
             returning b.*
           ),
           updated_deal as (
             update deals d
             set status = case when $1 = 'erledigt' then 'erledigt' else 'storniert' end,
                 updated_at = now()
             where d.id in (select deal_id from updated_booking)
             returning d.id
           )
           select * from updated_booking`,
          [body.status, bookingId, user.id, user.role],
        );
        if (!rows[0]) return json(404, { error: "Offene Buchung nicht gefunden." });
        await logAudit(user.id, `booking.${body.status}`, "booking", bookingId);
        return json(200, { data: rows[0] });
      }
    }

    // Verifizierte Kundenbewertung (nur nach abgeschlossener Buchung)
    if (path === "reviews" && method === "POST") {
      const bookingId = String(body.booking_id || "");
      const rating = Number(body.rating);
      const comment = String(body.comment || "").trim().slice(0, 600);

      if (!UUID_RE.test(bookingId)) return json(400, { error: "Ungültige Buchungs-ID." });
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return json(400, { error: "Bitte vergib 1 bis 5 Sterne." });
      }

      const bookingRows = await query(
        `select id, studio_id, status from bookings
         where id = $1 and customer_id = $2 limit 1`,
        [bookingId, user.id],
      );
      const booking = bookingRows[0];
      if (!booking || booking.status !== "erledigt") {
        return json(400, { error: "Bewertungen sind nur nach einem erledigten Termin möglich." });
      }

      try {
        const rows = await query(
          `with inserted as (
             insert into reviews (booking_id, studio_id, customer_id, rating, comment)
             values ($1, $2, $3, $4, $5)
             returning *
           ),
           recalc as (
             update studios s
             set rating_avg = coalesce((select round(avg(rating)::numeric, 2) from reviews where studio_id = $2), 0),
                 rating_count = (select count(*)::int from reviews where studio_id = $2),
                 updated_at = now()
             where s.id = $2
             returning s.id
           )
           select * from inserted`,
          [bookingId, booking.studio_id, user.id, rating, comment],
        );
        await logAudit(user.id, "review.create", "studio", booking.studio_id, { rating });
        return json(201, { data: rows[0] });
      } catch (err) {
        if (/unique|duplicate/i.test(err.message)) {
          return json(409, { error: "Du hast diesen Termin bereits bewertet." });
        }
        throw err;
      }
    }

    // 8. Studio-Portal (nur Studio oder Admin)
    if (
      [
        "studios/me",
        "studios",
        "studio/services",
        "studio/deals",
        "studio/bookings",
        "studio/analytics",
        "deals",
        "deals/seed",
      ].includes(path) ||
      (path.startsWith("studio/services/") && method === "DELETE") ||
      (path.startsWith("deals/") && method === "DELETE")
    ) {
      if (user.role !== "studio" && user.role !== "admin") {
        return json(403, { error: "Für diesen Bereich ist ein Studio-Konto erforderlich." });
      }

      if (path === "studios/me" && method === "GET") {
        const rows = await query("select * from studios where owner_id = $1 limit 1", [user.id]);
        return json(200, { data: rows[0] || null });
      }

      if (path === "studios" && method === "POST") {
        const err = validateStudio(body);
        if (err) return json(400, { error: err });

        const existingStudio = await query("select id, contract_accepted_at from studios where owner_id = $1 limit 1", [user.id]);
        const acceptContract = Boolean(body.contract_accepted);
        if (!existingStudio[0]?.contract_accepted_at && !acceptContract) {
          return json(400, {
            error: "Bitte akzeptiere den LAST CALL Studio-Partnervertrag (5 % / 10 % / 10,1 %), um dein Studio freizuschalten.",
          });
        }

        const slug = slugifyStudio(body.studio_name);
        const rows = await query(
          `insert into studios (
             owner_id, slug, studio_name, branch, category, city, postal_code, address,
             phone, instagram, website, opening_hours, description, cancellation_hours,
             contract_accepted_at, contract_version
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, now(), $15)
           on conflict (owner_id) do update set
             studio_name = excluded.studio_name,
             branch = excluded.branch,
             category = excluded.category,
             city = excluded.city,
             postal_code = excluded.postal_code,
             address = excluded.address,
             phone = excluded.phone,
             instagram = excluded.instagram,
             website = excluded.website,
             opening_hours = excluded.opening_hours,
             description = excluded.description,
             cancellation_hours = excluded.cancellation_hours,
             contract_accepted_at = coalesce(studios.contract_accepted_at, case when $16 then now() else null end),
             contract_version = case when studios.contract_version <> '' then studios.contract_version else $15 end,
             updated_at = now()
           returning *`,
          [
            user.id,
            slug,
            String(body.studio_name).trim(),
            body.branch || "Beauty",
            body.category || "Nägel",
            String(body.city || "").trim(),
            String(body.postal_code || "").trim().slice(0, 20),
            String(body.address || "").trim(),
            String(body.phone || "").trim().slice(0, 40),
            String(body.instagram || "").trim().slice(0, 80),
            String(body.website || "").trim().slice(0, 200),
            String(body.opening_hours || "").trim().slice(0, 200),
            String(body.description || "").trim().slice(0, 1200),
            Number(body.cancellation_hours ?? 2),
            PARTNER_CONTRACT_VERSION,
            acceptContract,
          ],
        );
        await logAudit(user.id, "studio.save", "studio", rows[0].id, {
          contract_version: rows[0].contract_version,
        });
        return json(200, { data: rows[0] });
      }

      if (path === "studio/services" && method === "GET") {
        const rows = await query(
          `select sv.* from studio_services sv
           join studios s on s.id = sv.studio_id
           where s.owner_id = $1 and sv.is_active = true
           order by sv.category asc, sv.title asc`,
          [user.id],
        );
        return json(200, { data: rows });
      }

      if (path === "studio/services" && method === "POST") {
        const studioRows = await query("select id from studios where owner_id = $1 limit 1", [user.id]);
        const studio = studioRows[0];
        if (!studio) return json(403, { error: "Bitte speichere zuerst dein Studio-Profil." });

        const category = ALLOWED_CATEGORIES.includes(body.category) ? body.category : "Nägel";
        const title = String(body.title || "").trim();
        const description = String(body.description || "").trim().slice(0, 600);
        const duration = Number(body.duration_min || 60);
        const regularPrice = Number(body.regular_price);
        const lmPrice = Number(body.suggested_last_minute_price || Math.round(regularPrice * 0.75));

        if (!title || title.length > 150) return json(400, { error: "Bitte gib einen Behandlungsnamen an." });
        if (!Number.isInteger(duration) || duration < 10 || duration > 480) {
          return json(400, { error: "Die Dauer muss zwischen 10 und 480 Minuten liegen." });
        }
        if (!Number.isFinite(regularPrice) || regularPrice < 1 || regularPrice > 10000) {
          return json(400, { error: "Bitte gib einen gültigen Normalpreis ein." });
        }
        if (!Number.isFinite(lmPrice) || lmPrice < 1 || lmPrice > regularPrice) {
          return json(400, { error: "Der Last-Call-Vorschlagspreis darf nicht über dem Normalpreis liegen." });
        }

        const rows = await query(
          `insert into studio_services (studio_id, owner_id, category, title, description, duration_min, regular_price, suggested_last_minute_price)
           values ($1, $2, $3, $4, $5, $6, $7, $8)
           returning *`,
          [studio.id, user.id, category, title, description, duration, regularPrice, lmPrice],
        );
        return json(201, { data: rows[0] });
      }

      if (path.startsWith("studio/services/") && method === "DELETE") {
        const serviceId = path.slice("studio/services/".length);
        if (!UUID_RE.test(serviceId)) return json(400, { error: "Ungültige Leistungs-ID." });
        const rows = await query(
          `update studio_services set is_active = false, updated_at = now()
           where id = $1 and owner_id = $2 returning id`,
          [serviceId, user.id],
        );
        if (!rows[0]) return json(404, { error: "Leistung nicht gefunden." });
        return json(200, { data: rows[0] });
      }

      if (path === "studio/deals" && method === "GET") {
        await expirePastDeals();
        const rows = await query(
          `select d.* from deals d
           join studios s on s.id = d.studio_id
           where s.owner_id = $1
           order by d.appointment_time desc
           limit 200`,
          [user.id],
        );
        return json(200, { data: rows });
      }

      if (path === "studio/bookings" && method === "GET") {
        const rows = await query(
          `select b.*, d.title as deal_title, d.appointment_time
           from bookings b
           join studios s on s.id = b.studio_id
           left join deals d on d.id = b.deal_id
           where s.owner_id = $1
           order by b.created_at desc
           limit 300`,
          [user.id],
        );
        const data = rows.map((row) => ({
          ...row,
          price_eur: Number(row.price_eur),
          commission_rate: Number(row.commission_rate),
          commission_eur: Number(row.commission_eur),
          deals: row.deal_title
            ? { title: row.deal_title, appointment_time: row.appointment_time }
            : null,
        }));
        return json(200, { data });
      }

      if (path === "studio/analytics" && method === "GET") {
        const rows = await query(
          `select
             count(*) filter (where b.status = 'erledigt')::int as completed_count,
             count(*) filter (where b.status = 'nicht_erschienen')::int as noshow_count,
             coalesce(sum(b.price_eur) filter (where b.status = 'erledigt'), 0)::numeric(10,2) as total_revenue,
             coalesce(sum(b.commission_eur) filter (where b.status = 'erledigt'), 0)::numeric(10,2) as total_commission,
             coalesce(sum(b.commission_eur) filter (where b.status = 'erledigt' and b.booking_type = 'Standard'), 0)::numeric(10,2) as commission_standard,
             coalesce(sum(b.commission_eur) filter (where b.status = 'erledigt' and b.booking_type = 'Neukunde'), 0)::numeric(10,2) as commission_new_customer,
             coalesce(sum(b.commission_eur) filter (where b.status = 'erledigt' and b.booking_type = 'Last-Minute'), 0)::numeric(10,2) as commission_last_minute
           from bookings b
           join studios s on s.id = b.studio_id
           where s.owner_id = $1`,
          [user.id],
        );
        return json(200, { data: rows[0] });
      }

      if (path === "deals" && (method === "POST" || method === "PUT")) {
        const err = validateDeal(body);
        if (err) return json(400, { error: err });

        const studioRows = await query("select * from studios where owner_id = $1 limit 1", [user.id]);
        const studio = studioRows[0];
        if (!studio) return json(403, { error: "Lege zuerst ein Studio-Profil an." });
        if (studio.status === "suspended") {
          return json(403, { error: "Dein Studio-Konto ist aktuell pausiert." });
        }

        if (method === "PUT") {
          if (!UUID_RE.test(String(body.id || ""))) {
            return json(400, { error: "Termin-ID ist ungültig." });
          }
          const rows = await query(
            `update deals set
               category = $1,
               title = $2,
               description = $3,
               appointment_time = $4,
               duration_min = $5,
               old_price = $6,
               new_price = $7,
               is_last_minute = $8,
               updated_at = now()
             where id = $9 and owner_id = $10 and status = 'frei'
             returning *`,
            [
              body.category,
              String(body.title).trim(),
              String(body.description || "").trim(),
              body.appointment_time,
              Number(body.duration_min),
              Number(body.old_price),
              Number(body.new_price),
              Boolean(body.is_last_minute),
              body.id,
              user.id,
            ],
          );
          if (!rows[0]) return json(404, { error: "Freier Termin nicht gefunden oder bereits gebucht." });
          return json(200, { data: rows[0] });
        }

        const rows = await query(
          `insert into deals (
             studio_id, owner_id, branch, category, title, description,
             appointment_time, duration_min, old_price, new_price, is_last_minute, status
           )
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'frei')
           returning *`,
          [
            studio.id,
            user.id,
            studio.branch || "Beauty",
            body.category,
            String(body.title).trim(),
            String(body.description || "").trim(),
            body.appointment_time,
            Number(body.duration_min),
            Number(body.old_price),
            Number(body.new_price),
            Boolean(body.is_last_minute),
          ],
        );
        return json(201, { data: rows[0] });
      }

      if (path.startsWith("deals/") && method === "DELETE") {
        const dealId = path.slice("deals/".length);
        if (!UUID_RE.test(dealId)) return json(400, { error: "Termin-ID ist ungültig." });
        const rows = await query(
          `delete from deals where id = $1 and owner_id = $2 and status = 'frei' returning id`,
          [dealId, user.id],
        );
        if (!rows[0]) return json(404, { error: "Termin nicht löschbar (bereits gebucht oder nicht vorhanden)." });
        return json(200, { data: rows[0] });
      }

      if (path === "deals/seed" && method === "POST") {
        const studioRows = await query("select * from studios where owner_id = $1 limit 1", [user.id]);
        const studio = studioRows[0];
        if (!studio) return json(403, { error: "Lege zuerst ein Studio-Profil an." });
        const rows = await query(
          `insert into deals (studio_id, owner_id, branch, category, title, description, appointment_time, duration_min, old_price, new_price, is_last_minute)
           values
             ($1, $2, $3, 'Nägel', 'Gel-Nägel Refill inkl. Shellac', 'Kurzfristig frei gewordener Nachmittagstermin.', now() + interval '4 hours', 60, 59, 39, true),
             ($1, $2, $3, 'Wimpern', 'Lash Lifting + Färben', 'Inklusive pflegendem Keratin-Boost.', now() + interval '24 hours', 50, 65, 45, true),
             ($1, $2, $3, 'Hautpflege', 'Hydra-Glow Express-Behandlung', 'Frischekick & Tiefenreinigung.', now() + interval '29 hours', 60, 89, 64, false)
           returning *`,
          [studio.id, user.id, studio.branch || "Beauty"],
        );
        return json(201, { data: rows });
      }
    }

    // 9. Admin-Dashboard Endpunkte (Plattform-Steuerung)
    if (path.startsWith("admin/")) {
      if (user.role !== "admin") {
        return json(403, { error: "Nur für Plattform-Administratoren zugänglich." });
      }

      if (path === "admin/overview" && method === "GET") {
        const [summaryRows, studios, users, recentBookings, recentLogs] = await Promise.all([
          query(`
            select
              (select count(*)::int from users) as total_users,
              (select count(*)::int from studios) as total_studios,
              (select count(*)::int from studios where is_verified = true) as verified_studios,
              (select count(*)::int from deals where status = 'frei' and appointment_time > now()) as active_deals,
              (select count(*)::int from bookings) as total_bookings,
              (select coalesce(sum(price_eur), 0)::numeric(12,2) from bookings where status = 'erledigt') as total_gmv,
              (select coalesce(sum(commission_eur), 0)::numeric(12,2) from bookings where status = 'erledigt') as total_commission
          `),
          query(`
            select s.*, u.email as owner_email, u.full_name as owner_name,
                   count(d.id) filter (where d.status = 'frei' and d.appointment_time > now())::int as open_deals_count,
                   count(b.id)::int as bookings_count
            from studios s
            join users u on u.id = s.owner_id
            left join deals d on d.studio_id = s.id
            left join bookings b on b.studio_id = s.id
            group by s.id, u.email, u.full_name
            order by s.created_at desc
            limit 100
          `),
          query(`
            select id, email, full_name, phone, role, is_active, last_login_at, created_at
            from users
            order by created_at desc
            limit 100
          `),
          query(`
            select b.id, b.booking_code, b.customer_name, b.price_eur, b.commission_rate, b.commission_eur,
                   b.booking_type, b.status, b.created_at, s.studio_name, d.title as deal_title
            from bookings b
            left join studios s on s.id = b.studio_id
            left join deals d on d.id = b.deal_id
            order by b.created_at desc
            limit 50
          `),
          query(`
            select a.id, a.action, a.entity_type, a.entity_id, a.metadata, a.created_at, u.email as actor_email
            from audit_logs a
            left join users u on u.id = a.actor_id
            order by a.created_at desc
            limit 40
          `),
        ]);

        return json(200, {
          data: {
            summary: summaryRows[0],
            studios,
            users,
            recentBookings,
            recentLogs,
          },
        });
      }

      if (path.startsWith("admin/users/") && path.endsWith("/reset-link") && method === "POST") {
        const targetUserId = path.slice("admin/users/".length, -"/reset-link".length);
        if (!UUID_RE.test(targetUserId)) return json(400, { error: "Ungültige Nutzer-ID." });
        const resetToken = generateRandomToken();
        const rows = await query(
          `update users
           set reset_token_hash = $1, reset_token_expires = now() + interval '60 minutes', updated_at = now()
           where id = $2
           returning id, email`,
          [resetToken.hash, targetUserId],
        );
        if (!rows[0]) return json(404, { error: "Nutzer nicht gefunden." });
        const base = (process.env.APP_URL || origin).replace(/\/+$/, "");
        const resetUrl = `${base}/?reset_token=${encodeURIComponent(resetToken.raw)}`;
        await logAudit(user.id, "admin.user.reset_link", "user", targetUserId);
        return json(200, { data: { email: rows[0].email, reset_url: resetUrl } });
      }

      if (path.startsWith("admin/studios/") && method === "POST") {
        const studioId = path.slice("admin/studios/".length);
        if (!UUID_RE.test(studioId)) return json(400, { error: "Ungültige Studio-ID." });

        const updates = [];
        const params = [];

        if (typeof body.is_verified === "boolean") {
          params.push(body.is_verified);
          updates.push(`is_verified = $${params.length}`);
        }
        if (["active", "pending", "suspended"].includes(body.status)) {
          params.push(body.status);
          updates.push(`status = $${params.length}`);
        }
        if (updates.length === 0) {
          return json(400, { error: "Keine gültige Änderung angegeben." });
        }

        params.push(studioId);
        const rows = await query(
          `update studios set ${updates.join(", ")}, updated_at = now()
           where id = $${params.length}
           returning *`,
          params,
        );
        if (!rows[0]) return json(404, { error: "Studio nicht gefunden." });
        await logAudit(user.id, "admin.studio.update", "studio", studioId, body);
        return json(200, { data: rows[0] });
      }
    }

    return json(404, { error: "API-Endpunkt nicht gefunden." });
  } catch (error) {
    console.error("[LAST CALL API Error]", error);
    const msg = String(error?.message || "");
    if (error?.code === "42P01" || /relation ".*" does not exist/i.test(msg)) {
      return json(503, {
        error:
          "Datenbank ist verbunden, aber die Tabellen fehlen noch. Bitte führe einmalig database/schema.sql im Neon SQL-Editor aus.",
      });
    }
    if (error?.code === "INVALID_DB_URL" || /connection string.*not a valid url/i.test(msg)) {
      return json(503, {
        error:
          "DATABASE_URL hat ein ungültiges Format. Bitte in Netlify nur postgresql://... eintragen (ohne 'psql' oder Anführungszeichen).",
      });
    }
    if (error?.code === "28P01" || /password authentication failed/i.test(msg)) {
      return json(503, {
        error: "Datenbank-Login fehlgeschlagen (Passwort in DATABASE_URL stimmt nicht).",
      });
    }
    if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|fetch failed|Error connecting to database/i.test(msg)) {
      return json(503, {
        error: "Datenbank ist gerade nicht erreichbar. Bitte prüfe DATABASE_URL und ob Neon aktiv ist.",
      });
    }
    return json(500, { error: "Interner Serverfehler." });
  }
}

export { expirePastDeals, resolveDriver };
