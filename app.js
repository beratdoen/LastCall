/* ==========================================================================
   LAST CALL v4.0 – Feminine Bordeaux Beauty-Buchungsplattform
   Eigenständige PostgreSQL-Plattform (Netlify & 24/7-Server-ready)
   ========================================================================== */

const TOKEN_STORAGE_KEY = "lastcall_token_v4";
const FAVORITES_KEY = "lastcall_favorites_v4";
const CHECKLIST_KEY = "lastcall_at_checklist_v4";

const LAUNCH_CHECKLIST_ITEMS = [
  {
    id: "wko",
    title: "1. Gewerbe & Unternehmensform bei der WKO klären",
    detail: "Vermittlungstätigkeit prüfen (Start als Einzelunternehmen oder GmbH) und Gewerbe kostenlos anmelden.",
  },
  {
    id: "brand",
    title: "2. Namen LAST CALL rechtlich absichern",
    detail: "Markenprüfung beim Österreichischen Patentamt & EUIPO, Wunsch-Domain und Instagram-Handle prüfen.",
  },
  {
    id: "contract",
    title: "3. Partnervertrag für Beauty-Studios finalisieren",
    detail: "Provision (5 % / 10 % / 10,1 %), Abrechnung, Storno/No-Show und Behandlungsverantwortung rechtlich prüfen.",
  },
  {
    id: "legal",
    title: "4. Impressum, DSGVO & AGB inkl. Rücktrittsrecht prüfen",
    detail: "WKO-Informationspflichten, klare Vertragspartner-Hinweise und Stornoregeln für Beauty-Termine ergänzen.",
  },
  {
    id: "tax",
    title: "5. Finanzamt & SVS anmelden",
    detail: "Meldung beim Finanzamt, Sozialversicherung (SVS) sowie Kleinunternehmerregelung / USt klären.",
  },
  {
    id: "instagram",
    title: "6. Instagram-Seite für LAST CALL aufbauen",
    detail: "Bordeaux-Branding, Vorher/Nachher-Stil, Erklär-Reels für Kundinnen & Partner-Studios.",
  },
  {
    id: "studios",
    title: "7. Erste Partner-Studios gewinnen & live testen",
    detail: "Studios ansprechen, gemeinsam Studio-Profil & Leistungen anlegen und Testbuchungen durchführen.",
  },
];

function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || localStorage.getItem("lastcall_token_v3") || "";
  } catch {
    return "";
  }
}

function setStoredToken(token) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      localStorage.removeItem("lastcall_token_v3");
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem("lastcall_token_v3");
    }
  } catch {
    // ignore
  }
}

function loadJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

async function apiFetch(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getStoredToken();
  if (options.auth !== false && token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`/api/${path}`, {
    ...options,
    headers,
    credentials: "same-origin",
  });

  const rawText = await response.text();
  let result = null;
  try {
    result = rawText ? JSON.parse(rawText) : {};
  } catch {
    console.error(`[LAST CALL API] Nicht-JSON-Antwort (HTTP ${response.status}) für /api/${path}:`, rawText.slice(0, 300));
    let hint = `Ungültige Antwort vom Server (HTTP ${response.status}).`;
    if (response.status === 404) {
      hint = "API-Endpunkt nicht gefunden (HTTP 404). Bitte prüfe, ob die Netlify Function aktiv ist.";
    } else if (response.status === 500 || response.status === 502) {
      hint = `Serverfehler in der API-Funktion (HTTP ${response.status}). Bitte Netlify Function Logs prüfen.`;
    } else if (response.status === 504) {
      hint = "Zeitüberschreitung bei der Datenbankverbindung (HTTP 504). Bitte DATABASE_URL prüfen und erneut versuchen.";
    }
    result = { error: hint };
  }

  if (!response.ok) {
    const err = new Error(result.error || `Die Aktion konnte nicht ausgeführt werden (HTTP ${response.status}).`);
    err.status = response.status;
    throw err;
  }
  return result;
}

function futureIso(hoursFromNow) {
  const d = new Date(Date.now() + hoursFromNow * 3600 * 1000);
  d.setMinutes(Math.round(d.getMinutes() / 15) * 15, 0, 0);
  return d.toISOString();
}

function buildShowcaseDeals() {
  return [
    {
      id: "demo-1",
      isDemo: true,
      category: "Nägel",
      title: "Gel-Nägel Auffüllen inkl. Shellac & Pflege",
      description: "Kurzfristig abgesagter Nachmittagstermin – freie Farbwahl aus über 90 Bordeaux-, Berry- & Nude-Tönen.",
      appointment_time: futureIso(2.5),
      duration_min: 60,
      old_price: 59,
      new_price: 39,
      is_last_minute: true,
      status: "frei",
      studios: {
        id: "demo-studio-1",
        studio_name: "Velvet Nails Lounge",
        city: "Wien 1010",
        address: "Graben 14",
        phone: "+43 660 112 34 56",
        instagram: "@velvetnails.wien",
        opening_hours: "Mo–Sa 09:00–19:00",
        cancellation_hours: 2,
        is_verified: true,
        rating_avg: 4.9,
        rating_count: 28,
        description: "Modernes Nagelstudio im Herzen Wiens mit Fokus auf präzise Maniküre und langanhaltendes Gel.",
      },
    },
    {
      id: "demo-2",
      isDemo: true,
      category: "Wimpern",
      title: "Lash Lifting + Färben + Keratin-Boost",
      description: "Natürlicher Schwung für bis zu 8 Wochen – sanfte Behandlung in entspannter Atmosphäre.",
      appointment_time: futureIso(4),
      duration_min: 50,
      old_price: 68,
      new_price: 45,
      is_last_minute: true,
      status: "frei",
      studios: {
        id: "demo-studio-2",
        studio_name: "Glow & Lashes Atelier",
        city: "Wien 1070",
        address: "Neubaugasse 32",
        phone: "+43 664 556 78 90",
        instagram: "@glowlashes.1070",
        opening_hours: "Di–Sa 10:00–20:00",
        cancellation_hours: 3,
        is_verified: true,
        rating_avg: 4.8,
        rating_count: 19,
        description: "Spezialisiert auf Lash Lifting, Brow Lamination und feine 1:1 Wimpernverlängerung.",
      },
    },
    {
      id: "demo-3",
      isDemo: true,
      category: "Hautpflege",
      title: "Hydra-Glow Tiefenreinigung & Hyaluron-Maske",
      description: "Intensive Ausreinigung, sanftes Enzympeeling und sofortiger Frische-Glow.",
      appointment_time: futureIso(22),
      duration_min: 75,
      old_price: 98,
      new_price: 69,
      is_last_minute: true,
      status: "frei",
      studios: {
        id: "demo-studio-3",
        studio_name: "Bordeaux Skin Boutique",
        city: "Wr. Neustadt",
        address: "Hauptplatz 8",
        phone: "+43 676 334 12 09",
        instagram: "@bordeauxskin.at",
        opening_hours: "Mo–Fr 09:00–18:30",
        cancellation_hours: 4,
        is_verified: true,
        rating_avg: 5.0,
        rating_count: 14,
        description: "Apparative Kosmetik und individuelle Hautpflege-Konzepte in liebevoller Boutique-Atmosphäre.",
      },
    },
    {
      id: "demo-4",
      isDemo: true,
      category: "Beauty",
      title: "Brow Lifting + Formen & Färben",
      description: "Perfekt geformte Augenbrauen in 40 Minuten inkl. pflegendem Serum.",
      appointment_time: futureIso(6),
      duration_min: 40,
      old_price: 48,
      new_price: 32,
      is_last_minute: true,
      status: "frei",
      studios: {
        id: "demo-studio-4",
        studio_name: "Studio Rosé Beauty",
        city: "Wien 1060",
        address: "Mariahilfer Straße 61",
        phone: "+43 660 889 45 12",
        instagram: "@studiorose.wien",
        opening_hours: "Mo–Sa 09:30–19:30",
        cancellation_hours: 2,
        is_verified: false,
        rating_avg: 4.7,
        rating_count: 9,
        description: "Dein Beauty-Spot für Augenbrauen, Styling und spontane Auszeiten auf der Mahü.",
      },
    },
    {
      id: "demo-5",
      isDemo: true,
      category: "Nägel",
      title: "Spa-Pediküre mit Shellac & Fußmassage",
      description: "Regulärer freier Termin: Pflegebad, sanfte Pediküre, Shellac nach Wahl und Massage.",
      appointment_time: futureIso(27),
      duration_min: 60,
      old_price: 64,
      new_price: 64,
      is_last_minute: false,
      status: "frei",
      studios: {
        id: "demo-studio-5",
        studio_name: "Chérie Nails & Spa",
        city: "Mödling",
        address: "Hauptstraße 24",
        phone: "+43 650 741 22 18",
        instagram: "@cherienails.moedling",
        opening_hours: "Mo–Fr 09:00–18:00",
        cancellation_hours: 2,
        is_verified: true,
        rating_avg: 4.9,
        rating_count: 11,
        description: "Hygienisches Wohlfühlstudio für Maniküre, Pediküre und kleine Auszeiten.",
      },
    },
    {
      id: "demo-6",
      isDemo: true,
      category: "Wimpern",
      title: "Wimpernverlängerung Soft-Volumen (Neuset)",
      description: "Federleichter Volumen-Look, individuell an deine Augenform angepasst.",
      appointment_time: futureIso(50),
      duration_min: 105,
      old_price: 129,
      new_price: 94,
      is_last_minute: true,
      status: "frei",
      studios: {
        id: "demo-studio-6",
        studio_name: "Maison Belleza",
        city: "Wien 1030",
        address: "Landstraßer Hauptstraße 48",
        phone: "+43 664 210 98 33",
        instagram: "@maisonbelleza.vienna",
        opening_hours: "Mo–Sa 08:30–19:00",
        cancellation_hours: 4,
        is_verified: true,
        rating_avg: 4.8,
        rating_count: 23,
        description: "Zertifizierte Lash-Artists mit Fokus auf schonende Applikation und maximale Haltbarkeit.",
      },
    },
  ];
}

const state = {
  user: null,
  studio: null,
  isLoadingDeals: true,
  liveDeals: [],
  liveStudios: [],
  showcaseDeals: buildShowcaseDeals(),
  showShowcaseOverlay: false,
  customerBookings: [],
  customerBookingsError: "",
  studioServices: [],
  studioDeals: [],
  studioBookings: [],
  studioAnalytics: null,
  studioDataError: "",
  adminData: null,
  favorites: loadJsonStorage(FAVORITES_KEY, []),
  checklist: loadJsonStorage(CHECKLIST_KEY, {}),
  onlyFavorites: false,
  activeFilter: "Alle",
  searchQuery: "",
  timeFilter: "all",
  maxPrice: 150,
  sortBy: "soonest",
  selectedDeal: null,
};

/* --- Hilfsfunktionen --- */
function escapeHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateTime(iso) {
  const d = new Date(iso);
  return (
    d.toLocaleString("de-AT", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }) + " Uhr"
  );
}

function formatCountdown(iso) {
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return "Bald / vorbei";
  const mins = Math.floor(diffMs / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  if (days >= 2) return `In ${days} Tagen`;
  if (hours >= 24) return "Morgen";
  if (hours >= 1) return `In ${hours} Std. ${mins % 60} Min.`;
  return `In ${mins} Min.`;
}

function formatEuro(num) {
  return Number(num || 0).toFixed(2).replace(".", ",") + " €";
}

function formatRating(avg, count) {
  if (!count || Number(count) <= 0) return "";
  return `★ ${Number(avg).toFixed(1).replace(".", ",")} (${count})`;
}

function toDatetimeLocalValue(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function categoryCssClass(cat) {
  if (cat === "Nägel") return "cat-naegel";
  if (cat === "Wimpern") return "cat-wimpern";
  if (cat === "Hautpflege") return "cat-hautpflege";
  return "cat-beauty";
}

function displayBookingCode(b) {
  return b.booking_code || "LC-" + String(b.id || "0000").replace(/-/g, "").slice(0, 6).toUpperCase();
}

function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4600);
}

function getActiveDealSource() {
  if (state.liveDeals.length > 0 && !state.showShowcaseOverlay) return state.liveDeals;
  if (state.liveDeals.length > 0 && state.showShowcaseOverlay) return [...state.liveDeals, ...state.showcaseDeals];
  return state.showcaseDeals;
}

/* --- Initialisierung --- */
document.addEventListener("DOMContentLoaded", async () => {
  bindEvents();
  updateFavoritesBadge();
  updateCommissionCalculator();
  renderLaunchChecklist();

  const dealTimeInput = document.getElementById("dealTime");
  if (dealTimeInput) dealTimeInput.value = toDatetimeLocalValue(futureIso(3));

  renderDealSkeletons();
  await handleUrlTokens();

  await Promise.all([
    loadSystemHealth(),
    restoreSession(),
    loadPublicDeals(),
    loadPublicStudios(),
  ]);

  setInterval(() => renderDeals(), 60000);
});

async function handleUrlTokens() {
  const params = new URLSearchParams(window.location.search);
  const verifyToken = params.get("verify_token");
  const resetToken = params.get("reset_token");

  if (verifyToken) {
    try {
      const res = await apiFetch("auth/verify-email", {
        auth: false,
        method: "POST",
        body: JSON.stringify({ token: verifyToken }),
      });
      if (res.data?.token) setStoredToken(res.data.token);
      showToast("E-Mail-Adresse erfolgreich bestätigt!", "success");
    } catch (err) {
      showToast(err.message, "error");
    }
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  if (resetToken) {
    document.getElementById("resetTokenInput").value = resetToken;
    LC.openAuthModal("new-password");
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

async function loadSystemHealth() {
  const pill = document.getElementById("systemStatusPill");
  if (!pill) return;
  try {
    const res = await fetch("/api/health", { cache: "no-store" });
    const data = await res.json();
    if (data.ok) {
      const driver = data.database?.driver === "neon" ? "Neon PostgreSQL" : "PostgreSQL";
      const runtime = data.runtime === "netlify-functions" ? "Netlify" : "24/7 Server";
      pill.innerHTML = `<span class="status-dot dot-live"></span> Live verbunden · ${driver} (${runtime}, ${data.database?.latencyMs ?? 0} ms)`;
    } else {
      const reason = data.database?.error ? ` (${escapeHtml(String(data.database.error).slice(0, 80))})` : "";
      pill.innerHTML = `<span class="status-dot dot-demo"></span> Vorschau-Modus · Datenbank nicht verbunden${reason}`;
    }
  } catch {
    pill.innerHTML = `<span class="status-dot dot-demo"></span> Vorschau-Modus · API offline`;
  }
}

function bindEvents() {
  document.getElementById("menuToggle").addEventListener("click", () => {
    document.getElementById("navLinks").classList.toggle("open");
  });

  document.querySelectorAll(".nav-links a").forEach((a) => {
    a.addEventListener("click", () => document.getElementById("navLinks").classList.remove("open"));
  });

  document.querySelectorAll(".filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-pill").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.activeFilter = btn.dataset.filter;
      renderDeals();
    });
  });

  document.getElementById("searchInput").addEventListener("input", (e) => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    renderDeals();
  });

  document.getElementById("aiSearchBtn")?.addEventListener("click", async () => {
    const q = document.getElementById("searchInput").value.trim();
    if (!q) {
      showToast("Gib zuerst ein, wonach du suchst (z. B. „Nägel heute günstig“).", "info");
      return;
    }
    const btn = document.getElementById("aiSearchBtn");
    btn.disabled = true;
    btn.textContent = "KI denkt...";
    try {
      const res = await apiFetch("gemini/search", {
        auth: false,
        method: "POST",
        body: JSON.stringify({ query: q }),
      });
      if (res.category) {
        state.activeFilter = res.category;
        document.querySelectorAll(".filter-pill").forEach((p) => p.classList.toggle("active", p.dataset.filter === res.category));
      }
      if (res.time) {
        state.timeFilter = res.time;
        document.getElementById("timeFilterSelect").value = res.time;
      }
      state.searchQuery = String(res.keyword || q).toLowerCase();
      document.getElementById("searchInput").value = res.keyword || q;
      renderDeals();
      showToast("KI-Suche angewendet!", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
      btn.textContent = "✨ KI-Suche";
    }
  });

  document.getElementById("timeFilterSelect").addEventListener("change", (e) => {
    state.timeFilter = e.target.value;
    renderDeals();
  });

  document.getElementById("sortSelect").addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    renderDeals();
  });

  document.getElementById("priceRange").addEventListener("input", (e) => {
    state.maxPrice = Number(e.target.value);
    document.getElementById("priceRangeLabel").textContent = `${state.maxPrice} €`;
    renderDeals();
  });

  document.querySelectorAll("[data-studio-tab]").forEach((btn) => {
    btn.addEventListener("click", () => LC.switchStudioTab(btn.dataset.studioTab));
  });

  document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
    btn.addEventListener("click", () => LC.switchAdminTab(btn.dataset.adminTab));
  });

  [
    "profStudioName",
    "profBranch",
    "profCategory",
    "profPostalCode",
    "profCity",
    "profAddress",
    "profInstagram",
    "profOpeningHours",
    "profCancelHours",
    "profDesc",
  ].forEach((id) => {
    document.getElementById(id)?.addEventListener("input", renderStudioProfilePreview);
  });

  document.getElementById("calcPrice").addEventListener("input", updateCommissionCalculator);
  document.getElementById("calcType").addEventListener("change", updateCommissionCalculator);

  document.querySelectorAll("#starPicker .star-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = Number(btn.dataset.star);
      document.getElementById("reviewRatingInput").value = String(val);
      document.querySelectorAll("#starPicker .star-btn").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.star) <= val);
      });
    });
  });

  // Auto-Vorschlag für Last-Call-Preis (-25 %) beim Anlegen einer Leistung
  document.getElementById("srvRegularPrice")?.addEventListener("input", (e) => {
    const reg = Number(e.target.value);
    const lmInput = document.getElementById("srvLastMinutePrice");
    if (reg >= 5 && (!lmInput.value || Number(lmInput.value) > reg)) {
      lmInput.value = String(Math.max(1, Math.round(reg * 0.75)));
    }
  });

  document.getElementById("loginForm").addEventListener("submit", handleLogin);
  document.getElementById("registerForm").addEventListener("submit", handleRegister);
  document.getElementById("resetForm").addEventListener("submit", handleForgotPassword);
  document.getElementById("newPasswordForm").addEventListener("submit", handleResetPassword);
  document.getElementById("changePasswordForm").addEventListener("submit", handleChangePassword);
  document.getElementById("bookingForm").addEventListener("submit", handleBookingSubmit);
  document.getElementById("reviewForm").addEventListener("submit", handleReviewSubmit);
  document.getElementById("studioProfileForm").addEventListener("submit", handleSaveStudioProfile);
  document.getElementById("createServiceForm").addEventListener("submit", handleCreateService);
  document.getElementById("createDealForm").addEventListener("submit", handleSaveDeal);

  document.querySelectorAll(".modal-backdrop").forEach((bg) => {
    bg.addEventListener("click", (e) => {
      if (e.target === bg) LC.closeModals();
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") LC.closeModals();
  });
}

function updateCommissionCalculator() {
  const price = Math.max(0, Number(document.getElementById("calcPrice").value || 0));
  const rate = Number(document.getElementById("calcType").value || 10.1);
  const commission = (price * rate) / 100;
  document.getElementById("calcStudioGets").textContent = formatEuro(price - commission);
  document.getElementById("calcLastCallGets").textContent = formatEuro(commission);
  document.getElementById("calcRateLabel").textContent = `Provision (${String(rate).replace(".", ",")} %)`;
}

/* --- Auth & Session --- */
async function restoreSession() {
  try {
    const res = await apiFetch("auth/me");
    await applyUser(res.data);
  } catch {
    state.user = null;
    state.studio = null;
    state.adminData = null;
    renderAuthUI();
  }
}

async function applyUser(user) {
  state.user = user || null;
  state.studio = null;
  state.adminData = null;
  renderAuthUI();
  if (!state.user) return;

  const tasks = [loadCustomerBookings(), syncFavorites()];
  if (state.user.role === "studio" || state.user.role === "admin") tasks.push(loadStudioData());
  if (state.user.role === "admin") tasks.push(loadAdminData());
  await Promise.all(tasks);
}

async function syncFavorites() {
  try {
    const res = await apiFetch("favorites");
    const merged = Array.from(new Set([...(res.data || []), ...state.favorites]));
    state.favorites = merged;
    saveJsonStorage(FAVORITES_KEY, merged);
    updateFavoritesBadge();
    renderDeals();
  } catch {
    // keep local
  }
}

function renderAuthUI() {
  const navArea = document.getElementById("authNavArea");
  const navCust = document.getElementById("navCustomerLink");
  const navStudio = document.getElementById("navStudioLink");
  const navAdmin = document.getElementById("navAdminLink");
  const custSec = document.getElementById("kunden-bereich");
  const studioSec = document.getElementById("studio-bereich");
  const adminSec = document.getElementById("admin-bereich");
  const partnerCta = document.getElementById("partnerCta");

  if (!state.user) {
    navArea.innerHTML = `
      <button type="button" class="btn btn-ghost btn-sm" onclick="LC.openAuthModal('login')">Anmelden</button>
      <button type="button" class="btn btn-primary btn-sm" onclick="LC.openAuthModal('register')">Registrieren</button>
    `;
    navCust.classList.add("hidden");
    navStudio.classList.add("hidden");
    navAdmin.classList.add("hidden");
    custSec.classList.add("hidden");
    studioSec.classList.add("hidden");
    adminSec.classList.add("hidden");
    if (partnerCta) partnerCta.classList.remove("hidden");
    return;
  }

  const isStudio = state.user.role === "studio" || state.user.role === "admin";
  const isAdmin = state.user.role === "admin";
  const roleLabel = isAdmin ? "Admin" : state.user.role === "studio" ? "Studio" : "Kundin";

  navArea.innerHTML = `
    <span class="user-chip">
      ${escapeHtml(state.user.full_name || state.user.email)}
      <span class="role-pill">${roleLabel}</span>
    </span>
    <button type="button" class="btn btn-outline btn-sm" onclick="LC.logout()">Logout</button>
  `;

  navCust.classList.remove("hidden");
  custSec.classList.remove("hidden");
  document.getElementById("customerWelcome").textContent =
    `Angemeldet als ${state.user.full_name || state.user.email} (${state.user.email}).`;

  navStudio.classList.toggle("hidden", !isStudio);
  studioSec.classList.toggle("hidden", !isStudio);
  navAdmin.classList.toggle("hidden", !isAdmin);
  adminSec.classList.toggle("hidden", !isAdmin);
  if (partnerCta) partnerCta.classList.toggle("hidden", isStudio);
}

async function handleRegister(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  try {
    const res = await apiFetch("auth/register", {
      auth: false,
      method: "POST",
      body: JSON.stringify({
        full_name: document.getElementById("regName").value.trim(),
        phone: document.getElementById("regPhone").value.trim(),
        email: document.getElementById("regEmail").value.trim(),
        password: document.getElementById("regPassword").value,
        role: document.querySelector('input[name="regRole"]:checked').value,
      }),
    });
    e.target.reset();
    LC.closeModals();
    if (res.data?.requiresVerification) {
      showToast(res.data.message || "Bitte bestätige zuerst deine E-Mail.", "success");
      return;
    }
    if (res.data?.token) setStoredToken(res.data.token);
    await applyUser(res.data?.user);
    showToast("Willkommen bei LAST CALL! Dein Konto ist sofort aktiv.", "success");
    if (res.data?.user?.role === "studio") {
      document.getElementById("studio-bereich").scrollIntoView({ behavior: "smooth" });
    }
  } catch (err) {
    showToast("Registrierung fehlgeschlagen: " + err.message, "error");
  } finally {
    btn.disabled = false;
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  try {
    const res = await apiFetch("auth/login", {
      auth: false,
      method: "POST",
      body: JSON.stringify({
        email: document.getElementById("loginEmail").value.trim(),
        password: document.getElementById("loginPassword").value,
      }),
    });
    if (res.data?.token) setStoredToken(res.data.token);
    e.target.reset();
    LC.closeModals();
    await applyUser(res.data?.user);
    showToast("Willkommen zurück bei LAST CALL!", "success");
  } catch (err) {
    showToast("Login fehlgeschlagen: " + err.message, "error");
  } finally {
    btn.disabled = false;
  }
}

async function handleForgotPassword(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("auth/forgot-password", {
      auth: false,
      method: "POST",
      body: JSON.stringify({ email: document.getElementById("resetEmail").value.trim() }),
    });
    e.target.reset();
    LC.closeModals();
    showToast(res.data?.message || "Falls die E-Mail registriert ist, wurde ein Reset-Link gesendet.", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleResetPassword(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("auth/reset-password", {
      auth: false,
      method: "POST",
      body: JSON.stringify({
        token: document.getElementById("resetTokenInput").value,
        password: document.getElementById("newPasswordInput").value,
      }),
    });
    if (res.data?.token) setStoredToken(res.data.token);
    e.target.reset();
    LC.closeModals();
    await applyUser(res.data?.user);
    showToast("Neues Passwort gespeichert – du bist eingeloggt!", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleChangePassword(e) {
  e.preventDefault();
  try {
    await apiFetch("auth/change-password", {
      method: "POST",
      body: JSON.stringify({
        current_password: document.getElementById("currentPasswordInput").value,
        new_password: document.getElementById("nextPasswordInput").value,
      }),
    });
    e.target.reset();
    LC.closeModals();
    showToast("Passwort erfolgreich geändert!", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

/* --- Öffentliche Deals & Studio-Verzeichnis --- */
function renderDealSkeletons() {
  const grid = document.getElementById("dealsGrid");
  if (!grid) return;
  grid.innerHTML = Array.from({ length: 3 })
    .map(
      () => `
      <div class="deal-card skeleton-card" aria-hidden="true">
        <div class="skeleton-top"></div>
        <div class="skeleton-body">
          <div class="skeleton-bar w75"></div>
          <div class="skeleton-bar w50"></div>
          <div class="skeleton-bar w100"></div>
        </div>
      </div>`,
    )
    .join("");
}

async function loadPublicDeals() {
  state.isLoadingDeals = true;
  try {
    const res = await apiFetch("deals", { auth: false });
    state.liveDeals = res.data || [];
  } catch {
    state.liveDeals = [];
  } finally {
    state.isLoadingDeals = false;
  }

  const banner = document.getElementById("showcaseBanner");
  const toggleBtn = document.getElementById("toggleShowcaseBtn");
  if (state.liveDeals.length === 0) {
    banner.classList.remove("hidden");
    toggleBtn.classList.add("hidden");
  } else {
    banner.classList.add("hidden");
    toggleBtn.classList.remove("hidden");
    toggleBtn.textContent = state.showShowcaseOverlay ? "Beispiele ausblenden" : "Beispiele mit anzeigen";
  }

  renderDeals();
  updateHeroStats();
}

async function loadPublicStudios() {
  try {
    const res = await apiFetch("studios", { auth: false });
    state.liveStudios = res.data || [];
  } catch {
    state.liveStudios = [];
  }
  renderStudiosDirectory();
}

function renderStudiosDirectory() {
  const grid = document.getElementById("studiosDirectoryGrid");
  if (!grid) return;

  const studios =
    state.liveStudios.length > 0
      ? state.liveStudios
      : state.showcaseDeals.map((d) => ({
          ...d.studios,
          category: d.category,
          open_deals_count: 1,
          isDemo: true,
        }));

  grid.innerHTML = studios
    .slice(0, 6)
    .map((s) => {
      const rating = formatRating(s.rating_avg, s.rating_count);
      return `
      <article class="studio-card" onclick="${s.isDemo ? `LC.filterByStudioName('${escapeHtml(s.studio_name)}')` : `LC.openStudioModal('${s.id}')`}">
        <div class="deal-badges">
          <span class="badge badge-save">${escapeHtml(s.category || "Beauty")}</span>
          ${s.is_verified ? `<span class="badge badge-verified">✓ Verifiziert</span>` : ""}
          ${rating ? `<span class="rating-chip">${rating}</span>` : ""}
        </div>
        <h3>${escapeHtml(s.studio_name)}</h3>
        <div class="studio-card-meta">📍 ${escapeHtml(s.address)}, ${escapeHtml(s.postal_code || "")} ${escapeHtml(s.city)}</div>
        ${s.opening_hours ? `<div class="studio-card-meta">🕒 ${escapeHtml(s.opening_hours)}</div>` : ""}
        <div class="studio-card-footer">
          <span>${Number(s.open_deals_count || 0)} freie Termine</span>
          <span>Studio ansehen →</span>
        </div>
      </article>
    `;
    })
    .join("");
}

function updateHeroStats() {
  const source = getActiveDealSource();
  document.getElementById("statDealsCount").textContent = source.length;
  const uniqueStudios = new Set(source.map((d) => d.studios?.studio_name).filter(Boolean));
  document.getElementById("statStudiosCount").textContent = Math.max(uniqueStudios.size, state.liveStudios.length);

  const discounts = source
    .filter((d) => Number(d.old_price) > Number(d.new_price))
    .map((d) => Math.round((1 - d.new_price / d.old_price) * 100));
  const avg = discounts.length ? Math.round(discounts.reduce((a, b) => a + b, 0) / discounts.length) : 0;
  document.getElementById("statAvgDiscount").textContent = `${avg} %`;
}

function matchesTimeFilter(iso) {
  if (state.timeFilter === "all") return true;
  const now = new Date();
  const target = new Date(iso);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startTomorrow = new Date(startToday.getTime() + 86400000);
  const startDayAfter = new Date(startToday.getTime() + 2 * 86400000);
  const inSevenDays = new Date(startToday.getTime() + 7 * 86400000);

  if (state.timeFilter === "today") return target >= now && target < startTomorrow;
  if (state.timeFilter === "tomorrow") return target >= startTomorrow && target < startDayAfter;
  if (state.timeFilter === "week") return target >= now && target < inSevenDays;
  return true;
}

function renderDeals() {
  if (state.isLoadingDeals) return;
  const grid = document.getElementById("dealsGrid");
  const empty = document.getElementById("dealsEmpty");
  const meta = document.getElementById("resultsMeta");
  const source = getActiveDealSource();

  const list = source
    .filter((d) => {
      if (state.onlyFavorites && !state.favorites.includes(d.id)) return false;
      if (Number(d.new_price) > state.maxPrice) return false;
      if (!matchesTimeFilter(d.appointment_time)) return false;
      if (state.activeFilter === "Last-Minute" && !d.is_last_minute) return false;
      if (state.activeFilter !== "Alle" && state.activeFilter !== "Last-Minute" && d.category !== state.activeFilter) {
        return false;
      }
      if (state.searchQuery) {
        const hay = `${d.title} ${d.category} ${d.description || ""} ${d.studios?.studio_name || ""} ${d.studios?.city || ""} ${d.studios?.address || ""}`.toLowerCase();
        if (!hay.includes(state.searchQuery)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      if (state.sortBy === "price-asc") return Number(a.new_price) - Number(b.new_price);
      if (state.sortBy === "discount") {
        const da = a.old_price > 0 ? 1 - a.new_price / a.old_price : 0;
        const dbv = b.old_price > 0 ? 1 - b.new_price / b.old_price : 0;
        return dbv - da;
      }
      if (state.sortBy === "rating") return Number(b.studios?.rating_avg || 0) - Number(a.studios?.rating_avg || 0);
      return new Date(a.appointment_time) - new Date(b.appointment_time);
    });

  const mode = state.liveDeals.length === 0 ? "Beispiel-Vorschau" : state.showShowcaseOverlay ? "Live + Beispiele" : "Live-Termine";
  meta.textContent = `${list.length} von ${source.length} Terminen angezeigt (${mode})${state.onlyFavorites ? " · Merkliste aktiv" : ""}`;

  if (list.length === 0) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");
  grid.innerHTML = list
    .map((deal) => {
      const discount = deal.old_price > deal.new_price ? Math.round((1 - deal.new_price / deal.old_price) * 100) : 0;
      const saved = Math.max(0, Number(deal.old_price) - Number(deal.new_price));
      const isFav = state.favorites.includes(deal.id);
      const s = deal.studios || {};
      const rating = formatRating(s.rating_avg, s.rating_count);

      return `
      <article class="deal-card">
        <div class="deal-top ${categoryCssClass(deal.category)}">
          <div class="deal-badges">
            <span class="badge badge-glass">${escapeHtml(deal.category)}</span>
            ${discount > 0 ? `<span class="badge badge-save">-${discount}% LAST CALL</span>` : deal.is_last_minute ? `<span class="badge badge-save">🔥 Last-Call</span>` : ""}
            ${deal.isDemo ? `<span class="badge badge-demo">Vorschau</span>` : ""}
          </div>
          <button type="button" class="fav-card-btn ${isFav ? "saved" : ""}" title="Merken" onclick="LC.toggleFavorite('${deal.id}')">
            ${isFav ? "♥" : "♡"}
          </button>
        </div>

        <div class="deal-content">
          <h3>${escapeHtml(deal.title)}</h3>
          <div class="deal-meta">
            <span>📍 ${escapeHtml(s.studio_name || "Beauty-Studio")}${s.city ? ` · ${escapeHtml(s.city)}` : ""}</span>
            <span>· ⏱ ${Number(deal.duration_min || 60)} Min.</span>
            ${s.is_verified ? `<span class="badge badge-verified">✓ Verifiziert</span>` : ""}
            ${rating ? `<span class="rating-chip">${rating}</span>` : ""}
          </div>
          ${deal.description ? `<p class="deal-desc">${escapeHtml(deal.description)}</p>` : ""}

          <div class="deal-slot-bar">
            <span class="slot-date">${formatDateTime(deal.appointment_time)}</span>
            <span class="slot-countdown">${formatCountdown(deal.appointment_time)}</span>
          </div>
        </div>

        <div class="deal-bottom">
          <div>
            ${Number(deal.old_price) > Number(deal.new_price) ? `<span class="price-old">${formatEuro(deal.old_price)}</span>` : ""}
            <span class="price-now">${formatEuro(deal.new_price)}</span>
            ${saved > 0 ? `<span class="price-save-note">Du sparst ${formatEuro(saved)}</span>` : `<span class="price-save-note">Bezahlung vor Ort</span>`}
          </div>
          <div class="deal-actions">
            <button type="button" class="btn btn-outline btn-sm" onclick="LC.openDetailModal('${deal.id}')">Details</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="LC.openBookingModal('${deal.id}')">Buchen</button>
          </div>
        </div>
      </article>
    `;
    })
    .join("");
}

function updateFavoritesBadge() {
  document.getElementById("favCountBadge").textContent = state.favorites.length;
  document.getElementById("onlyFavBtn").classList.toggle("active", state.onlyFavorites);
}

/* --- Buchungen & Bewertungen --- */
async function handleBookingSubmit(e) {
  e.preventDefault();
  if (!state.selectedDeal) return;

  if (state.selectedDeal.isDemo) {
    state.showcaseDeals = state.showcaseDeals.filter((d) => d.id !== state.selectedDeal.id);
    LC.closeModals();
    renderDeals();
    updateHeroStats();
    showToast("Vorschau-Termin probeweise gebucht! Registriere ein Studio für echte Live-Buchungen.", "success");
    return;
  }

  const btn = document.getElementById("bookingSubmitBtn");
  btn.disabled = true;
  try {
    const res = await apiFetch("bookings", {
      method: "POST",
      body: JSON.stringify({
        deal_id: state.selectedDeal.id,
        name: document.getElementById("bookName").value.trim(),
        email: document.getElementById("bookEmail").value.trim(),
        phone: document.getElementById("bookPhone").value.trim(),
        note: document.getElementById("bookNote").value.trim(),
      }),
    });
    LC.closeModals();
    showToast(`Termin fest reserviert! Dein Buchungscode: ${res.data?.booking_code || ""}`, "success");
    await LC.refreshAll();
  } catch (err) {
    showToast("Buchung nicht möglich: " + err.message, "error");
  } finally {
    btn.disabled = false;
  }
}

async function handleReviewSubmit(e) {
  e.preventDefault();
  try {
    await apiFetch("reviews", {
      method: "POST",
      body: JSON.stringify({
        booking_id: document.getElementById("reviewBookingId").value,
        rating: Number(document.getElementById("reviewRatingInput").value || 5),
        comment: document.getElementById("reviewComment").value.trim(),
      }),
    });
    LC.closeModals();
    showToast("Vielen Dank für deine Bewertung!", "success");
    await LC.refreshAll();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function loadCustomerBookings() {
  if (!state.user) return;
  state.customerBookingsError = "";
  try {
    const res = await apiFetch("customer/bookings");
    state.customerBookings = res.data || [];
  } catch (err) {
    state.customerBookings = [];
    state.customerBookingsError = err.message;
  }
  renderCustomerBookings();
}

function renderCustomerBookings() {
  const list = document.getElementById("customerBookingsList");
  if (state.customerBookingsError) {
    list.innerHTML = `<div class="empty-box"><p>${escapeHtml(state.customerBookingsError)}</p></div>`;
    return;
  }
  if (state.customerBookings.length === 0) {
    list.innerHTML = `<div class="empty-box"><p>Du hast noch keine Beauty-Termine gebucht. Entdecke oben deine Wunschbehandlung!</p></div>`;
    return;
  }

  list.innerHTML = state.customerBookings
    .map(
      (b) => `
    <div class="record-row">
      <div class="record-info">
        <strong>
          ${escapeHtml(b.deals?.title || "Beauty-Termin")} · ${formatEuro(b.price_eur)}
          <span class="booking-code">${escapeHtml(displayBookingCode(b))}</span>
        </strong>
        <span>📍 ${escapeHtml(b.studios?.studio_name || "")}${b.studios?.is_verified ? " ✓" : ""} · ${escapeHtml(b.studios?.address || "")}, ${escapeHtml(b.studios?.city || "")}</span>
        <span>🗓 ${b.deals?.appointment_time ? formatDateTime(b.deals.appointment_time) : "-"} · Bezahlung vor Ort · Kostenlose Stornofrist: ${Number(b.studios?.cancellation_hours ?? 2)} Std.</span>
        ${b.customer_note ? `<span>📝 Hinweis: ${escapeHtml(b.customer_note)}</span>` : ""}
      </div>
      <div class="record-actions">
        <span class="status-tag status-${escapeHtml(b.status)}">${escapeHtml(b.status)}</span>
        ${b.deals?.appointment_time ? `<button type="button" class="btn btn-outline btn-sm" onclick="LC.downloadCalendarIcs('${b.id}')">📅 Kalender</button>` : ""}
        ${b.status === "gebucht" ? `<button type="button" class="btn btn-danger btn-sm" onclick="LC.cancelBooking('${b.id}')">Stornieren</button>` : ""}
        ${b.status === "erledigt" && !b.review ? `<button type="button" class="btn btn-primary btn-sm" onclick="LC.openReviewModal('${b.id}')">★ Bewerten</button>` : ""}
        ${b.review ? `<span class="rating-chip">★ ${b.review.rating}/5</span>` : ""}
      </div>
    </div>
  `,
    )
    .join("");
}

/* --- Studio-Portal --- */
async function loadStudioData() {
  if (!state.user) return;
  try {
    const res = await apiFetch("studios/me");
    state.studio = res.data;
    state.studioDataError = "";
  } catch (err) {
    state.studioDataError = err.message;
    showToast("Studio-Daten konnten nicht geladen werden: " + err.message, "error");
    return;
  }

  const missingAlert = document.getElementById("studioMissingProfileAlert");
  const dealBtn = document.getElementById("dealSubmitBtn");
  const srvBtn = document.getElementById("serviceSubmitBtn");

  if (!state.studio) {
    missingAlert.classList.remove("hidden");
    dealBtn.disabled = true;
    srvBtn.disabled = true;
    state.studioServices = [];
    state.studioDeals = [];
    state.studioBookings = [];
    state.studioAnalytics = null;
    renderStudioDashboard();
    renderStudioProfilePreview();
    return;
  }

  missingAlert.classList.add("hidden");
  dealBtn.disabled = false;
  srvBtn.disabled = false;

  document.getElementById("profStudioName").value = state.studio.studio_name || "";
  document.getElementById("profBranch").value = state.studio.branch || "Beauty";
  document.getElementById("profCategory").value = state.studio.category || "Nägel";
  document.getElementById("profPostalCode").value = state.studio.postal_code || "";
  document.getElementById("profCity").value = state.studio.city || "";
  document.getElementById("profAddress").value = state.studio.address || "";
  document.getElementById("profPhone").value = state.studio.phone || "";
  document.getElementById("profInstagram").value = state.studio.instagram || "";
  document.getElementById("profWebsite").value = state.studio.website || "";
  document.getElementById("profOpeningHours").value = state.studio.opening_hours || "";
  document.getElementById("profCancelHours").value = state.studio.cancellation_hours ?? 2;
  document.getElementById("profDesc").value = state.studio.description || "";
  document.getElementById("profContractAccepted").checked = Boolean(state.studio.contract_accepted_at);
  document.getElementById("profContractStatus").textContent = state.studio.contract_accepted_at
    ? `✓ Partnervertrag (${state.studio.contract_version || "v1.0-AT"}) akzeptiert am ${formatDateTime(state.studio.contract_accepted_at)}`
    : "";
  renderStudioProfilePreview();

  try {
    const [servicesRes, dealsRes, bookingsRes, analyticsRes] = await Promise.all([
      apiFetch("studio/services"),
      apiFetch("studio/deals"),
      apiFetch("studio/bookings"),
      apiFetch("studio/analytics"),
    ]);
    state.studioServices = servicesRes.data || [];
    state.studioDeals = dealsRes.data || [];
    state.studioBookings = bookingsRes.data || [];
    state.studioAnalytics = analyticsRes.data || null;
  } catch (err) {
    state.studioDataError = err.message;
  }
  renderStudioDashboard();
}

function renderStudioProfilePreview() {
  const box = document.getElementById("studioPreviewBox");
  if (!box) return;
  const name = escapeHtml(document.getElementById("profStudioName").value.trim() || "Dein Studio-Name");
  const cat = escapeHtml(document.getElementById("profCategory").value || "Nägel");
  const plz = escapeHtml(document.getElementById("profPostalCode").value.trim());
  const city = escapeHtml(document.getElementById("profCity").value.trim() || "Stadt / Bezirk");
  const address = escapeHtml(document.getElementById("profAddress").value.trim() || "Straße & Hausnummer");
  const ig = escapeHtml(document.getElementById("profInstagram").value.trim());
  const hours = escapeHtml(document.getElementById("profOpeningHours").value.trim());
  const cancelH = Number(document.getElementById("profCancelHours").value || 2);
  const desc = escapeHtml(document.getElementById("profDesc").value.trim() || "Hier sehen Kundinnen deine Studio-Beschreibung.");

  box.innerHTML = `
    <div class="deal-badges">
      <span class="badge badge-save">${cat}</span>
      ${state.studio?.is_verified ? `<span class="badge badge-verified">✓ Verifiziert</span>` : `<span class="badge badge-demo">Noch nicht verifiziert</span>`}
    </div>
    <h4>${name}</h4>
    <div class="preview-line">📍 ${address}, ${plz ? `${plz} ` : ""}${city}${ig ? ` · ${ig}` : ""}</div>
    ${hours ? `<div class="preview-line">🕒 ${hours}</div>` : ""}
    <div class="preview-line">↺ Kostenlose Stornierung bis ${cancelH} Std. vor Termin</div>
    <p class="form-desc" style="margin-top:8px;">${desc}</p>
  `;
}

function renderStudioDashboard() {
  const openDeals = state.studioDeals.filter((d) => d.status === "frei").length;
  const activeBookings = state.studioBookings.filter((b) => b.status === "gebucht").length;
  const revenue = Number(state.studioAnalytics?.total_revenue || 0);
  const commission = Number(state.studioAnalytics?.total_commission || 0);

  document.getElementById("kpiOpenDeals").textContent = openDeals;
  document.getElementById("kpiActiveBookings").textContent = activeBookings;
  document.getElementById("kpiRevenue").textContent = formatEuro(revenue);
  document.getElementById("kpiCommission").textContent = formatEuro(commission);

  const breakdown = document.getElementById("studioCommissionBreakdown");
  if (breakdown && state.studioAnalytics) {
    breakdown.innerHTML = `
      <span><strong>5 %</strong> Standard: ${formatEuro(state.studioAnalytics.commission_standard)}</span>
      <span><strong>10 %</strong> Neukunde: ${formatEuro(state.studioAnalytics.commission_new_customer)}</span>
      <span><strong>10,1 %</strong> Last-Call: ${formatEuro(state.studioAnalytics.commission_last_minute)}</span>
    `;
  }

  // Leistungskatalog
  const srvList = document.getElementById("studioServicesList");
  srvList.innerHTML =
    state.studioServices.length === 0
      ? `<div class="empty-box"><p>Noch keine Leistungen gespeichert. Lege oben z. B. „Gel-Nägel Refill“ oder „Lash Lifting“ an, um Termine mit 1 Klick freizugeben.</p></div>`
      : state.studioServices
          .map(
            (sv) => `
      <div class="record-row">
        <div class="record-info">
          <strong>${escapeHtml(sv.title)} <span class="badge badge-save">${escapeHtml(sv.category)}</span></strong>
          <span>⏱ ${Number(sv.duration_min)} Min. · Normalpreis: ${formatEuro(sv.regular_price)} · Last-Call-Vorschlag: <strong>${formatEuro(sv.suggested_last_minute_price)}</strong></span>
          ${sv.description ? `<span>${escapeHtml(sv.description)}</span>` : ""}
        </div>
        <div class="record-actions">
          <button type="button" class="btn btn-outline btn-sm" onclick="LC.prefillDealFromService('${sv.id}', false)">📅 Regulär freigeben</button>
          <button type="button" class="btn btn-primary btn-sm" onclick="LC.prefillDealFromService('${sv.id}', true)">🔥 Als Last-Call freigeben</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="LC.deleteService('${sv.id}')">Entfernen</button>
        </div>
      </div>
    `,
          )
          .join("");

  // Termine
  const dealsList = document.getElementById("studioDealsList");
  dealsList.innerHTML =
    state.studioDeals.length === 0
      ? `<div class="empty-box"><p>Noch keine Termine angelegt. Wähle eine deiner Leistungen, nutze eine Schnellvorlage oder lade 3 Beispiel-Termine.</p></div>`
      : state.studioDeals
          .map(
            (d) => `
      <div class="record-row">
        <div class="record-info">
          <strong>${escapeHtml(d.title)} · ${formatEuro(d.new_price)} ${Number(d.old_price) > Number(d.new_price) ? `<small style="text-decoration:line-through;color:var(--ink-400);">${formatEuro(d.old_price)}</small>` : ""}</strong>
          <span>${escapeHtml(d.category)} · ${formatDateTime(d.appointment_time)} · ${Number(d.duration_min)} Min. · ${d.is_last_minute ? "🔥 Last-Call (10,1 %)" : "Regulär (5–10 %)"}</span>
        </div>
        <div class="record-actions">
          <span class="status-tag status-${escapeHtml(d.status)}">${escapeHtml(d.status)}</span>
          ${
            d.status === "frei"
              ? `
            <button type="button" class="btn btn-outline btn-sm" onclick="LC.editDeal('${d.id}')">Bearbeiten</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="LC.duplicateDeal('${d.id}')">Kopieren</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="LC.deleteDeal('${d.id}')">Löschen</button>
          `
              : ""
          }
        </div>
      </div>
    `,
          )
          .join("");

  // Buchungen
  const bookingsList = document.getElementById("studioBookingsList");
  bookingsList.innerHTML =
    state.studioBookings.length === 0
      ? `<div class="empty-box"><p>Noch keine Kundenbuchungen eingegangen.</p></div>`
      : state.studioBookings
          .map(
            (b) => `
      <div class="record-row">
        <div class="record-info">
          <strong>${escapeHtml(b.deals?.title || "Termin")} – ${escapeHtml(b.customer_name)} <span class="booking-code">${escapeHtml(displayBookingCode(b))}</span></strong>
          <span>Kontakt: ${escapeHtml(b.customer_phone)} · ${escapeHtml(b.customer_email)}</span>
          <span>Preis: ${formatEuro(b.price_eur)} · Provision (${b.commission_rate}% ${escapeHtml(b.booking_type)}): <strong>${formatEuro(b.commission_eur)}</strong></span>
          ${b.customer_note ? `<span>📝 Hinweis: ${escapeHtml(b.customer_note)}</span>` : ""}
        </div>
        <div class="record-actions">
          <span class="status-tag status-${escapeHtml(b.status)}">${escapeHtml(b.status)}</span>
          ${
            b.status === "gebucht"
              ? `
            <button type="button" class="btn btn-success btn-sm" onclick="LC.setBookingStatus('${b.id}', 'erledigt')">Erledigt ✓</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="LC.setBookingStatus('${b.id}', 'nicht_erschienen')">No-Show</button>
          `
              : ""
          }
        </div>
      </div>
    `,
          )
          .join("");
}

async function handleSaveStudioProfile(e) {
  e.preventDefault();
  try {
    await apiFetch("studios", {
      method: "POST",
      body: JSON.stringify({
        studio_name: document.getElementById("profStudioName").value.trim(),
        branch: document.getElementById("profBranch").value,
        category: document.getElementById("profCategory").value,
        postal_code: document.getElementById("profPostalCode").value.trim(),
        city: document.getElementById("profCity").value.trim(),
        address: document.getElementById("profAddress").value.trim(),
        phone: document.getElementById("profPhone").value.trim(),
        instagram: document.getElementById("profInstagram").value.trim(),
        website: document.getElementById("profWebsite").value.trim(),
        opening_hours: document.getElementById("profOpeningHours").value.trim(),
        cancellation_hours: Number(document.getElementById("profCancelHours").value || 2),
        description: document.getElementById("profDesc").value.trim(),
        contract_accepted: document.getElementById("profContractAccepted").checked,
      }),
    });
    showToast("Studio-Profil & Partnervertrag gespeichert! Du kannst jetzt Leistungen & Termine anlegen.", "success");
    await LC.refreshAll();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleCreateService(e) {
  e.preventDefault();
  try {
    await apiFetch("studio/services", {
      method: "POST",
      body: JSON.stringify({
        category: document.getElementById("srvCategory").value,
        title: document.getElementById("srvTitle").value.trim(),
        duration_min: Number(document.getElementById("srvDuration").value || 60),
        regular_price: Number(document.getElementById("srvRegularPrice").value),
        suggested_last_minute_price: Number(document.getElementById("srvLastMinutePrice").value),
        description: document.getElementById("srvDesc").value.trim(),
      }),
    });
    e.target.reset();
    document.getElementById("srvDuration").value = "60";
    showToast("Leistung zu deinem Katalog hinzugefügt!", "success");
    await loadStudioData();
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function handleSaveDeal(e) {
  e.preventDefault();
  if (!state.studio) {
    showToast("Bitte speichere zuerst dein Studio-Profil.", "error");
    return;
  }
  const editId = document.getElementById("dealEditId").value;
  const payload = {
    category: document.getElementById("dealCategory").value,
    title: document.getElementById("dealTitle").value.trim(),
    description: document.getElementById("dealDesc").value.trim(),
    appointment_time: new Date(document.getElementById("dealTime").value).toISOString(),
    duration_min: Number(document.getElementById("dealDuration").value),
    old_price: Number(document.getElementById("dealOldPrice").value),
    new_price: Number(document.getElementById("dealNewPrice").value),
    is_last_minute: document.getElementById("dealLastMinute").checked,
  };

  try {
    await apiFetch("deals", {
      method: editId ? "PUT" : "POST",
      body: JSON.stringify(editId ? { ...payload, id: editId } : payload),
    });
    LC.cancelEditDeal();
    showToast(editId ? "Termin aktualisiert!" : "Termin ist jetzt live buchbar!", "success");
    await LC.refreshAll();
  } catch (err) {
    showToast(err.message, "error");
  }
}

/* --- Admin-Zentrale --- */
async function loadAdminData() {
  if (state.user?.role !== "admin") return;
  try {
    const res = await apiFetch("admin/overview");
    state.adminData = res.data;
    renderAdminDashboard();
  } catch (err) {
    showToast("Admin-Daten konnten nicht geladen werden: " + err.message, "error");
  }
}

function renderAdminDashboard() {
  if (!state.adminData) return;
  const { summary, studios = [], users = [], recentBookings = [], recentLogs = [] } = state.adminData;

  document.getElementById("adminKpiUsers").textContent = summary.total_users;
  document.getElementById("adminKpiStudios").textContent = `${summary.total_studios} (${summary.verified_studios} ✓)`;
  document.getElementById("adminKpiDeals").textContent = summary.active_deals;
  document.getElementById("adminKpiCommission").textContent = formatEuro(summary.total_commission);

  document.getElementById("adminStudiosList").innerHTML =
    studios.length === 0
      ? `<div class="empty-box"><p>Noch keine Studios registriert.</p></div>`
      : studios
          .map(
            (s) => `
      <div class="record-row">
        <div class="record-info">
          <strong>${escapeHtml(s.studio_name)} ${s.is_verified ? `<span class="badge badge-verified">✓ Verifiziert</span>` : ""}</strong>
          <span>📍 ${escapeHtml(s.address)}, ${escapeHtml(s.postal_code || "")} ${escapeHtml(s.city)} · ${escapeHtml(s.category)}</span>
          <span>Inhaber: ${escapeHtml(s.owner_name)} (${escapeHtml(s.owner_email)}) · Vertrag: ${s.contract_accepted_at ? `✓ akzeptiert` : "offen"} · ${s.open_deals_count} Termine · ${s.bookings_count} Buchungen</span>
        </div>
        <div class="record-actions">
          <span class="status-tag status-${escapeHtml(s.status)}">${escapeHtml(s.status)}</span>
          <button type="button" class="btn btn-outline btn-sm" onclick="LC.adminUpdateStudio('${s.id}', { is_verified: ${!s.is_verified} })">
            ${s.is_verified ? "Verifizierung lösen" : "Verifizieren ✓"}
          </button>
          <button type="button" class="btn ${s.status === "active" ? "btn-danger" : "btn-success"} btn-sm" onclick="LC.adminUpdateStudio('${s.id}', { status: '${s.status === "active" ? "suspended" : "active"}' })">
            ${s.status === "active" ? "Pausieren" : "Aktivieren"}
          </button>
        </div>
      </div>
    `,
          )
          .join("");

  document.getElementById("adminUsersList").innerHTML =
    users.length === 0
      ? `<div class="empty-box"><p>Noch keine Nutzer vorhanden.</p></div>`
      : users
          .map(
            (u) => `
      <div class="record-row">
        <div class="record-info">
          <strong>${escapeHtml(u.full_name || u.email)} <span class="role-pill">${escapeHtml(u.role)}</span></strong>
          <span>${escapeHtml(u.email)}${u.phone ? ` · ${escapeHtml(u.phone)}` : ""}</span>
        </div>
        <div class="record-actions">
          <button type="button" class="btn btn-outline btn-sm" onclick="LC.adminCreateResetLink('${u.id}')">Passwort-Reset-Link</button>
        </div>
      </div>
    `,
          )
          .join("");

  document.getElementById("adminBookingsList").innerHTML =
    recentBookings.length === 0
      ? `<div class="empty-box"><p>Noch keine Plattform-Buchungen.</p></div>`
      : recentBookings
          .map(
            (b) => `
      <div class="record-row">
        <div class="record-info">
          <strong>${escapeHtml(b.deal_title || "Termin")} · ${escapeHtml(b.studio_name || "")} <span class="booking-code">${escapeHtml(b.booking_code)}</span></strong>
          <span>Kundin: ${escapeHtml(b.customer_name)} · Preis: ${formatEuro(b.price_eur)} · Provision (${b.commission_rate}% ${escapeHtml(b.booking_type)}): <strong>${formatEuro(b.commission_eur)}</strong></span>
        </div>
        <div class="record-actions">
          <span class="status-tag status-${escapeHtml(b.status)}">${escapeHtml(b.status)}</span>
        </div>
      </div>
    `,
          )
          .join("");

  document.getElementById("adminAuditList").innerHTML =
    recentLogs.length === 0
      ? `<div class="empty-box"><p>Noch keine Audit-Einträge.</p></div>`
      : recentLogs
          .map(
            (log) => `
      <div class="audit-row">
        <span class="audit-action">${escapeHtml(log.action)}</span>
        <span>${escapeHtml(log.actor_email || "System")} · ${escapeHtml(log.entity_type)}</span>
        <span>${formatDateTime(log.created_at)}</span>
      </div>
    `,
          )
          .join("");
}

function renderLaunchChecklist() {
  const box = document.getElementById("launchChecklistBox");
  if (!box) return;
  box.innerHTML = LAUNCH_CHECKLIST_ITEMS.map((item) => {
    const done = Boolean(state.checklist[item.id]);
    return `
      <label class="check-row ${done ? "checked" : ""}">
        <input type="checkbox" ${done ? "checked" : ""} onchange="LC.toggleChecklistItem('${item.id}')" />
        <div>
          <strong>${escapeHtml(item.title)}</strong>
          <div class="form-desc">${escapeHtml(item.detail)}</div>
        </div>
      </label>
    `;
  }).join("");
}

/* --- Öffentliche Aktionen (window.LC) --- */
window.LC = {
  quickSelectCategory(cat) {
    state.activeFilter = cat;
    state.onlyFavorites = false;
    updateFavoritesBadge();
    document.querySelectorAll(".filter-pill").forEach((b) => b.classList.toggle("active", b.dataset.filter === cat));
    renderDeals();
    document.getElementById("termine").scrollIntoView({ behavior: "smooth" });
  },

  filterByStudioName(name) {
    state.searchQuery = String(name || "").toLowerCase();
    document.getElementById("searchInput").value = name;
    renderDeals();
    document.getElementById("termine").scrollIntoView({ behavior: "smooth" });
  },

  resetFilters() {
    state.activeFilter = "Alle";
    state.searchQuery = "";
    state.timeFilter = "all";
    state.maxPrice = 150;
    state.onlyFavorites = false;

    document.getElementById("searchInput").value = "";
    document.getElementById("timeFilterSelect").value = "all";
    document.getElementById("priceRange").value = 150;
    document.getElementById("priceRangeLabel").textContent = "150 €";
    document.querySelectorAll(".filter-pill").forEach((b) => b.classList.toggle("active", b.dataset.filter === "Alle"));

    updateFavoritesBadge();
    renderDeals();
  },

  async toggleFavorite(dealId) {
    const saved = state.favorites.includes(dealId);
    state.favorites = saved ? state.favorites.filter((id) => id !== dealId) : [...state.favorites, dealId];
    saveJsonStorage(FAVORITES_KEY, state.favorites);
    updateFavoritesBadge();
    renderDeals();
    showToast(saved ? "Von deiner Merkliste entfernt." : "Auf deiner Merkliste gespeichert ♥", saved ? "info" : "success");

    if (state.user && !String(dealId).startsWith("demo-")) {
      try {
        await apiFetch(`favorites/${dealId}`, { method: saved ? "DELETE" : "POST" });
      } catch {
        // ignore
      }
    }
  },

  toggleFavoritesFilter() {
    state.onlyFavorites = !state.onlyFavorites;
    updateFavoritesBadge();
    renderDeals();
    document.getElementById("termine").scrollIntoView({ behavior: "smooth" });
  },

  toggleShowcaseMode() {
    state.showShowcaseOverlay = !state.showShowcaseOverlay;
    document.getElementById("toggleShowcaseBtn").textContent = state.showShowcaseOverlay
      ? "Beispiele ausblenden"
      : "Beispiele mit anzeigen";
    renderDeals();
    updateHeroStats();
  },

  switchStudioTab(target) {
    document.querySelectorAll("[data-studio-tab]").forEach((b) => b.classList.toggle("active", b.dataset.studioTab === target));
    document.getElementById("studioTabProfile").classList.toggle("hidden", target !== "profile");
    document.getElementById("studioTabServices").classList.toggle("hidden", target !== "services");
    document.getElementById("studioTabDeals").classList.toggle("hidden", target !== "deals");
    document.getElementById("studioTabBookings").classList.toggle("hidden", target !== "bookings");
  },

  switchAdminTab(target) {
    document.querySelectorAll("[data-admin-tab]").forEach((b) => b.classList.toggle("active", b.dataset.adminTab === target));
    document.getElementById("adminTabStudios").classList.toggle("hidden", target !== "studios");
    document.getElementById("adminTabUsers").classList.toggle("hidden", target !== "users");
    document.getElementById("adminTabBookings").classList.toggle("hidden", target !== "bookings");
    document.getElementById("adminTabAudit").classList.toggle("hidden", target !== "audit");
    document.getElementById("adminTabChecklist").classList.toggle("hidden", target !== "checklist");
  },

  toggleChecklistItem(id) {
    state.checklist[id] = !state.checklist[id];
    saveJsonStorage(CHECKLIST_KEY, state.checklist);
    renderLaunchChecklist();
  },

  prefillDealFromService(serviceId, isLastMinute) {
    const sv = state.studioServices.find((item) => item.id === serviceId);
    if (!sv) return;
    document.getElementById("dealEditId").value = "";
    document.getElementById("dealCategory").value = sv.category;
    document.getElementById("dealTitle").value = sv.title;
    document.getElementById("dealDuration").value = sv.duration_min;
    document.getElementById("dealOldPrice").value = sv.regular_price;
    document.getElementById("dealNewPrice").value = isLastMinute ? sv.suggested_last_minute_price : sv.regular_price;
    document.getElementById("dealDesc").value = sv.description || "";
    document.getElementById("dealLastMinute").checked = Boolean(isLastMinute);
    document.getElementById("dealTime").value = toDatetimeLocalValue(futureIso(isLastMinute ? 2 : 24));
    LC.switchStudioTab("deals");
    document.getElementById("createDealForm").scrollIntoView({ behavior: "smooth" });
    showToast(
      isLastMinute ? "Als Last-Call übernommen – Uhrzeit prüfen & veröffentlichen!" : "Als regulärer Termin übernommen – Uhrzeit prüfen & veröffentlichen!",
      "info",
    );
  },

  async deleteService(serviceId) {
    if (!confirm("Diese Leistung aus deinem Katalog entfernen?")) return;
    try {
      await apiFetch(`studio/services/${serviceId}`, { method: "DELETE" });
      showToast("Leistung entfernt.", "success");
      await loadStudioData();
    } catch (err) {
      showToast(err.message, "error");
    }
  },

  applyDealTemplate(type) {
    const presets = {
      nails: { cat: "Nägel", title: "Gel-Nägel Auffüllen inkl. Shellac", dur: 60, oldP: 59, newP: 39, desc: "Kurzfristige Absage – freie Farbwahl inklusive." },
      lashes: { cat: "Wimpern", title: "Lash Lifting + Färben + Keratin", dur: 50, oldP: 68, newP: 45, desc: "Natürlicher Schwung für 6 bis 8 Wochen." },
      skin: { cat: "Hautpflege", title: "Hydra-Glow Gesichtsbehandlung", dur: 75, oldP: 95, newP: 69, desc: "Tiefenreinigung, sanftes Peeling & Hyaluron." },
      brows: { cat: "Beauty", title: "Brow Lifting + Formen & Färben", dur: 40, oldP: 48, newP: 32, desc: "Perfekt definierte Augenbrauen in 40 Minuten." },
    };
    const p = presets[type];
    if (!p) return;
    document.getElementById("dealCategory").value = p.cat;
    document.getElementById("dealTitle").value = p.title;
    document.getElementById("dealDuration").value = p.dur;
    document.getElementById("dealOldPrice").value = p.oldP;
    document.getElementById("dealNewPrice").value = p.newP;
    document.getElementById("dealDesc").value = p.desc;
    document.getElementById("dealTime").value = toDatetimeLocalValue(futureIso(3));
    document.getElementById("dealLastMinute").checked = true;
    showToast("Vorlage geladen – prüfe kurz die Uhrzeit!", "info");
  },

  async seedDemoDealsToDatabase() {
    if (!state.studio) {
      showToast("Bitte lege zuerst dein Studio-Profil an.", "error");
      return;
    }
    try {
      await apiFetch("deals/seed", { method: "POST", body: "{}" });
      showToast("3 echte Beispiel-Termine wurden angelegt!", "success");
      await LC.refreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  },

  editDeal(dealId) {
    const d = state.studioDeals.find((item) => item.id === dealId);
    if (!d) return;
    document.getElementById("dealEditId").value = d.id;
    document.getElementById("dealCategory").value = d.category;
    document.getElementById("dealTitle").value = d.title;
    document.getElementById("dealTime").value = toDatetimeLocalValue(d.appointment_time);
    document.getElementById("dealDuration").value = d.duration_min || 60;
    document.getElementById("dealOldPrice").value = d.old_price;
    document.getElementById("dealNewPrice").value = d.new_price;
    document.getElementById("dealDesc").value = d.description || "";
    document.getElementById("dealLastMinute").checked = Boolean(d.is_last_minute);

    document.getElementById("dealFormTitle").textContent = "Termin bearbeiten";
    document.getElementById("dealSubmitBtn").textContent = "Änderungen speichern";
    document.getElementById("cancelEditDealBtn").classList.remove("hidden");
    LC.switchStudioTab("deals");
    document.getElementById("createDealForm").scrollIntoView({ behavior: "smooth" });
  },

  cancelEditDeal() {
    document.getElementById("createDealForm").reset();
    document.getElementById("dealEditId").value = "";
    document.getElementById("dealTime").value = toDatetimeLocalValue(futureIso(3));
    document.getElementById("dealFormTitle").textContent = "Neuen Termin oder kurzfristige Absage veröffentlichen";
    document.getElementById("dealSubmitBtn").textContent = "Termin sofort veröffentlichen";
    document.getElementById("cancelEditDealBtn").classList.add("hidden");
  },

  async duplicateDeal(dealId) {
    const d = state.studioDeals.find((item) => item.id === dealId);
    if (!d) return;
    try {
      await apiFetch("deals", {
        method: "POST",
        body: JSON.stringify({
          category: d.category,
          title: d.title,
          description: d.description,
          appointment_time: new Date(new Date(d.appointment_time).getTime() + 86400000).toISOString(),
          duration_min: d.duration_min,
          old_price: d.old_price,
          new_price: d.new_price,
          is_last_minute: d.is_last_minute,
        }),
      });
      showToast("Termin auf den nächsten Tag kopiert!", "success");
      await LC.refreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  },

  async deleteDeal(dealId) {
    if (!confirm("Diesen freien Termin wirklich löschen?")) return;
    try {
      await apiFetch(`deals/${dealId}`, { method: "DELETE" });
      showToast("Termin gelöscht.", "success");
      await LC.refreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  },

  async openDetailModal(dealId) {
    const deal = getActiveDealSource().find((d) => d.id === dealId);
    if (!deal) return;
    const discount = deal.old_price > deal.new_price ? Math.round((1 - deal.new_price / deal.old_price) * 100) : 0;
    const s = deal.studios || {};
    const rating = formatRating(s.rating_avg, s.rating_count);

    document.getElementById("detailBody").innerHTML = `
      <div class="deal-badges" style="margin-bottom:8px;">
        <span class="badge badge-save">${escapeHtml(deal.category)}${discount > 0 ? ` · -${discount}%` : ""}</span>
        ${s.is_verified ? `<span class="badge badge-verified">✓ Verifiziertes Studio</span>` : ""}
        ${rating ? `<span class="rating-chip">${rating}</span>` : ""}
      </div>
      <h3>${escapeHtml(deal.title)}</h3>
      <p class="form-desc" style="margin-top:6px;">${escapeHtml(deal.description || "Direkt buchbarer Beauty-Termin auf LAST CALL.")}</p>

      <div class="detail-grid">
        <div class="detail-item"><small>Datum &amp; Uhrzeit</small><strong>${formatDateTime(deal.appointment_time)}</strong></div>
        <div class="detail-item"><small>Dauer</small><strong>${Number(deal.duration_min || 60)} Minuten</strong></div>
        <div class="detail-item"><small>Studio</small><strong>${escapeHtml(s.studio_name || "Partner-Studio")}</strong></div>
        <div class="detail-item"><small>Adresse</small><strong>${escapeHtml(s.address || "-")}, ${escapeHtml(s.postal_code || "")} ${escapeHtml(s.city || "")}</strong></div>
        <div class="detail-item"><small>Preis (vor Ort)</small><strong>${formatEuro(deal.new_price)}${deal.old_price > deal.new_price ? ` (statt ${formatEuro(deal.old_price)})` : ""}</strong></div>
        <div class="detail-item"><small>Öffnungszeiten &amp; Storno</small><strong>${escapeHtml(s.opening_hours || "Nach Vereinbarung")} · Storno bis ${Number(s.cancellation_hours ?? 2)} Std.</strong></div>
      </div>

      ${s.description ? `<p class="form-desc"><strong>Über das Studio:</strong> ${escapeHtml(s.description)}</p>` : ""}
      <div id="detailReviewsBox" class="reviews-box"></div>

      <div class="modal-footer">
        <button type="button" class="btn btn-outline" onclick="LC.closeModals()">Schließen</button>
        <button type="button" class="btn btn-primary" onclick="LC.closeModals(); LC.openBookingModal('${deal.id}')">Termin jetzt buchen</button>
      </div>
    `;
    document.getElementById("detailModal").classList.add("open");

    if (!deal.isDemo && deal.studio_id) {
      try {
        const res = await apiFetch(`studios/${deal.studio_id}`, { auth: false });
        const reviews = res.data?.reviews || [];
        const box = document.getElementById("detailReviewsBox");
        if (box && reviews.length > 0) {
          box.innerHTML = `
            <h4>Verifizierte Bewertungen (${reviews.length})</h4>
            ${reviews
              .slice(0, 4)
              .map(
                (r) => `
              <div class="review-card">
                <div class="review-head">
                  <strong>${escapeHtml(r.author_name)}</strong>
                  <span class="review-stars">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</span>
                </div>
                ${r.comment ? `<p>${escapeHtml(r.comment)}</p>` : ""}
              </div>
            `,
              )
              .join("")}
          `;
        }
      } catch {
        // ignore
      }
    }
  },

  async openStudioModal(studioId) {
    try {
      const res = await apiFetch(`studios/${studioId}`, { auth: false });
      const { studio: s, deals = [], reviews = [], services = [] } = res.data;
      const rating = formatRating(s.rating_avg, s.rating_count);

      document.getElementById("detailBody").innerHTML = `
        <div class="deal-badges" style="margin-bottom:8px;">
          <span class="badge badge-save">${escapeHtml(s.category)}</span>
          ${s.is_verified ? `<span class="badge badge-verified">✓ Verifiziertes Studio</span>` : ""}
          ${rating ? `<span class="rating-chip">${rating}</span>` : ""}
        </div>
        <h3>${escapeHtml(s.studio_name)}</h3>
        <p class="form-desc" style="margin-top:6px;">${escapeHtml(s.description || "Partner-Studio auf LAST CALL.")}</p>

        <div class="detail-grid">
          <div class="detail-item"><small>Adresse</small><strong>${escapeHtml(s.address)}, ${escapeHtml(s.postal_code || "")} ${escapeHtml(s.city)}</strong></div>
          <div class="detail-item"><small>Öffnungszeiten</small><strong>${escapeHtml(s.opening_hours || "Nach Vereinbarung")}</strong></div>
          <div class="detail-item"><small>Kontakt / Instagram</small><strong>${escapeHtml(s.instagram || s.phone || "Nach Buchung sichtbar")}</strong></div>
          <div class="detail-item"><small>Stornofrist</small><strong>Kostenlos bis ${Number(s.cancellation_hours ?? 2)} Std. vor Termin</strong></div>
        </div>

        ${
          services.length > 0
            ? `<div class="reviews-box"><h4>Angebotene Leistungen</h4>${services
                .map(
                  (sv) =>
                    `<div class="review-card"><strong>${escapeHtml(sv.title)}</strong> · ${Number(sv.duration_min)} Min. · Normal ${formatEuro(sv.regular_price)} / Last-Call ab ${formatEuro(sv.suggested_last_minute_price)}</div>`,
                )
                .join("")}</div>`
            : ""
        }

        ${
          deals.length > 0
            ? `<div class="reviews-box"><h4>Aktuell buchbare Termine (${deals.length})</h4>${deals
                .slice(0, 5)
                .map(
                  (d) => `
                  <div class="review-card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                    <div><strong>${escapeHtml(d.title)}</strong><br /><small>${formatDateTime(d.appointment_time)} · ${formatEuro(d.new_price)}</small></div>
                    <button type="button" class="btn btn-primary btn-sm" onclick="LC.closeModals(); LC.openBookingModal('${d.id}')">Buchen</button>
                  </div>`,
                )
                .join("")}</div>`
            : ""
        }

        ${
          reviews.length > 0
            ? `<div class="reviews-box"><h4>Bewertungen (${reviews.length})</h4>${reviews
                .slice(0, 4)
                .map(
                  (r) =>
                    `<div class="review-card"><div class="review-head"><strong>${escapeHtml(r.author_name)}</strong><span class="review-stars">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</span></div>${r.comment ? `<p>${escapeHtml(r.comment)}</p>` : ""}</div>`,
                )
                .join("")}</div>`
            : ""
        }

        <div class="modal-footer">
          <button type="button" class="btn btn-outline" onclick="LC.closeModals()">Schließen</button>
        </div>
      `;
      document.getElementById("detailModal").classList.add("open");
    } catch (err) {
      showToast(err.message, "error");
    }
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
    document.getElementById("newPasswordForm").classList.toggle("hidden", tab !== "new-password");
    document.getElementById("authTabsBar").classList.toggle("hidden", tab === "new-password");
    document.getElementById("tabBtnLogin").classList.toggle("active", tab === "login");
    document.getElementById("tabBtnRegister").classList.toggle("active", tab === "register");
  },

  openBookingModal(dealId) {
    const deal = getActiveDealSource().find((d) => d.id === dealId);
    if (!deal) return;

    if (!deal.isDemo && !state.user) {
      showToast("Bitte erstelle zuerst einen kostenlosen Account oder melde dich an.", "info");
      LC.openAuthModal("register", "customer");
      return;
    }

    state.selectedDeal = deal;
    const cancelH = Number(deal.studios?.cancellation_hours ?? 2);
    document.getElementById("bookingSummary").innerHTML = `
      <strong>${escapeHtml(deal.title)}</strong>${deal.isDemo ? ` <span class="badge badge-demo">Vorschau</span>` : ""}<br />
      ${escapeHtml(deal.studios?.studio_name || "")} · ${escapeHtml(deal.studios?.address || "")}, ${escapeHtml(deal.studios?.city || "")}<br />
      ${formatDateTime(deal.appointment_time)} (${Number(deal.duration_min || 60)} Min.) · <strong>${formatEuro(deal.new_price)}</strong> vor Ort<br />
      <small>Kostenlose Stornierung bis ${cancelH} Std. vor Termin.</small>
    `;

    if (state.user) {
      document.getElementById("bookName").value = state.user.full_name || "";
      document.getElementById("bookEmail").value = state.user.email || "";
      document.getElementById("bookPhone").value = state.user.phone || "";
    }
    document.getElementById("bookNote").value = "";
    document.getElementById("bookingModal").classList.add("open");
  },

  openReviewModal(bookingId) {
    const b = state.customerBookings.find((item) => item.id === bookingId);
    if (!b) return;
    document.getElementById("reviewBookingId").value = bookingId;
    document.getElementById("reviewModalSubtitle").textContent = `${b.studios?.studio_name || "Studio"} – ${b.deals?.title || "Termin"}`;
    document.getElementById("reviewRatingInput").value = "5";
    document.getElementById("reviewComment").value = "";
    document.querySelectorAll("#starPicker .star-btn").forEach((btn) => btn.classList.add("active"));
    document.getElementById("reviewModal").classList.add("open");
  },

  openChangePasswordModal() {
    if (!state.user) return;
    document.getElementById("changePasswordForm").reset();
    document.getElementById("changePasswordModal").classList.add("open");
  },

  closeModals() {
    document.querySelectorAll(".modal-backdrop").forEach((m) => m.classList.remove("open"));
  },

  async logout() {
    try {
      await apiFetch("auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setStoredToken("");
    await applyUser(null);
    showToast("Erfolgreich abgemeldet.", "info");
  },

  async cancelBooking(bookingId) {
    if (!confirm("Diesen Beauty-Termin wirklich stornieren?")) return;
    try {
      await apiFetch(`bookings/${bookingId}`, { method: "POST", body: JSON.stringify({ action: "cancel" }) });
      showToast("Termin storniert – der Platz ist wieder freigegeben.", "success");
      await LC.refreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  },

  async setBookingStatus(bookingId, status) {
    try {
      await apiFetch(`bookings/${bookingId}`, { method: "POST", body: JSON.stringify({ action: "status", status }) });
      showToast(`Buchung auf „${status}“ gesetzt.`, "success");
      await LC.refreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  },

  async adminUpdateStudio(studioId, patch) {
    try {
      await apiFetch(`admin/studios/${studioId}`, { method: "POST", body: JSON.stringify(patch) });
      showToast("Studio-Status aktualisiert.", "success");
      await LC.refreshAll();
    } catch (err) {
      showToast(err.message, "error");
    }
  },

  async adminCreateResetLink(userId) {
    try {
      const res = await apiFetch(`admin/users/${userId}/reset-link`, { method: "POST", body: "{}" });
      const url = res.data?.reset_url;
      if (url && navigator.clipboard) {
        await navigator.clipboard.writeText(url).catch(() => {});
        showToast(`Passwort-Reset-Link für ${res.data.email} kopiert!`, "success");
      } else if (url) {
        prompt(`Passwort-Reset-Link für ${res.data.email} (60 Min. gültig):`, url);
      }
    } catch (err) {
      showToast(err.message, "error");
    }
  },

  downloadCalendarIcs(bookingId) {
    const b = state.customerBookings.find((item) => item.id === bookingId);
    if (!b || !b.deals?.appointment_time) return;
    const code = displayBookingCode(b);
    const start = new Date(b.deals.appointment_time);
    const end = new Date(start.getTime() + Number(b.deals.duration_min || 60) * 60000);
    const toIcs = (d) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//LAST CALL//Beauty Booking//DE",
      "BEGIN:VEVENT",
      `UID:${b.id}@lastcall`,
      `DTSTAMP:${toIcs(new Date())}`,
      `DTSTART:${toIcs(start)}`,
      `DTEND:${toIcs(end)}`,
      `SUMMARY:LAST CALL – ${b.deals.title}`,
      `LOCATION:${b.studios?.studio_name || ""}, ${b.studios?.address || ""}, ${b.studios?.city || ""}`,
      `DESCRIPTION:Buchungscode ${code} | Bezahlung vor Ort: ${formatEuro(b.price_eur)}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `LASTCALL-${code}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  },

  exportStudioBookingsCsv() {
    if (state.studioBookings.length === 0) {
      showToast("Noch keine Buchungen für den Export vorhanden.", "info");
      return;
    }
    const header = ["Buchungscode", "Datum", "Behandlung", "Kundin", "E-Mail", "Telefon", "Typ", "Satz (%)", "Preis (EUR)", "Provision (EUR)", "Status"];
    const rows = state.studioBookings.map((b) => [
      displayBookingCode(b),
      b.deals?.appointment_time ? formatDateTime(b.deals.appointment_time) : "",
      b.deals?.title || "",
      b.customer_name,
      b.customer_email,
      b.customer_phone,
      b.booking_type,
      b.commission_rate,
      b.price_eur,
      b.commission_eur,
      b.status,
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";"))
      .join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `LASTCALL-Abrechnung-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV-Abrechnung heruntergeladen!", "success");
  },

  async refreshAll() {
    const jobs = [loadPublicDeals(), loadPublicStudios()];
    if (state.user) {
      jobs.push(loadCustomerBookings());
      if (state.user.role === "studio" || state.user.role === "admin") jobs.push(loadStudioData());
      if (state.user.role === "admin") jobs.push(loadAdminData());
    }
    await Promise.all(jobs);
  },

  openLegal(type) {
    const title = document.getElementById("legalTitle");
    const content = document.getElementById("legalContent");

    if (type === "impressum") {
      title.textContent = "Impressum (Vorlage – vor Start ergänzen)";
      content.innerHTML = `
        <p><strong>LAST CALL</strong> – Online-Vermittlungsplattform für Beauty-Termine.</p>
        <p><strong>Unternehmensform:</strong> [Einzelunternehmen / GmbH nach WKO-Gewerbeanmeldung]<br />
        <strong>Inhaber / Vertretung:</strong> [Vollständiger Name]<br />
        <strong>Anschrift:</strong> [Straße, PLZ, Ort, Österreich]<br />
        <strong>Kontakt:</strong> [E-Mail &amp; Telefonnummer]<br />
        <strong>Gewerbebehörde / WKO-Mitgliedschaft / UID:</strong> [Nach Anmeldung ergänzen]</p>
        <p><em>Hinweis: Vor dem gewerblichen Start bitte anhand der WKO-Impressumsvorgaben vervollständigen.</em></p>
      `;
    } else if (type === "datenschutz") {
      title.textContent = "Datenschutzerklärung / DSGVO (Vorlage)";
      content.innerHTML = `
        <p><strong>Zweck der Verarbeitung:</strong> Wir verarbeiten Name, E-Mail-Adresse, Telefonnummer und Buchungsdaten ausschließlich zur Bereitstellung von Benutzerkonten und zur Vermittlung von Terminen zwischen Kundinnen und Studios.</p>
        <p><strong>Sicherheit:</strong> Passwörter werden mit scrypt und individuellem Salt in PostgreSQL verschlüsselt. Es werden keine unnötigen Tracking-Cookies ohne Einwilligung gesetzt.</p>
        <p><strong>Betroffenenrechte:</strong> Recht auf Auskunft, Berichtigung, Löschung, Einschränkung und Beschwerde bei der Österreichischen Datenschutzbehörde.</p>
        <p><em>Hinweis: Vor dem öffentlichen Betrieb bitte Aufbewahrungsfristen, Hosting-Standort und Kontakt vollständig ergänzen.</em></p>
      `;
    } else if (type === "partnervertrag") {
      title.textContent = "LAST CALL Studio-Partnervertrag (Vorlage v1.0-AT)";
      content.innerHTML = `
        <p><strong>1. Gegenstand:</strong> LAST CALL stellt dem teilnehmenden Studio eine Online-Plattform zur Verwaltung und Vermittlung von regulären Beauty-Terminen sowie kurzfristig abgesagten Last-Call-Terminen bereit.</p>
        <p><strong>2. Provisionen (nur bei erfolgreich abgeschlossenem Termin):</strong><br />
        • <strong>5,0 %</strong> bei regulär abgeschlossenen Terminen (Stammkundinnen)<br />
        • <strong>10,0 %</strong> bei neuen Kundinnen über LAST CALL<br />
        • <strong>10,1 %</strong> bei kurzfristig abgesagten Terminen, die LAST CALL neu vermittelt</p>
        <p><strong>3. Abrechnung &amp; Bezahlung:</strong> Kundinnen zahlen vor Ort im Studio. Die Provisionen werden im Studio-Portal dokumentiert (inkl. CSV-Export) und gemäß vereinbartem Turnus abgerechnet.</p>
        <p><strong>4. Verantwortung &amp; Qualität:</strong> Vertragspartner der Kundin für Durchführung, Hygiene, Qualität und Reklamationen der Behandlung ist ausschließlich das jeweilige Studio.</p>
        <p><strong>5. Stornierung &amp; No-Show:</strong> Das Studio hinterlegt seine kostenlose Stornofrist im Profil und kennzeichnet durchgeführte bzw. nicht wahrgenommene Termine wahrheitsgemäß im Portal.</p>
        <p><em>Hinweis: Vor der ersten gewerblichen Abrechnung rechtlich (z. B. über WKO / Rechtsberatung) final prüfen lassen.</em></p>
      `;
    } else {
      title.textContent = "AGB, Storno & Rücktrittsrecht (Vorlage)";
      content.innerHTML = `
        <p><strong>Vertragspartner:</strong> LAST CALL vermittelt freie Termine. Der Behandlungsvertrag kommt direkt zwischen der Kundin und dem gebuchten Beauty-Studio zustande. Die Bezahlung erfolgt vor Ort im Studio.</p>
        <p><strong>Stornierung:</strong> Offene Termine können innerhalb der beim Studio angegebenen Frist kostenlos unter „Meine Termine“ storniert werden. Der Termin wird dadurch automatisch wieder freigegeben.</p>
        <p><strong>Hinweis zum Rücktrittsrecht (FAGG / Österreich):</strong> Online gebuchte Dienstleistungen können dem gesetzlichen Rücktrittsrecht unterliegen. Vor dem kommerziellen Start sind die konkreten Widerrufs- und Stornobelehrungen für Beauty-Termine rechtlich final festzulegen.</p>
      `;
    }

    document.getElementById("legalModal").classList.add("open");
  },
};
