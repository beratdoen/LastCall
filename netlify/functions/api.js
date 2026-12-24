import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL);

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
    body: JSON.stringify(body),
  };
}

async function verifySupabaseUser(event) {
  const authorization = event.headers.authorization || event.headers.Authorization;
  if (!authorization?.startsWith("Bearer ")) return null;
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    throw new Error("Supabase Auth ist nicht auf dem Server konfiguriert.");
  }

  const token = authorization.slice(7);
  const response = await fetch(`${process.env.SUPABASE_URL}/auth/v1/user`, {
    headers: {
      authorization: `Bearer ${token}`,
      apikey: process.env.SUPABASE_ANON_KEY,
    },
  });

  if (!response.ok) return null;
  return response.json();
}

function requireUser(event) {
  return verifySupabaseUser(event);
}

function normalizeDeal(row) {
  if (!row) return row;
  return {
    ...row,
    studios: row.studio_name ? {
      studio_name: row.studio_name,
      city: row.city,
      address: row.address,
      phone: row.phone,
      instagram: row.instagram,
      description: row.studio_description,
    } : undefined,
  };
}

async function getDeals() {
  const rows = await sql`
    select d.*, s.studio_name, s.city, s.address, s.phone, s.instagram,
      s.description as studio_description
    from deals d
    join studios s on s.id = d.studio_id
    where d.status = 'frei' and d.appointment_time >= now()
    order by d.appointment_time asc
  `;
  return rows.map(normalizeDeal);
}

async function ensureProfile(user, body = {}) {
  const requestedRole = user.user_metadata?.role;
  const role = requestedRole === "studio" ? "studio" : "customer";
  const fullName = String(body.full_name || user.user_metadata?.full_name || "").trim();
  const phone = String(body.phone || user.user_metadata?.phone || "").trim();
  const rows = await sql`
    insert into profiles (id, full_name, email, phone, role)
    values (${user.id}, ${fullName}, ${user.email}, ${phone}, ${role})
    on conflict (id) do update set
      email = excluded.email,
      full_name = case when ${fullName} <> '' then ${fullName} else profiles.full_name end,
      phone = case when ${phone} <> '' then ${phone} else profiles.phone end,
      updated_at = now()
    returning *
  `;
  return rows[0];
}

function validateStudio(body) {
  const required = ["studio_name", "city", "address"];
  if (required.some((key) => !String(body[key] || "").trim())) {
    return "Studio-Name, Ort und Adresse sind erforderlich.";
  }
  if (String(body.studio_name).length > 120 || String(body.description || "").length > 1000) {
    return "Studio-Name oder Beschreibung ist zu lang.";
  }
  return null;
}

function validateDeal(body) {
  const categories = ["Nägel", "Wimpern", "Hautpflege", "Beauty"];
  const appointment = Date.parse(body.appointment_time);
  const duration = Number(body.duration_min);
  const oldPrice = Number(body.old_price);
  const newPrice = Number(body.new_price);

  if (!categories.includes(body.category)) return "Bitte wähle eine gültige Kategorie.";
  if (!String(body.title || "").trim() || String(body.title).length > 150) {
    return "Der Behandlungstitel fehlt oder ist zu lang.";
  }
  if (String(body.description || "").length > 1000) return "Die Beschreibung ist zu lang.";
  if (!Number.isFinite(appointment) || appointment <= Date.now()) return "Der Termin muss in der Zukunft liegen.";
  if (!Number.isInteger(duration) || duration < 15 || duration > 300) return "Die Dauer muss zwischen 15 und 300 Minuten liegen.";
  if (!Number.isFinite(oldPrice) || oldPrice < 1 || oldPrice > 10000) return "Der Normalpreis ist ungültig.";
  if (!Number.isFinite(newPrice) || newPrice < 1 || newPrice > 10000) return "Der Angebotspreis ist ungültig.";
  if (typeof body.is_last_minute !== "boolean") return "Der Last-Minute-Status ist ungültig.";
  return null;
}

async function requireStudioProfile(user) {
  const profile = await ensureProfile(user);
  if (profile.role !== "studio") return null;
  return profile;
}

async function geminiSearch(query) {
  if (!query || query.length > 300) {
    return json(400, { error: "Bitte gib eine Suche mit maximal 300 Zeichen ein." });
  }
  if (!process.env.GEMINI_API_KEY) {
    return json(503, { error: "Die KI-Suche wird aktiviert, sobald der Gemini API-Key hinterlegt ist." });
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const prompt = `Interpretiere diese deutsche Beauty-Suche und antworte nur mit gültigem JSON:
{"keyword":"","category":"Alle|Nägel|Wimpern|Hautpflege|Beauty","time":"all|today|tomorrow|week"}
Suche: ${JSON.stringify(query)}`;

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
    return json(502, { error: "Gemini konnte die Suche nicht verarbeiten." });
  }

  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  try {
    const parsed = JSON.parse(text);
    const categories = ["Alle", "Nägel", "Wimpern", "Hautpflege", "Beauty"];
    const times = ["all", "today", "tomorrow", "week"];
    return json(200, {
      keyword: String(parsed.keyword || query).slice(0, 300),
      category: categories.includes(parsed.category) ? parsed.category : "Alle",
      time: times.includes(parsed.time) ? parsed.time : "all",
    });
  } catch {
    return json(200, { keyword: query, category: "Alle", time: "all" });
  }
}

export async function handler(event) {
  try {
    if (!process.env.DATABASE_URL) {
      return json(500, { error: "DATABASE_URL ist nicht konfiguriert." });
    }

    const path = (event.path || "").replace(/^.*\/api\/?/, "").replace(/^\/+|\/+$/g, "");
    const method = event.httpMethod;
    let body = {};
    if (event.body) {
      try { body = JSON.parse(event.body); } catch { return json(400, { error: "Ungültiges JSON." }); }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json(400, { error: "Die Anfrage muss ein JSON-Objekt enthalten." });
      }
    }

    if (path === "deals" && method === "GET") return json(200, { data: await getDeals() });

    if (path === "gemini/search" && method === "POST") {
      return geminiSearch(String(body.query || "").trim());
    }

    const user = await requireUser(event);
    if (!user) return json(401, { error: "Nicht angemeldet." });

    if (path === "profiles" && method === "POST") {
      return json(200, { data: await ensureProfile(user, body) });
    }
    if (path === "profiles/me" && method === "GET") {
      const profile = await ensureProfile(user);
      return json(200, { data: profile });
    }

    if (path === "studios/me" && method === "GET") {
      const profile = await requireStudioProfile(user);
      if (!profile) return json(403, { error: "Für diesen Bereich ist ein Studio-Konto erforderlich." });
      const rows = await sql`select * from studios where owner_id = ${user.id} limit 1`;
      return json(200, { data: rows[0] || null });
    }
    if (path === "studios" && method === "POST") {
      const profile = await requireStudioProfile(user);
      if (!profile) return json(403, { error: "Für diesen Bereich ist ein Studio-Konto erforderlich." });
      const validationError = validateStudio(body);
      if (validationError) return json(400, { error: validationError });
      const rows = await sql`
        insert into studios (owner_id, studio_name, category, city, address, phone, instagram, description)
        values (${user.id}, ${body.studio_name}, ${body.category || "Nägel"}, ${body.city || ""}, ${body.address || ""}, ${body.phone || ""}, ${body.instagram || ""}, ${body.description || ""})
        on conflict (owner_id) do update set
          studio_name = excluded.studio_name,
          category = excluded.category,
          city = excluded.city,
          address = excluded.address,
          phone = excluded.phone,
          instagram = excluded.instagram,
          description = excluded.description,
          updated_at = now()
        returning *
      `;
      return json(200, { data: rows[0] });
    }

    if (path === "studio/deals" && method === "GET") {
      const profile = await requireStudioProfile(user);
      if (!profile) return json(403, { error: "Für diesen Bereich ist ein Studio-Konto erforderlich." });
      const rows = await sql`
        select d.* from deals d
        join studios s on s.id = d.studio_id
        where s.owner_id = ${user.id}
        order by d.appointment_time asc
      `;
      return json(200, { data: rows });
    }
    if (path === "studio/bookings" && method === "GET") {
      const profile = await requireStudioProfile(user);
      if (!profile) return json(403, { error: "Für diesen Bereich ist ein Studio-Konto erforderlich." });
      const rows = await sql`
        select b.*, d.title as deal_title, d.appointment_time
        from bookings b
        join studios s on s.id = b.studio_id
        left join deals d on d.id = b.deal_id
        where s.owner_id = ${user.id}
        order by b.created_at desc
      `;
      const data = rows.map((row) => ({
        ...row,
        deals: row.deal_title ? { title: row.deal_title, appointment_time: row.appointment_time } : null,
      }));
      return json(200, { data });
    }

    if (path === "customer/bookings" && method === "GET") {
      const rows = await sql`
        select b.*, d.title as deal_title, d.appointment_time, d.duration_min, d.category,
          s.studio_name, s.city, s.address, s.phone
        from bookings b
        left join deals d on d.id = b.deal_id
        left join studios s on s.id = b.studio_id
        where b.customer_id = ${user.id}
        order by b.created_at desc
      `;
      const data = rows.map((row) => ({
        ...row,
        deals: row.deal_title ? { title: row.deal_title, appointment_time: row.appointment_time, duration_min: row.duration_min, category: row.category } : null,
        studios: { studio_name: row.studio_name, city: row.city, address: row.address, phone: row.phone },
      }));
      return json(200, { data });
    }

    if (path === "deals" && (method === "POST" || method === "PUT")) {
      const profile = await requireStudioProfile(user);
      if (!profile) return json(403, { error: "Für diesen Bereich ist ein Studio-Konto erforderlich." });
      const validationError = validateDeal(body);
      if (validationError) return json(400, { error: validationError });
      const studioRows = await sql`select * from studios where owner_id = ${user.id} limit 1`;
      const studio = studioRows[0];
      if (!studio) return json(403, { error: "Lege zuerst ein Studio-Profil an." });

      if (method === "PUT") {
        if (!/^[0-9a-f-]{36}$/i.test(String(body.id || ""))) {
          return json(400, { error: "Termin-ID ist ungültig." });
        }
        const rows = await sql`
          update deals set
            category = ${body.category},
            title = ${body.title},
            description = ${body.description || ""},
            appointment_time = ${body.appointment_time},
            duration_min = ${body.duration_min},
            old_price = ${body.old_price},
            new_price = ${body.new_price},
            is_last_minute = ${body.is_last_minute},
            updated_at = now()
          where id = ${body.id} and owner_id = ${user.id}
          returning *
        `;
        if (!rows[0]) return json(404, { error: "Termin nicht gefunden." });
        return json(200, { data: rows[0] });
      }

      const rows = await sql`
        insert into deals (studio_id, owner_id, category, title, description, appointment_time, duration_min, old_price, new_price, is_last_minute, status)
        values (${studio.id}, ${user.id}, ${body.category}, ${body.title}, ${body.description || ""}, ${body.appointment_time}, ${body.duration_min}, ${body.old_price}, ${body.new_price}, ${body.is_last_minute}, 'frei')
        returning *
      `;
      return json(200, { data: rows[0] });
    }

    if (path.startsWith("deals/") && method === "DELETE") {
      const dealId = path.slice("deals/".length);
      if (!/^[0-9a-f-]{36}$/i.test(dealId)) return json(400, { error: "Termin-ID ist ungültig." });
      const profile = await requireStudioProfile(user);
      if (!profile) return json(403, { error: "Für diesen Bereich ist ein Studio-Konto erforderlich." });
      const rows = await sql`delete from deals where id = ${dealId} and owner_id = ${user.id} and status = 'frei' returning id`;
      if (!rows[0]) return json(404, { error: "Termin nicht löschbar." });
      return json(200, { data: rows[0] });
    }

    if (path === "deals/seed" && method === "POST") {
      const profile = await requireStudioProfile(user);
      if (!profile) return json(403, { error: "Für diesen Bereich ist ein Studio-Konto erforderlich." });
      const studioRows = await sql`select * from studios where owner_id = ${user.id} limit 1`;
      const studio = studioRows[0];
      if (!studio) return json(403, { error: "Lege zuerst ein Studio-Profil an." });
      const rows = await sql`
        insert into deals (studio_id, owner_id, category, title, description, appointment_time, duration_min, old_price, new_price, is_last_minute)
        values
          (${studio.id}, ${user.id}, 'Nägel', 'Gel-Nägel Refill inkl. Shellac', 'Kurzfristig frei gewordener Nachmittagstermin.', now() + interval '4 hours', 60, 59, 39, true),
          (${studio.id}, ${user.id}, 'Wimpern', 'Lash Lifting + Färben', 'Inklusive pflegendem Keratin-Boost.', now() + interval '24 hours', 50, 65, 45, true),
          (${studio.id}, ${user.id}, 'Hautpflege', 'Hydra-Glow Express-Behandlung', 'Frischekick & Tiefenreinigung.', now() + interval '29 hours', 60, 89, 64, false)
        returning *
      `;
      return json(200, { data: rows });
    }

    if (path === "bookings" && method === "POST") {
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim();
      const phone = String(body.phone || "").trim();
      if (!name || name.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || phone.length > 40) {
        return json(400, { error: "Bitte prüfe Name, E-Mail und Telefonnummer." });
      }
      if (!/^[0-9a-f-]{36}$/i.test(String(body.deal_id || ""))) {
        return json(400, { error: "Die Termin-ID ist ungültig." });
      }
      await ensureProfile(user, { full_name: name, phone });
      const rows = await sql`
        with available_deal as (
          update deals set status = 'gebucht', updated_at = now()
          where id = ${body.deal_id} and status = 'frei' and appointment_time > now()
          returning *
        )
        insert into bookings (deal_id, studio_id, customer_id, customer_name, customer_email, customer_phone, price_eur, commission_rate, commission_eur, booking_type)
        select id, studio_id, ${user.id}, ${name}, ${email}, ${phone}, new_price,
          case when is_last_minute then 10.1 else 5 end,
          round(new_price * (case when is_last_minute then 10.1 else 5 end) / 100, 2),
          case when is_last_minute then 'Last-Minute' else 'Standard' end
        from available_deal
        returning *
      `;
      if (!rows[0]) return json(409, { error: "Dieser Termin wurde gerade gebucht." });
      return json(200, { data: rows[0] });
    }

    if (path.startsWith("bookings/") && method === "POST") {
      const bookingId = path.slice("bookings/".length);
      if (!/^[0-9a-f-]{36}$/i.test(bookingId)) return json(400, { error: "Die Buchungs-ID ist ungültig." });
      if (body.action === "cancel") {
        const rows = await sql`
          with canceled as (
            update bookings set status = 'storniert', updated_at = now()
            where id = ${bookingId} and customer_id = ${user.id} and status = 'gebucht'
            returning id, deal_id
          ),
          reopened as (
            update deals set status = 'frei', updated_at = now()
            where id in (select deal_id from canceled)
            returning id
          )
          select id, deal_id from canceled
        `;
        if (!rows[0]) return json(404, { error: "Buchung nicht stornierbar." });
        return json(200, { data: rows[0] });
      }
      if (body.action === "status" && body.status) {
        const allowed = ["erledigt", "nicht_erschienen"];
        if (!allowed.includes(body.status)) return json(400, { error: "Ungültiger Status." });
        const profile = await requireStudioProfile(user);
        if (!profile) return json(403, { error: "Für diesen Bereich ist ein Studio-Konto erforderlich." });
        const rows = await sql`
          update bookings b set status = ${body.status}, updated_at = now()
          from studios s
          where b.id = ${bookingId} and b.studio_id = s.id and s.owner_id = ${user.id}
          returning b.*
        `;
        if (!rows[0]) return json(404, { error: "Buchung nicht gefunden." });
        return json(200, { data: rows[0] });
      }
    }

    return json(404, { error: "API-Endpunkt nicht gefunden." });
  } catch (error) {
    console.error(error);
    return json(500, { error: "Interner Serverfehler." });
  }
}
