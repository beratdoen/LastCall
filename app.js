/* ==========================================================================
   LAST CALL – Hauptlogik (Supabase Datenbank, Auth & E-Mail-Bestätigung)
   ========================================================================== */

// HIER deine echten Supabase-Daten eintragen (Project Settings -> API):
const SUPABASE_URL = "https://ofpdadjdznnyfynjwkzx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_2urIsohnljLQdtPHikZqmQ_IkxNvSvu";

const isConfigured =
  SUPABASE_URL.startsWith("https://") &&
  !SUPABASE_URL.includes("DEINE_SUPABASE_URL") &&
  SUPABASE_ANON_KEY.length > 20;

const db = isConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const state = {
  user: null,
  profile: null,
  studio: null,
  deals: [],
  customerBookings: [],
  studioBookings: [],
  activeFilter: "Alle",
  searchQuery: "",
  sortBy: "soonest",
  selectedDeal: null,
};

// Beispiel-Daten nur für den Demo-Modus (vor Supabase-Verbindung)
const DEMO_DEALS = [
  {
    id: "demo-1",
    category: "Nägel",
    title: "Gel-Nägel Auffüllen inkl. Farbe",
    description: "Kurzfristig abgesagter Nachmittagstermin inkl. Nagelhautpflege.",
    appointment_time: new Date(Date.now() + 3 * 3600 * 1000).toISOString(),
    duration_min: 60,
    old_price: 59,
    new_price: 39,
    is_last_minute: true,
    status: "frei",
    studios: { studio_name: "Velvet Nails", city: "Wien 1010", address: "Graben 14" },
  },
  {
    id: "demo-2",
    category: "Wimpern",
    title: "Lash Lifting + Färben + Keratin",
    description: "Sofort buchbarer Last-Call-Slot mit natürlichem Schwung.",
    appointment_time: new Date(Date.now() + 5 * 3600 * 1000).toISOString(),
    duration_min: 45,
    old_price: 68,
    new_price: 46,
    is_last_minute: true,
    status: "frei",
    studios: { studio_name: "Glow & Lashes", city: "Wien 1070", address: "Neubaugasse 32" },
  },
  {
    id: "demo-3",
    category: "Hautpflege",
    title: "Hydra-Glow Tiefenreinigung",
    description: "Intensive Feuchtigkeitsbehandlung für strahlende Haut.",
    appointment_time: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
    duration_min: 75,
    old_price: 95,
    new_price: 74,
    is_last_minute: false,
    status: "frei",
    studios: { studio_name: "Bordeaux Skin Lounge", city: "Wr. Neustadt", address: "Hauptplatz 8" },
  },
];

/* --- Hilfsfunktionen --- */
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateTime(iso) {
  const date = new Date(iso);
  return date.toLocaleString("de-AT", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }) + " Uhr";
}

function formatEuro(num) {
  return Number(num || 0).toFixed(2).replace(".", ",") + " €";
}

function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

/* --- Initialisierung --- */
document.addEventListener("DOMContentLoaded", async () => {
  bindUIEvents();

  if (!isConfigured) {
    document.getElementById("setupBanner").classList.remove("hidden");
    state.deals = [...DEMO_DEALS];
    renderDeals();
    updateHeroStats();
    return;
  }

  // Session & Login-Status aus Supabase laden
  const { data } = await db.auth.getSession();
  await handleSessionChange(data.session);

  db.auth.onAuthStateChange(async (_event, session) => {
    await handleSessionChange(session);
  });

  await loadPublicDeals();
});

function bindUIEvents() {
  // Mobile Menü
  document.getElementById("menuToggle").addEventListener("click", () => {
    document.getElementById("navLinks").classList.toggle("open");
  });

  // Kategorie-Filter
  document.querySelectorAll(".filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.activeFilter = btn.dataset.filter;
      renderDeals();
    });
  });

  // Suche & Sortierung
  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    renderDeals();
  });

  document.getElementById("sortSelect").addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    renderDeals();
  });

  // Studio-Tabs
  document.querySelectorAll("[data-studio-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-studio-tab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const target = btn.dataset.studioTab;
      document.getElementById("studioTabDeals").classList.toggle("hidden", target !== "deals");
      document.getElementById("studioTabBookings").classList.toggle("hidden", target !== "bookings");
      document.getElementById("studioTabProfile").classList.toggle("hidden", target !== "profile");
    });
  });

  // Formulare
  document.getElementById("loginForm").addEventListener("submit", handleLogin);
  document.getElementById("registerForm").addEventListener("submit", handleRegister);
  document.getElementById("resetForm").addEventListener("submit", handlePasswordReset);
  document.getElementById("bookingForm").addEventListener("submit", handleBookingSubmit);
  document.getElementById("studioProfileForm").addEventListener("submit", handleSaveStudioProfile);
  document.getElementById("createDealForm").addEventListener("submit", handleCreateDeal);

  // Modals schließen bei Klick auf Hintergrund
  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) LC.closeModals();
    });
  });
}

/* --- Auth & Session --- */
async function handleSessionChange(session) {
  state.user = session?.user || null;
  state.profile = null;
  state.studio = null;

  if (state.user && db) {
    const { data: profile } = await db
      .from("profiles")
      .select("*")
      .eq("id", state.user.id)
      .maybeSingle();

    state.profile = profile || {
      id: state.user.id,
      full_name: state.user.user_metadata?.full_name || state.user.email,
      email: state.user.email,
      phone: state.user.user_metadata?.phone || "",
      role: state.user.user_metadata?.role || "customer",
    };

    if (state.profile.role === "studio") {
      await loadStudioData();
    }
    await loadCustomerBookings();
  }

  renderAuthUI();
}

function renderAuthUI() {
  const navArea = document.getElementById("authNavArea");
  const navCustomer = document.getElementById("navCustomerLink");
  const navStudio = document.getElementById("navStudioLink");
  const customerSec = document.getElementById("kunden-bereich");
  const studioSec = document.getElementById("studio-bereich");
  const partnerCta = document.getElementById("partnerCta");

  if (!state.user) {
    navArea.innerHTML = `
      <button type="button" class="btn btn-ghost" onclick="LC.openAuthModal('login')">Einloggen</button>
      <button type="button" class="btn btn-primary" onclick="LC.openAuthModal('register')">Registrieren</button>
    `;
    navCustomer.classList.add("hidden");
    navStudio.classList.add("hidden");
    customerSec.classList.add("hidden");
    studioSec.classList.add("hidden");
    partnerCta.classList.remove("hidden");
    return;
  }

  const isStudio = state.profile?.role === "studio";
  const displayName = escapeHtml(state.profile?.full_name || state.user.email);

  navArea.innerHTML = `
    <span class="user-chip">
      ${displayName}
      <span class="role-pill">${isStudio ? "Studio" : "Kunde"}</span>
    </span>
    <button type="button" class="btn btn-outline btn-sm" onclick="LC.logout()">Logout</button>
  `;

  navCustomer.classList.remove("hidden");
  customerSec.classList.remove("hidden");
  document.getElementById("customerWelcome").textContent =
    `Eingeloggt als ${state.profile?.full_name || state.user.email} (${state.user.email}).`;

  navStudio.classList.toggle("hidden", !isStudio);
  studioSec.classList.toggle("hidden", !isStudio);
  partnerCta.classList.toggle("hidden", isStudio);
}

async function handleRegister(e) {
  e.preventDefault();
  if (!isConfigured) {
    showToast("Bitte zuerst Supabase in app.js eintragen, um echte Accounts anzulegen.", "error");
    return;
  }

  const fullName = document.getElementById("regName").value.trim();
  const phone = document.getElementById("regPhone").value.trim();
  const email = document.getElementById("regEmail").value.trim();
  const password = document.getElementById("regPassword").value;
  const role = document.querySelector('input[name="regRole"]:checked').value;

  const { error } = await db.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: window.location.origin,
      data: { full_name: fullName, phone, role },
    },
  });

  if (error) {
    showToast("Registrierung fehlgeschlagen: " + error.message, "error");
    return;
  }

  e.target.reset();
  LC.closeModals();
  showToast("Account erstellt! Bitte klicke auf den Bestätigungslink in deiner E-Mail.", "success");
}

async function handleLogin(e) {
  e.preventDefault();
  if (!isConfigured) {
    showToast("Bitte zuerst Supabase in app.js eintragen.", "error");
    return;
  }

  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) {
    showToast("Login fehlgeschlagen: " + error.message, "error");
    return;
  }

  e.target.reset();
  LC.closeModals();
  showToast("Erfolgreich eingeloggt!", "success");
}

async function handlePasswordReset(e) {
  e.preventDefault();
  if (!isConfigured) {
    showToast("Bitte zuerst Supabase in app.js eintragen.", "error");
    return;
  }

  const email = document.getElementById("resetEmail").value.trim();
  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });

  if (error) {
    showToast("Fehler: " + error.message, "error");
    return;
  }

  e.target.reset();
  LC.closeModals();
  showToast("Falls die E-Mail existiert, wurde ein Reset-Link gesendet.", "success");
}

/* --- Öffentliche Termine laden & anzeigen --- */
async function loadPublicDeals() {
  if (!db) return;

  const { data, error } = await db
    .from("deals")
    .select("*, studios(studio_name, city, address, instagram)")
    .eq("status", "frei")
    .order("appointment_time", { ascending: true });

  if (error) {
    showToast("Termine konnten nicht geladen werden: " + error.message, "error");
    return;
  }

  state.deals = data || [];
  renderDeals();
  updateHeroStats();
}

function updateHeroStats() {
  document.getElementById("statDealsCount").textContent = state.deals.length;
  const uniqueStudios = new Set(state.deals.map((d) => d.studios?.studio_name).filter(Boolean));
  document.getElementById("statStudiosCount").textContent = uniqueStudios.size;
}

function renderDeals() {
  const grid = document.getElementById("dealsGrid");
  const empty = document.getElementById("dealsEmpty");

  let list = state.deals.filter((d) => {
    if (state.activeFilter === "Last-Minute" && !d.is_last_minute) return false;
    if (state.activeFilter !== "Alle" && state.activeFilter !== "Last-Minute" && d.category !== state.activeFilter) {
      return false;
    }
    if (state.searchQuery) {
      const hay = `${d.title} ${d.category} ${d.description || ""} ${d.studios?.studio_name || ""} ${d.studios?.city || ""}`.toLowerCase();
      if (!hay.includes(state.searchQuery)) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    if (state.sortBy === "price-asc") return Number(a.new_price) - Number(b.new_price);
    if (state.sortBy === "discount") {
      const discA = 1 - a.new_price / a.old_price;
      const discB = 1 - b.new_price / b.old_price;
      return discB - discA;
    }
    return new Date(a.appointment_time) - new Date(b.appointment_time);
  });

  if (list.length === 0) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");
  grid.innerHTML = list.map((deal) => {
    const discount = Math.max(0, Math.round((1 - deal.new_price / deal.old_price) * 100));
    const studioName = escapeHtml(deal.studios?.studio_name || "Partner-Studio");
    const studioCity = escapeHtml(deal.studios?.city || "");
    const studioAddress = escapeHtml(deal.studios?.address || "");

    return `
      <article class="deal-card">
        <div>
          <div class="deal-top">
            <span class="badge-cat">${escapeHtml(deal.category)}</span>
            ${deal.is_last_minute || discount > 0 ? `<span class="badge-discount">-${discount}% LAST CALL</span>` : ""}
          </div>
          <h3>${escapeHtml(deal.title)}</h3>
          <div class="deal-studio">${studioName} · ${studioCity}${studioAddress ? `, ${studioAddress}` : ""}</div>
          ${deal.description ? `<p class="deal-desc">${escapeHtml(deal.description)}</p>` : ""}
        </div>

        <div class="deal-slot">
          <span>${formatDateTime(deal.appointment_time)}</span>
          <small>${Number(deal.duration_min || 60)} Min.</small>
        </div>

        <div class="deal-footer">
          <div>
            ${Number(deal.old_price) > Number(deal.new_price) ? `<span class="price-old">${formatEuro(deal.old_price)}</span>` : ""}
            <span class="price-new">${formatEuro(deal.new_price)}</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" onclick="LC.openBookingModal('${deal.id}')">Buchen</button>
        </div>
      </article>
    `;
  }).join("");
}

/* --- Buchung durchführen --- */
async function handleBookingSubmit(e) {
  e.preventDefault();
  if (!state.selectedDeal) return;

  if (!isConfigured) {
    state.deals = state.deals.filter((d) => d.id !== state.selectedDeal.id);
    LC.closeModals();
    renderDeals();
    updateHeroStats();
    showToast("Demo-Buchung erfolgreich! Mit Supabase wird sie echt gespeichert.", "success");
    return;
  }

  const name = document.getElementById("bookName").value.trim();
  const email = document.getElementById("bookEmail").value.trim();
  const phone = document.getElementById("bookPhone").value.trim();

  const { error } = await db.rpc("book_deal", {
    p_deal_id: state.selectedDeal.id,
    p_customer_name: name,
    p_customer_email: email,
    p_customer_phone: phone,
  });

  if (error) {
    showToast("Buchung nicht möglich: " + error.message, "error");
    return;
  }

  LC.closeModals();
  showToast("Termin verbindlich gebucht! Du findest ihn unter „Meine Buchungen“.", "success");
  await LC.refreshAll();
}

/* --- Kunden-Buchungen --- */
async function loadCustomerBookings() {
  if (!db || !state.user) return;

  const { data } = await db
    .from("bookings")
    .select("*, deals(title, appointment_time, category), studios(studio_name, city, address)")
    .eq("customer_id", state.user.id)
    .order("created_at", { ascending: false });

  state.customerBookings = data || [];
  renderCustomerBookings();
}

function renderCustomerBookings() {
  const list = document.getElementById("customerBookingsList");
  if (state.customerBookings.length === 0) {
    list.innerHTML = `<div class="empty-state"><p>Du hast noch keine Beauty-Termine gebucht.</p></div>`;
    return;
  }

  list.innerHTML = state.customerBookings.map((b) => `
    <div class="list-row">
      <div class="list-row-info">
        <strong>${escapeHtml(b.deals?.title || "Beauty-Termin")} (${formatEuro(b.price_eur)})</strong>
        <span>${escapeHtml(b.studios?.studio_name || "")} · ${escapeHtml(b.studios?.address || "")}, ${escapeHtml(b.studios?.city || "")}</span>
        <span>Termin: ${b.deals?.appointment_time ? formatDateTime(b.deals.appointment_time) : "-"} · Bezahlung vor Ort</span>
      </div>
      <div class="list-row-actions">
        <span class="status-badge status-${escapeHtml(b.status)}">${escapeHtml(b.status)}</span>
        ${b.status === "gebucht" ? `<button type="button" class="btn btn-danger btn-sm" onclick="LC.cancelBooking('${b.id}')">Stornieren</button>` : ""}
      </div>
    </div>
  `).join("");
}

/* --- Studio-Portal --- */
async function loadStudioData() {
  if (!db || !state.user) return;

  const { data: studio } = await db
    .from("studios")
    .select("*")
    .eq("owner_id", state.user.id)
    .maybeSingle();

  state.studio = studio || null;
  const alertEl = document.getElementById("studioMissingProfileAlert");
  const dealForm = document.getElementById("createDealForm");

  if (!state.studio) {
    alertEl.classList.remove("hidden");
    dealForm.querySelector('button[type="submit"]').disabled = true;
    document.getElementById("studioDealsList").innerHTML = "";
    document.getElementById("studioBookingsList").innerHTML = "";
    return;
  }

  alertEl.classList.add("hidden");
  dealForm.querySelector('button[type="submit"]').disabled = false;

  // Profilformular befüllen
  document.getElementById("profStudioName").value = state.studio.studio_name || "";
  document.getElementById("profCategory").value = state.studio.category || "Nägel";
  document.getElementById("profCity").value = state.studio.city || "";
  document.getElementById("profAddress").value = state.studio.address || "";
  document.getElementById("profPhone").value = state.studio.phone || "";
  document.getElementById("profInstagram").value = state.studio.instagram || "";
  document.getElementById("profDesc").value = state.studio.description || "";

  // Eigene Termine laden
  const { data: studioDeals } = await db
    .from("deals")
    .select("*")
    .eq("studio_id", state.studio.id)
    .order("appointment_time", { ascending: true });

  // Eingehende Buchungen laden
  const { data: studioBookings } = await db
    .from("bookings")
    .select("*, deals(title, appointment_time)")
    .eq("studio_id", state.studio.id)
    .order("created_at", { ascending: false });

  state.studioBookings = studioBookings || [];
  renderStudioDashboard(studioDeals || [], state.studioBookings);
}

function renderStudioDashboard(deals, bookings) {
  const openDeals = deals.filter((d) => d.status === "frei").length;
  const activeBookings = bookings.filter((b) => b.status === "gebucht").length;
  const doneBookings = bookings.filter((b) => b.status === "erledigt");
  const totalRevenue = doneBookings.reduce((sum, b) => sum + Number(b.price_eur), 0);
  const totalCommission = doneBookings.reduce((sum, b) => sum + Number(b.commission_eur), 0);

  document.getElementById("kpiOpenDeals").textContent = openDeals;
  document.getElementById("kpiActiveBookings").textContent = activeBookings;
  document.getElementById("kpiRevenue").textContent = formatEuro(totalRevenue);
  document.getElementById("kpiCommission").textContent = formatEuro(totalCommission);

  const dealsList = document.getElementById("studioDealsList");
  dealsList.innerHTML = deals.length === 0
    ? `<div class="empty-state"><p>Noch keine Termine angelegt.</p></div>`
    : deals.map((d) => `
      <div class="list-row">
        <div class="list-row-info">
          <strong>${escapeHtml(d.title)} (${formatEuro(d.new_price)})</strong>
          <span>${escapeHtml(d.category)} · ${formatDateTime(d.appointment_time)} · ${d.is_last_minute ? "Last-Minute (10,1 %)" : "Standard / Neukunde"}</span>
        </div>
        <div class="list-row-actions">
          <span class="status-badge status-${escapeHtml(d.status)}">${escapeHtml(d.status)}</span>
          ${d.status === "frei" ? `<button type="button" class="btn btn-danger btn-sm" onclick="LC.deleteDeal('${d.id}')">Löschen</button>` : ""}
        </div>
      </div>
    `).join("");

  const bookingsList = document.getElementById("studioBookingsList");
  bookingsList.innerHTML = bookings.length === 0
    ? `<div class="empty-state"><p>Noch keine Kundenbuchungen eingegangen.</p></div>`
    : bookings.map((b) => `
      <div class="list-row">
        <div class="list-row-info">
          <strong>${escapeHtml(b.deals?.title || "Termin")} – ${escapeHtml(b.customer_name)}</strong>
          <span>Kontakt: ${escapeHtml(b.customer_phone)} · ${escapeHtml(b.customer_email)}</span>
          <span>Preis: ${formatEuro(b.price_eur)} · Provision (${b.commission_rate}% ${escapeHtml(b.booking_type)}): <strong>${formatEuro(b.commission_eur)}</strong></span>
        </div>
        <div class="list-row-actions">
          <span class="status-badge status-${escapeHtml(b.status)}">${escapeHtml(b.status)}</span>
          ${b.status === "gebucht" ? `
            <button type="button" class="btn btn-success btn-sm" onclick="LC.setBookingStatus('${b.id}', 'erledigt')">Erledigt ✓</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="LC.setBookingStatus('${b.id}', 'nicht_erschienen')">No-Show</button>
          ` : ""}
        </div>
      </div>
    `).join("");
}

async function handleSaveStudioProfile(e) {
  e.preventDefault();
  if (!db || !state.user) return;

  const payload = {
    owner_id: state.user.id,
    studio_name: document.getElementById("profStudioName").value.trim(),
    category: document.getElementById("profCategory").value,
    city: document.getElementById("profCity").value.trim(),
    address: document.getElementById("profAddress").value.trim(),
    phone: document.getElementById("profPhone").value.trim(),
    instagram: document.getElementById("profInstagram").value.trim(),
    description: document.getElementById("profDesc").value.trim(),
  };

  const { error } = await db
    .from("studios")
    .upsert(payload, { onConflict: "owner_id" });

  if (error) {
    showToast("Speichern fehlgeschlagen: " + error.message, "error");
    return;
  }

  showToast("Studio-Profil gespeichert!", "success");
  await LC.refreshAll();
}

async function handleCreateDeal(e) {
  e.preventDefault();
  if (!db || !state.studio) return;

  const payload = {
    studio_id: state.studio.id,
    owner_id: state.user.id,
    category: document.getElementById("dealCategory").value,
    title: document.getElementById("dealTitle").value.trim(),
    description: document.getElementById("dealDesc").value.trim(),
    appointment_time: new Date(document.getElementById("dealTime").value).toISOString(),
    duration_min: Number(document.getElementById("dealDuration").value),
    old_price: Number(document.getElementById("dealOldPrice").value),
    new_price: Number(document.getElementById("dealNewPrice").value),
    is_last_minute: document.getElementById("dealLastMinute").checked,
    status: "frei",
  };

  const { error } = await db.from("deals").insert(payload);
  if (error) {
    showToast("Termin konnte nicht angelegt werden: " + error.message, "error");
    return;
  }

  e.target.reset();
  showToast("Termin ist jetzt live sichtbar!", "success");
  await LC.refreshAll();
}

/* --- Öffentliche Methoden für Buttons (window.LC) --- */
window.LC = {
  hideBanner() {
    document.getElementById("setupBanner").classList.add("hidden");
  },

  openAuthModal(tab = "login", preselectRole = null) {
    LC.switchAuthTab(tab);
    if (preselectRole) {
      const radio = document.querySelector(`input[name="regRole"][value="${preselectRole}"]`);
      if (radio) radio.checked = true;
    }
    document.getElementById("authModal").classList.add("open");
  },

  switchAuthTab(tab) {
    document.getElementById("loginForm").classList.toggle("hidden", tab !== "login");
    document.getElementById("registerForm").classList.toggle("hidden", tab !== "register");
    document.getElementById("resetForm").classList.toggle("hidden", tab !== "reset");
    document.getElementById("tabBtnLogin").classList.toggle("active", tab === "login");
    document.getElementById("tabBtnRegister").classList.toggle("active", tab === "register");
  },

  openBookingModal(dealId) {
    const deal = state.deals.find((d) => d.id === dealId);
    if (!deal) return;

    if (isConfigured && !state.user) {
      showToast("Bitte logge dich zuerst ein oder erstelle einen kostenlosen Account.", "info");
      LC.openAuthModal("register", "customer");
      return;
    }

    state.selectedDeal = deal;
    document.getElementById("bookingSummary").innerHTML = `
      <strong>${escapeHtml(deal.title)}</strong><br />
      ${escapeHtml(deal.studios?.studio_name || "")} (${escapeHtml(deal.studios?.city || "")})<br />
      ${formatDateTime(deal.appointment_time)} · <strong>${formatEuro(deal.new_price)}</strong> (Bezahlung vor Ort)
    `;

    if (state.profile) {
      document.getElementById("bookName").value = state.profile.full_name || "";
      document.getElementById("bookEmail").value = state.profile.email || "";
      document.getElementById("bookPhone").value = state.profile.phone || "";
    }

    document.getElementById("bookingModal").classList.add("open");
  },

  closeModals() {
    document.querySelectorAll(".modal-backdrop").forEach((m) => m.classList.remove("open"));
  },

  async logout() {
    if (!db) return;
    await db.auth.signOut();
    showToast("Du wurdest ausgeloggt.", "info");
  },

  async cancelBooking(bookingId) {
    if (!db || !confirm("Diesen Termin wirklich stornieren?")) return;
    const { error } = await db.rpc("cancel_booking", { p_booking_id: bookingId });
    if (error) {
      showToast("Stornierung fehlgeschlagen: " + error.message, "error");
      return;
    }
    showToast("Buchung storniert – der Termin ist wieder frei.", "success");
    await LC.refreshAll();
  },

  async deleteDeal(dealId) {
    if (!db || !confirm("Diesen freien Termin wirklich löschen?")) return;
    const { error } = await db.from("deals").delete().eq("id", dealId);
    if (error) {
      showToast("Löschen fehlgeschlagen: " + error.message, "error");
      return;
    }
    showToast("Termin gelöscht.", "success");
    await LC.refreshAll();
  },

  async setBookingStatus(bookingId, status) {
    if (!db) return;
    const { error } = await db.from("bookings").update({ status }).eq("id", bookingId);
    if (error) {
      showToast("Status konnte nicht geändert werden: " + error.message, "error");
      return;
    }
    showToast(`Status auf „${status}“ aktualisiert.`, "success");
    await LC.refreshAll();
  },

  async refreshAll() {
    if (!db) return;
    await loadPublicDeals();
    if (state.user) {
      await loadCustomerBookings();
      if (state.profile?.role === "studio") {
        await loadStudioData();
      }
    }
  },

  openLegal(type) {
    const title = document.getElementById("legalTitle");
    const content = document.getElementById("legalContent");

    if (type === "impressum") {
      title.textContent = "Impressum (Vorlage – vor Go-Live ausfüllen)";
      content.innerHTML = `
        <p><strong>LAST CALL</strong> – Online-Vermittlungsplattform für Beauty-Termine</p>
        <p>Firmenwortlaut / Inhaber, Anschrift, E-Mail, Telefonnummer, UID-Nummer (falls vorhanden), Gewerbebehörde &amp; WKO-Mitgliedschaft gemäß ECG/UGB hier vor dem öffentlichen Start eintragen.</p>
      `;
    } else if (type === "datenschutz") {
      title.textContent = "Datenschutzerklärung (DSGVO)";
      content.innerHTML = `
        <p>Wir verarbeiten personenbezogene Daten (Name, E-Mail-Adresse, Telefonnummer sowie Buchungsdaten) ausschließlich zur Kontoverwaltung und Vermittlung der gewählten Beauty-Termine an das jeweilige Partner-Studio (Art. 6 Abs. 1 lit. b DSGVO).</p>
        <p>Hosting erfolgt über Netlify, die Datenbank über Supabase (Region EU-Frankfurt). Du hast jederzeit das Recht auf Auskunft, Berichtigung und Löschung deiner Daten.</p>
      `;
    } else {
      title.textContent = "AGB &amp; Stornierungsbedingungen";
      content.innerHTML = `
        <p><strong>Vermittlerrolle:</strong> LAST CALL vermittelt freie Beauty-Termine. Der Behandlungsvertrag kommt direkt zwischen dem Kunden und dem jeweiligen Beauty-Studio zustande. Die Bezahlung erfolgt vor Ort im Studio.</p>
        <p><strong>Widerruf &amp; Storno:</strong> Bitte prüfe die genauen gesetzlichen Rücktritts- und Stornobedingungen für online gebuchte Beauty-Dienstleistungen gemeinsam mit der WKO vor dem regulären Betriebsstart.</p>
      `;
    }

    document.getElementById("legalModal").classList.add("open");
  },
};
