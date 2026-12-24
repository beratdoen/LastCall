/* ==========================================================================
   LAST CALL v2.0 – Neon Live-DB, Supabase-Auth, Gemini & Studio-Portal
   ========================================================================== */

const SUPABASE_URL = "https://ofpdadjdznnyfynjwkzx.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_2urIsohnljLQdtPHikZqmQ_IkxNvSvu";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const FAVORITES_KEY = "lastcall_favorites_v2";

async function apiFetch(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };

  if (options.auth !== false) {
    const { data } = await db.auth.getSession();
    if (data.session?.access_token) {
      headers.Authorization = `Bearer ${data.session.access_token}`;
    }
  }

  const response = await fetch(`/api/${path}`, { ...options, headers });
  const result = await response.json().catch(() => ({ error: "Serverantwort ist ungültig." }));
  if (!response.ok) {
    throw new Error(result.error || "Die Aktion konnte nicht ausgeführt werden.");
  }
  return result;
}

function loadSavedFavorites() {
  try {
    return JSON.parse(localStorage.getItem(FAVORITES_KEY) || "[]");
  } catch {
    return [];
  }
}

function futureIso(hoursFromNow) {
  const d = new Date(Date.now() + hoursFromNow * 3600 * 1000);
  d.setMinutes(Math.round(d.getMinutes() / 15) * 15, 0, 0);
  return d.toISOString();
}

// Realistische Vorschau-Termine (werden angezeigt, solange noch keine echten Termine in Supabase liegen)
function buildShowcaseDeals() {
  return [
    {
      id: "demo-1",
      isDemo: true,
      category: "Nägel",
      title: "Gel-Nägel Auffüllen inkl. Shellac & Pflege",
      description: "Kurzfristig abgesagter Nachmittags-Slot. Freie Farbwahl aus über 90 Bordeaux-, Nude- und Trendtönen.",
      appointment_time: futureIso(2.5),
      duration_min: 60,
      old_price: 59,
      new_price: 39,
      is_last_minute: true,
      status: "frei",
      studios: {
        studio_name: "Velvet Nails Lounge",
        city: "Wien 1010",
        address: "Graben 14, Stiege 2",
        phone: "+43 660 112 34 56",
        instagram: "@velvetnails.wien",
        description: "Modernes Nagelstudio im Herzen Wiens mit Fokus auf präzise Russian Manicure und langlebiges Gel.",
      },
    },
    {
      id: "demo-2",
      isDemo: true,
      category: "Wimpern",
      title: "Lash Lifting + Färben + Keratin-Boost",
      description: "Natürlicher Schwung für 6 bis 8 Wochen – perfekt ohne Wimpernzange.",
      appointment_time: futureIso(4),
      duration_min: 50,
      old_price: 68,
      new_price: 45,
      is_last_minute: true,
      status: "frei",
      studios: {
        studio_name: "Glow & Lashes Atelier",
        city: "Wien 1070",
        address: "Neubaugasse 32",
        phone: "+43 664 556 78 90",
        instagram: "@glowlashes.1070",
        description: "Spezialisiert auf sanftes Lash Lifting, Brow Lamination und feine 1:1 Wimpernverlängerung.",
      },
    },
    {
      id: "demo-3",
      isDemo: true,
      category: "Hautpflege",
      title: "Hydra-Glow Tiefenreinigung & Hyaluron-Maske",
      description: "Intensive Ausreinigung, sanftes Enzympeeling und sofortiger Glow-Effekt ohne Rötungen.",
      appointment_time: futureIso(22),
      duration_min: 75,
      old_price: 98,
      new_price: 69,
      is_last_minute: true,
      status: "frei",
      studios: {
        studio_name: "Bordeaux Skin Clinic",
        city: "Wr. Neustadt",
        address: "Hauptplatz 8",
        phone: "+43 676 334 12 09",
        instagram: "@bordeauxskin.at",
        description: "Apparative Kosmetik und individuelle Hautpflege-Konzepte in entspannter Boutique-Atmosphäre.",
      },
    },
    {
      id: "demo-4",
      isDemo: true,
      category: "Beauty",
      title: "Brow Lifting + Formen & Färben",
      description: "Perfekt definierte Augenbrauen in 40 Minuten – inkl. pflegendem Serum.",
      appointment_time: futureIso(6),
      duration_min: 40,
      old_price: 48,
      new_price: 32,
      is_last_minute: true,
      status: "frei",
      studios: {
        studio_name: "Studio Rosé Beauty",
        city: "Wien 1060",
        address: "Mariahilfer Straße 61",
        phone: "+43 660 889 45 12",
        instagram: "@studiorose.wien",
        description: "Boutique-Studio für Augenbrauen, Make-up und kleine Beauty-Auszeiten mitten auf der Mahü.",
      },
    },
    {
      id: "demo-5",
      isDemo: true,
      category: "Nägel",
      title: "Spa-Pediküre mit Shellac & Fußmassage",
      description: "Pflegebad, gründliche Hornhautentfernung, Lackierung nach Wunsch und entspannende Massage.",
      appointment_time: futureIso(27),
      duration_min: 60,
      old_price: 64,
      new_price: 49,
      is_last_minute: false,
      status: "frei",
      studios: {
        studio_name: "Chérie Nails & Spa",
        city: "Mödling",
        address: "Hauptstraße 24",
        phone: "+43 650 741 22 18",
        instagram: "@cherienails.moedling",
        description: "Hygienisches Wohlfühlstudio für Maniküre, Pediküre und Wellness-Behandlungen.",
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
        studio_name: "Maison Belleza",
        city: "Wien 1030",
        address: "Landstraßer Hauptstraße 48",
        phone: "+43 664 210 98 33",
        instagram: "@maisonbelleza.vienna",
        description: "Zertifizierte Lash-Artists mit Fokus auf schonende Applikation und maximale Haltbarkeit.",
      },
    },
  ];
}

const state = {
  user: null,
  profile: null,
  studio: null,
  liveDeals: [],
  showcaseDeals: buildShowcaseDeals(),
  showShowcaseOverlay: false,
  customerBookings: [],
  customerBookingsError: "",
  studioDeals: [],
  studioBookings: [],
  studioDataError: "",
  favorites: loadSavedFavorites(),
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
  const date = new Date(iso);
  return date.toLocaleString("de-AT", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }) + " Uhr";
}

function formatCountdown(iso) {
  const diffMs = new Date(iso).getTime() - Date.now();
  if (diffMs <= 0) return "Bald / abgelaufen";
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

function shortBookingCode(id) {
  return "LC-" + String(id || "0000").replace(/-/g, "").slice(0, 6).toUpperCase();
}

function showToast(message, type = "info") {
  const container = document.getElementById("toastContainer");
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4500);
}

function getActiveDealSource() {
  if (state.liveDeals.length > 0 && !state.showShowcaseOverlay) {
    return state.liveDeals;
  }
  if (state.liveDeals.length > 0 && state.showShowcaseOverlay) {
    return [...state.liveDeals, ...state.showcaseDeals];
  }
  return state.showcaseDeals;
}

/* --- Initialisierung --- */
document.addEventListener("DOMContentLoaded", async () => {
  bindUIEvents();
  updateFavoritesBadge();
  updateCommissionCalculator();

  // Standardzeit im Studio-Formular auf +3 Stunden vorbelegen
  const dealTimeInput = document.getElementById("dealTime");
  if (dealTimeInput) {
    dealTimeInput.value = toDatetimeLocalValue(futureIso(3));
  }

  const { data } = await db.auth.getSession();
  await handleSessionChange(data.session);

  db.auth.onAuthStateChange(async (_event, session) => {
    await handleSessionChange(session);
  });

  await loadPublicDeals();

  // Live-Countdowns jede Minute aktualisieren
  setInterval(() => {
    renderDeals();
  }, 60000);
});

function bindUIEvents() {
  document.getElementById("menuToggle").addEventListener("click", () => {
    document.getElementById("navLinks").classList.toggle("open");
  });

  document.querySelectorAll(".nav-links a").forEach((a) => {
    a.addEventListener("click", () => {
      document.getElementById("navLinks").classList.remove("open");
    });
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
    const query = document.getElementById("searchInput").value.trim();
    if (!query) {
      showToast("Beschreibe zuerst, welchen Beauty-Termin du suchst.", "info");
      return;
    }

    const button = document.getElementById("aiSearchBtn");
    button.disabled = true;
    button.textContent = "KI denkt...";
    try {
      const result = await apiFetch("gemini/search", {
        auth: false,
        method: "POST",
        body: JSON.stringify({ query }),
      });
      if (result.category) {
        state.activeFilter = result.category;
        document.querySelectorAll(".filter-pill").forEach((pill) => {
          pill.classList.toggle("active", pill.dataset.filter === result.category);
        });
      }
      if (result.time) {
        state.timeFilter = result.time;
        document.getElementById("timeFilterSelect").value = result.time;
      }
      state.searchQuery = String(result.keyword || query).toLowerCase();
      document.getElementById("searchInput").value = result.keyword || query;
      renderDeals();
      showToast("KI-Suche angewendet.", "success");
    } catch (error) {
      showToast(error.message, "error");
    } finally {
      button.disabled = false;
      button.textContent = "KI-Suche";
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

  // Live-Vorschau beim Tippen im Studio-Profil
  ["profStudioName", "profCategory", "profCity", "profAddress", "profPhone", "profInstagram", "profDesc"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("input", renderStudioProfilePreview);
  });

  // Provisions-Rechner
  document.getElementById("calcPrice").addEventListener("input", updateCommissionCalculator);
  document.getElementById("calcType").addEventListener("change", updateCommissionCalculator);

  // Formulare
  document.getElementById("loginForm").addEventListener("submit", handleLogin);
  document.getElementById("registerForm").addEventListener("submit", handleRegister);
  document.getElementById("resetForm").addEventListener("submit", handlePasswordReset);
  document.getElementById("bookingForm").addEventListener("submit", handleBookingSubmit);
  document.getElementById("studioProfileForm").addEventListener("submit", handleSaveStudioProfile);
  document.getElementById("createDealForm").addEventListener("submit", handleSaveDeal);

  // Modals schließen bei Klick auf Hintergrund oder ESC
  document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) LC.closeModals();
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") LC.closeModals();
  });
}

/* --- Provisions-Rechner --- */
function updateCommissionCalculator() {
  const price = Math.max(0, Number(document.getElementById("calcPrice").value || 0));
  const rate = Number(document.getElementById("calcType").value || 10.1);
  const commission = (price * rate) / 100;
  const studioGets = price - commission;

  document.getElementById("calcStudioGets").textContent = formatEuro(studioGets);
  document.getElementById("calcLastCallGets").textContent = formatEuro(commission);
  document.getElementById("calcRateLabel").textContent = `Provision (${String(rate).replace(".", ",")} %)`;
}

/* --- Auth & Session --- */
async function handleSessionChange(session) {
  state.user = session?.user || null;
  state.profile = null;
  state.studio = null;

  if (state.user) {
    try {
      const profileResult = await apiFetch("profiles/me");
      state.profile = profileResult.data;
    } catch (error) {
      showToast(`Profil konnte nicht aus Neon geladen werden: ${error.message}`, "error");
      state.profile = {
        id: state.user.id,
        full_name: state.user.user_metadata?.full_name || state.user.email,
        email: state.user.email,
        phone: state.user.user_metadata?.phone || "",
        role: state.user.user_metadata?.role || "customer",
      };
    }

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
      <button type="button" class="btn btn-ghost btn-sm" onclick="LC.openAuthModal('login')">Einloggen</button>
      <button type="button" class="btn btn-primary btn-sm" onclick="LC.openAuthModal('register')">Registrieren</button>
    `;
    navCustomer.classList.add("hidden");
    navStudio.classList.add("hidden");
    customerSec.classList.add("hidden");
    studioSec.classList.add("hidden");
    if (partnerCta) partnerCta.classList.remove("hidden");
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
  if (partnerCta) partnerCta.classList.toggle("hidden", isStudio);
}

async function handleRegister(e) {
  e.preventDefault();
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
  showToast("Account erstellt! Klicke jetzt auf den Bestätigungslink in deiner E-Mail.", "success");
}

async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;

  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) {
    showToast("Login fehlgeschlagen: " + error.message, "error");
    return;
  }

  e.target.reset();
  LC.closeModals();
  showToast("Willkommen zurück bei LAST CALL!", "success");
}

async function handlePasswordReset(e) {
  e.preventDefault();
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
  showToast("Falls die E-Mail registriert ist, wurde ein Reset-Link gesendet.", "success");
}

/* --- Öffentliche Termine laden & rendern --- */
async function loadPublicDeals() {
  try {
    const result = await apiFetch("deals", { auth: false });
    state.liveDeals = result.data || [];
  } catch (error) {
    showToast("Live-Datenbank nicht erreichbar – zeige Vorschau-Termine.", "info");
    state.liveDeals = [];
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

function updateHeroStats() {
  const source = getActiveDealSource();
  document.getElementById("statDealsCount").textContent = source.length;

  const uniqueStudios = new Set(source.map((d) => d.studios?.studio_name).filter(Boolean));
  document.getElementById("statStudiosCount").textContent = uniqueStudios.size;

  const discounts = source
    .filter((d) => Number(d.old_price) > Number(d.new_price))
    .map((d) => Math.round((1 - d.new_price / d.old_price) * 100));

  const avg = discounts.length
    ? Math.round(discounts.reduce((a, b) => a + b, 0) / discounts.length)
    : 0;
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
  const grid = document.getElementById("dealsGrid");
  const empty = document.getElementById("dealsEmpty");
  const meta = document.getElementById("resultsMeta");
  const source = getActiveDealSource();

  let list = source.filter((d) => {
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
  });

  list.sort((a, b) => {
    if (state.sortBy === "price-asc") return Number(a.new_price) - Number(b.new_price);
    if (state.sortBy === "discount") {
      const da = a.old_price > 0 ? 1 - a.new_price / a.old_price : 0;
      const dbv = b.old_price > 0 ? 1 - b.new_price / b.old_price : 0;
      return dbv - da;
    }
    return new Date(a.appointment_time) - new Date(b.appointment_time);
  });

  const modeLabel = state.liveDeals.length === 0
    ? "Beispiel-Vorschau"
    : state.showShowcaseOverlay
      ? "Live + Beispiele"
      : "Live aus Neon";

  meta.textContent = `${list.length} von ${source.length} Terminen angezeigt (${modeLabel})${state.onlyFavorites ? " · Merkliste aktiv" : ""}`;

  if (list.length === 0) {
    grid.innerHTML = "";
    empty.classList.remove("hidden");
    return;
  }

  empty.classList.add("hidden");
  grid.innerHTML = list.map((deal) => {
    const discount = deal.old_price > deal.new_price
      ? Math.round((1 - deal.new_price / deal.old_price) * 100)
      : 0;
    const savedEur = Math.max(0, Number(deal.old_price) - Number(deal.new_price));
    const isFav = state.favorites.includes(deal.id);
    const studioName = escapeHtml(deal.studios?.studio_name || "Partner-Studio");
    const studioCity = escapeHtml(deal.studios?.city || "");

    return `
      <article class="deal-card">
        <div class="deal-banner ${categoryCssClass(deal.category)}">
          <div class="banner-badges">
            <span class="badge-cat">${escapeHtml(deal.category)}</span>
            ${discount > 0 ? `<span class="badge-discount">-${discount}% LAST CALL</span>` : ""}
            ${deal.isDemo ? `<span class="badge-demo">Vorschau</span>` : ""}
          </div>
          <button
            type="button"
            class="fav-card-btn ${isFav ? "saved" : ""}"
            title="Merken"
            onclick="LC.toggleFavorite('${deal.id}')"
          >${isFav ? "♥" : "♡"}</button>
        </div>

        <div class="deal-body">
          <h3>${escapeHtml(deal.title)}</h3>
          <div class="deal-studio-line">
            <span>📍 ${studioName}${studioCity ? ` · ${studioCity}` : ""}</span>
            <span>· ⏱ ${Number(deal.duration_min || 60)} Min.</span>
          </div>
          ${deal.description ? `<p class="deal-desc">${escapeHtml(deal.description)}</p>` : ""}

          <div class="deal-time-box">
            <span class="deal-time-main">${formatDateTime(deal.appointment_time)}</span>
            <span class="deal-countdown">${formatCountdown(deal.appointment_time)}</span>
          </div>
        </div>

        <div class="deal-footer">
          <div class="price-block">
            <div class="price-top">
              ${Number(deal.old_price) > Number(deal.new_price) ? `<span class="price-old">${formatEuro(deal.old_price)}</span>` : ""}
              <span class="price-new">${formatEuro(deal.new_price)}</span>
            </div>
            ${savedEur > 0 ? `<span class="price-save">Du sparst ${formatEuro(savedEur)}</span>` : ""}
          </div>

          <div class="card-cta-group">
            <button type="button" class="btn btn-outline btn-sm" onclick="LC.openDetailModal('${deal.id}')">Details</button>
            <button type="button" class="btn btn-primary btn-sm" onclick="LC.openBookingModal('${deal.id}')">Buchen</button>
          </div>
        </div>
      </article>
    `;
  }).join("");
}

function updateFavoritesBadge() {
  document.getElementById("favCountBadge").textContent = state.favorites.length;
  document.getElementById("onlyFavBtn").classList.toggle("active", state.onlyFavorites);
}

/* --- Buchungen durchführen & anzeigen --- */
async function handleBookingSubmit(e) {
  e.preventDefault();
  if (!state.selectedDeal) return;

  // Falls Beispiel-Termin gebucht wird (lokaler Test)
  if (state.selectedDeal.isDemo) {
    state.showcaseDeals = state.showcaseDeals.filter((d) => d.id !== state.selectedDeal.id);
    LC.closeModals();
    renderDeals();
    updateHeroStats();
    showToast("Vorschau-Termin erfolgreich probeweise gebucht! Registriere ein Studio für echte Live-Buchungen.", "success");
    return;
  }

  const name = document.getElementById("bookName").value.trim();
  const email = document.getElementById("bookEmail").value.trim();
  const phone = document.getElementById("bookPhone").value.trim();

  try {
    await apiFetch("bookings", {
      method: "POST",
      body: JSON.stringify({
        deal_id: state.selectedDeal.id,
        name,
        email,
        phone,
      }),
    });
  } catch (error) {
    showToast("Buchung nicht möglich: " + error.message, "error");
    return;
  }

  LC.closeModals();
  showToast("Termin verbindlich reserviert! Alle Details findest du unter „Meine Buchungen“.", "success");
  await LC.refreshAll();
}

async function loadCustomerBookings() {
  if (!state.user) return;
  state.customerBookingsError = "";
  try {
    const result = await apiFetch("customer/bookings");
    state.customerBookings = result.data || [];
  } catch (error) {
    state.customerBookings = [];
    state.customerBookingsError = error.message;
  }
  renderCustomerBookings();
}

function renderCustomerBookings() {
  const list = document.getElementById("customerBookingsList");
  if (state.customerBookingsError) {
    list.innerHTML = `<div class="empty-state"><p>Buchungen konnten nicht geladen werden: ${escapeHtml(state.customerBookingsError)}</p><button type="button" class="btn btn-outline btn-sm" onclick="LC.refreshAll()">Erneut versuchen</button></div>`;
    return;
  }
  if (state.customerBookings.length === 0) {
    list.innerHTML = `<div class="empty-state"><p>Du hast noch keine Beauty-Termine gebucht. Stöbere oben durch die freien Slots!</p></div>`;
    return;
  }

  list.innerHTML = state.customerBookings.map((b) => `
    <div class="list-row">
      <div class="list-row-info">
        <strong>
          ${escapeHtml(b.deals?.title || "Beauty-Termin")} · ${formatEuro(b.price_eur)}
          <span class="booking-code">${shortBookingCode(b.id)}</span>
        </strong>
        <span>📍 ${escapeHtml(b.studios?.studio_name || "")} · ${escapeHtml(b.studios?.address || "")}, ${escapeHtml(b.studios?.city || "")}</span>
        <span>🗓 ${b.deals?.appointment_time ? formatDateTime(b.deals.appointment_time) : "-"} · Bezahlung vor Ort im Studio</span>
      </div>
      <div class="list-row-actions">
        <span class="status-badge status-${escapeHtml(b.status)}">${escapeHtml(b.status)}</span>
        ${b.deals?.appointment_time ? `<button type="button" class="btn btn-outline btn-sm" onclick="LC.downloadCalendarIcs('${b.id}')">📅 Kalender</button>` : ""}
        ${b.status === "gebucht" ? `<button type="button" class="btn btn-danger btn-sm" onclick="LC.cancelBooking('${b.id}')">Stornieren</button>` : ""}
      </div>
    </div>
  `).join("");
}

/* --- Studio-Portal --- */
async function loadStudioData() {
  if (!state.user) return;

  let studio = null;
  try {
    const result = await apiFetch("studios/me");
    studio = result.data;
  } catch (error) {
    state.studioDataError = error.message;
    showToast(`Studio-Daten konnten nicht geladen werden: ${error.message}`, "error");
    return;
  }
  state.studioDataError = "";
  state.studio = studio;
  const alertEl = document.getElementById("studioMissingProfileAlert");
  const submitBtn = document.getElementById("dealSubmitBtn");

  if (!state.studio) {
    alertEl.classList.remove("hidden");
    submitBtn.disabled = true;
    state.studioDeals = [];
    state.studioBookings = [];
    renderStudioDashboard();
    renderStudioProfilePreview();
    return;
  }

  alertEl.classList.add("hidden");
  submitBtn.disabled = false;

  document.getElementById("profStudioName").value = state.studio.studio_name || "";
  document.getElementById("profCategory").value = state.studio.category || "Nägel";
  document.getElementById("profCity").value = state.studio.city || "";
  document.getElementById("profAddress").value = state.studio.address || "";
  document.getElementById("profPhone").value = state.studio.phone || "";
  document.getElementById("profInstagram").value = state.studio.instagram || "";
  document.getElementById("profDesc").value = state.studio.description || "";
  renderStudioProfilePreview();

  try {
    const [dealsResult, bookingsResult] = await Promise.all([
      apiFetch("studio/deals"),
      apiFetch("studio/bookings"),
    ]);
    state.studioDeals = dealsResult.data || [];
    state.studioBookings = bookingsResult.data || [];
  } catch (error) {
    state.studioDeals = [];
    state.studioBookings = [];
    state.studioDataError = error.message;
    showToast(`Studio-Daten konnten nicht geladen werden: ${error.message}`, "error");
  }
  renderStudioDashboard();
}

function renderStudioProfilePreview() {
  const box = document.getElementById("studioPreviewBox");
  if (!box) return;
  const name = escapeHtml(document.getElementById("profStudioName").value.trim() || "Dein Studio-Name");
  const cat = escapeHtml(document.getElementById("profCategory").value || "Nägel");
  const city = escapeHtml(document.getElementById("profCity").value.trim() || "Stadt / Bezirk");
  const address = escapeHtml(document.getElementById("profAddress").value.trim() || "Straße & Nummer");
  const ig = escapeHtml(document.getElementById("profInstagram").value.trim());
  const desc = escapeHtml(document.getElementById("profDesc").value.trim() || "Hier erscheint deine Studio-Beschreibung für Kunden.");

  box.innerHTML = `
    <span class="badge-cat" style="background:var(--rose-100);color:var(--bordeaux-700);">${cat}</span>
    <h4 class="preview-title">${name}</h4>
    <div class="preview-meta">📍 ${address}, ${city}${ig ? ` · ${ig}` : ""}</div>
    <p style="font-size:0.88rem;color:var(--muted);">${desc}</p>
  `;
}

function renderStudioDashboard() {
  const deals = state.studioDeals;
  const bookings = state.studioBookings;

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
  dealsList.innerHTML = state.studioDataError
    ? `<div class="empty-state"><p>Studio-Daten konnten nicht geladen werden: ${escapeHtml(state.studioDataError)}</p><button type="button" class="btn btn-outline btn-sm" onclick="LC.refreshAll()">Erneut versuchen</button></div>`
    : deals.length === 0
    ? `<div class="empty-state"><p>Noch keine Termine angelegt. Nutze oben eine Schnellvorlage oder lade 3 Beispiel-Termine in deine Datenbank.</p></div>`
    : deals.map((d) => `
      <div class="list-row">
        <div class="list-row-info">
          <strong>${escapeHtml(d.title)} · ${formatEuro(d.new_price)} <small style="text-decoration:line-through;color:var(--muted);font-weight:500;">${formatEuro(d.old_price)}</small></strong>
          <span>${escapeHtml(d.category)} · ${formatDateTime(d.appointment_time)} · ${Number(d.duration_min || 60)} Min. · ${d.is_last_minute ? "Last-Minute (10,1 %)" : "Standard / Neukunde"}</span>
        </div>
        <div class="list-row-actions">
          <span class="status-badge status-${escapeHtml(d.status)}">${escapeHtml(d.status)}</span>
          ${d.status === "frei" ? `
            <button type="button" class="btn btn-outline btn-sm" onclick="LC.editDeal('${d.id}')">Bearbeiten</button>
            <button type="button" class="btn btn-ghost btn-sm" onclick="LC.duplicateDeal('${d.id}')">Kopieren</button>
            <button type="button" class="btn btn-danger btn-sm" onclick="LC.deleteDeal('${d.id}')">Löschen</button>
          ` : ""}
        </div>
      </div>
    `).join("");

  const bookingsList = document.getElementById("studioBookingsList");
  bookingsList.innerHTML = state.studioDataError
    ? `<div class="empty-state"><p>Buchungen konnten nicht geladen werden.</p></div>`
    : bookings.length === 0
    ? `<div class="empty-state"><p>Noch keine Kundenbuchungen eingegangen.</p></div>`
    : bookings.map((b) => `
      <div class="list-row">
        <div class="list-row-info">
          <strong>
            ${escapeHtml(b.deals?.title || "Termin")} – ${escapeHtml(b.customer_name)}
            <span class="booking-code">${shortBookingCode(b.id)}</span>
          </strong>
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
  if (!state.user) return;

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

  try {
    await apiFetch("studios", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  } catch (error) {
    showToast("Speichern fehlgeschlagen: " + error.message, "error");
    return;
  }

  showToast("Studio-Profil gespeichert! Du kannst jetzt Termine veröffentlichen.", "success");
  await LC.refreshAll();
}

async function handleSaveDeal(e) {
  e.preventDefault();
  if (!state.studio) {
    showToast("Bitte zuerst dein Studio-Profil ausfüllen.", "error");
    return;
  }

  const editId = document.getElementById("dealEditId").value;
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
  };

  try {
    await apiFetch("deals", {
      method: editId ? "PUT" : "POST",
      body: JSON.stringify(editId ? { ...payload, id: editId } : payload),
    });
  } catch (error) {
    showToast("Termin konnte nicht gespeichert werden: " + error.message, "error");
    return;
  }

  LC.cancelEditDeal();
  showToast(editId ? "Termin aktualisiert!" : "Termin ist jetzt live sichtbar!", "success");
  await LC.refreshAll();
}

/* --- Öffentliche Aktionen (window.LC) --- */
window.LC = {
  quickSelectCategory(cat) {
    state.activeFilter = cat;
    state.onlyFavorites = false;
    updateFavoritesBadge();
    document.querySelectorAll(".filter-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.filter === cat);
    });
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
    document.querySelectorAll(".filter-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.filter === "Alle");
    });

    updateFavoritesBadge();
    renderDeals();
  },

  toggleFavorite(dealId) {
    if (state.favorites.includes(dealId)) {
      state.favorites = state.favorites.filter((id) => id !== dealId);
      showToast("Von der Merkliste entfernt.", "info");
    } else {
      state.favorites.push(dealId);
      showToast("Termin auf deiner Merkliste gespeichert ♥", "success");
    }
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(state.favorites));
    updateFavoritesBadge();
    renderDeals();
  },

  toggleFavoritesFilter() {
    state.onlyFavorites = !state.onlyFavorites;
    updateFavoritesBadge();
    renderDeals();
    document.getElementById("termine").scrollIntoView({ behavior: "smooth" });
  },

  toggleShowcaseMode() {
    state.showShowcaseOverlay = !state.showShowcaseOverlay;
    const toggleBtn = document.getElementById("toggleShowcaseBtn");
    toggleBtn.textContent = state.showShowcaseOverlay ? "Beispiele ausblenden" : "Beispiele mit anzeigen";
    renderDeals();
    updateHeroStats();
  },

  switchStudioTab(target) {
    document.querySelectorAll("[data-studio-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.studioTab === target);
    });
    document.getElementById("studioTabDeals").classList.toggle("hidden", target !== "deals");
    document.getElementById("studioTabBookings").classList.toggle("hidden", target !== "bookings");
    document.getElementById("studioTabProfile").classList.toggle("hidden", target !== "profile");
  },

  applyDealTemplate(type) {
    const presets = {
      nails: { cat: "Nägel", title: "Gel-Nägel Auffüllen inkl. Farbe", dur: 60, oldP: 59, newP: 39, desc: "Kurzfristig abgesagter Termin, freie Farbwahl inklusive." },
      lashes: { cat: "Wimpern", title: "Lash Lifting + Färben + Keratin", dur: 50, oldP: 68, newP: 45, desc: "Natürlicher Schwung für bis zu 8 Wochen." },
      skin: { cat: "Hautpflege", title: "Hydra-Glow Gesichtsbehandlung", dur: 75, oldP: 95, newP: 69, desc: "Tiefenreinigung, sanftes Peeling & Hyaluron-Pflege." },
      brows: { cat: "Beauty", title: "Brow Lifting + Formen & Färben", dur: 40, oldP: 48, newP: 32, desc: "Definierte, gepflegte Augenbrauen in 40 Minuten." },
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
    showToast("Vorlage übernommen – prüfe Uhrzeit und klicke auf Veröffentlichen.", "info");
  },

  async seedDemoDealsToDatabase() {
    if (!state.studio) {
      showToast("Bitte lege zuerst dein Studio-Profil an.", "error");
      return;
    }

    try {
      await apiFetch("deals/seed", { method: "POST", body: "{}" });
    } catch (error) {
      showToast("Fehler beim Einfügen: " + error.message, "error");
      return;
    }

    showToast("3 echte Termine wurden in deiner Datenbank angelegt!", "success");
    await LC.refreshAll();
  },

  editDeal(dealId) {
    const deal = state.studioDeals.find((d) => d.id === dealId);
    if (!deal) return;

    document.getElementById("dealEditId").value = deal.id;
    document.getElementById("dealCategory").value = deal.category;
    document.getElementById("dealTitle").value = deal.title;
    document.getElementById("dealTime").value = toDatetimeLocalValue(deal.appointment_time);
    document.getElementById("dealDuration").value = deal.duration_min || 60;
    document.getElementById("dealOldPrice").value = deal.old_price;
    document.getElementById("dealNewPrice").value = deal.new_price;
    document.getElementById("dealDesc").value = deal.description || "";
    document.getElementById("dealLastMinute").checked = Boolean(deal.is_last_minute);

    document.getElementById("dealFormTitle").textContent = "Termin bearbeiten";
    document.getElementById("dealSubmitBtn").textContent = "Änderungen speichern";
    document.getElementById("cancelEditDealBtn").classList.remove("hidden");
    document.getElementById("createDealForm").scrollIntoView({ behavior: "smooth" });
  },

  cancelEditDeal() {
    document.getElementById("createDealForm").reset();
    document.getElementById("dealEditId").value = "";
    document.getElementById("dealTime").value = toDatetimeLocalValue(futureIso(3));
    document.getElementById("dealFormTitle").textContent = "Neuen Termin oder Last-Minute-Deal veröffentlichen";
    document.getElementById("dealSubmitBtn").textContent = "Termin sofort live schalten";
    document.getElementById("cancelEditDealBtn").classList.add("hidden");
  },

  async duplicateDeal(dealId) {
    const deal = state.studioDeals.find((d) => d.id === dealId);
    if (!deal || !state.studio) return;

    const nextDayIso = new Date(new Date(deal.appointment_time).getTime() + 86400000).toISOString();
    try {
      await apiFetch("deals", {
        method: "POST",
        body: JSON.stringify({
      category: deal.category,
      title: deal.title,
      description: deal.description,
      appointment_time: nextDayIso,
      duration_min: deal.duration_min,
      old_price: deal.old_price,
      new_price: deal.new_price,
      is_last_minute: deal.is_last_minute,
        }),
      });
    } catch (error) {
      showToast("Kopieren fehlgeschlagen: " + error.message, "error");
      return;
    }

    showToast("Termin für den nächsten Tag kopiert!", "success");
    await LC.refreshAll();
  },

  openDetailModal(dealId) {
    const deal = getActiveDealSource().find((d) => d.id === dealId);
    if (!deal) return;

    const discount = deal.old_price > deal.new_price
      ? Math.round((1 - deal.new_price / deal.old_price) * 100)
      : 0;
    const s = deal.studios || {};

    document.getElementById("detailBody").innerHTML = `
      <span class="eyebrow">${escapeHtml(deal.category)}${discount > 0 ? ` · -${discount}% LAST CALL` : ""}</span>
      <h3 style="color:var(--bordeaux-900);font-size:1.45rem;margin-bottom:6px;">${escapeHtml(deal.title)}</h3>
      <p style="color:var(--muted);font-size:0.93rem;">${escapeHtml(deal.description || "Direkt buchbarer Beauty-Termin über LAST CALL.")}</p>

      <div class="detail-grid">
        <div class="detail-item"><small>Datum &amp; Uhrzeit</small><strong>${formatDateTime(deal.appointment_time)}</strong></div>
        <div class="detail-item"><small>Dauer</small><strong>${Number(deal.duration_min || 60)} Minuten</strong></div>
        <div class="detail-item"><small>Studio</small><strong>${escapeHtml(s.studio_name || "Partner-Studio")}</strong></div>
        <div class="detail-item"><small>Adresse</small><strong>${escapeHtml(s.address || "-")}, ${escapeHtml(s.city || "")}</strong></div>
        <div class="detail-item"><small>Preis (vor Ort zahlen)</small><strong>${formatEuro(deal.new_price)}${deal.old_price > deal.new_price ? ` (statt ${formatEuro(deal.old_price)})` : ""}</strong></div>
        <div class="detail-item"><small>Instagram / Kontakt</small><strong>${escapeHtml(s.instagram || s.phone || "Nach Buchung sichtbar")}</strong></div>
      </div>

      ${s.description ? `<p style="font-size:0.88rem;color:var(--muted);margin-bottom:10px;"><strong>Über das Studio:</strong> ${escapeHtml(s.description)}</p>` : ""}

      <div class="modal-actions">
        <button type="button" class="btn btn-outline" onclick="LC.closeModals()">Schließen</button>
        <button type="button" class="btn btn-primary" onclick="LC.closeModals(); LC.openBookingModal('${deal.id}')">Diesen Termin buchen</button>
      </div>
    `;

    document.getElementById("detailModal").classList.add("open");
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
    const deal = getActiveDealSource().find((d) => d.id === dealId);
    if (!deal) return;

    if (!deal.isDemo && !state.user) {
      showToast("Bitte erstelle zuerst einen kostenlosen Account oder logge dich ein.", "info");
      LC.openAuthModal("register", "customer");
      return;
    }

    state.selectedDeal = deal;
    document.getElementById("bookingSummary").innerHTML = `
      <strong>${escapeHtml(deal.title)}</strong>${deal.isDemo ? ` <span class="badge-demo">Vorschau-Test</span>` : ""}<br />
      ${escapeHtml(deal.studios?.studio_name || "")} · ${escapeHtml(deal.studios?.address || "")}, ${escapeHtml(deal.studios?.city || "")}<br />
      ${formatDateTime(deal.appointment_time)} (${Number(deal.duration_min || 60)} Min.) · <strong>${formatEuro(deal.new_price)}</strong> vor Ort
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
    await db.auth.signOut();
    showToast("Erfolgreich ausgeloggt.", "info");
  },

  async cancelBooking(bookingId) {
    if (!confirm("Diesen Termin wirklich stornieren?")) return;
    try {
      await apiFetch(`bookings/${bookingId}`, {
        method: "POST",
        body: JSON.stringify({ action: "cancel" }),
      });
    } catch (error) {
      showToast("Stornierung fehlgeschlagen: " + error.message, "error");
      return;
    }
    showToast("Termin storniert – der Platz ist wieder freigegeben.", "success");
    await LC.refreshAll();
  },

  async deleteDeal(dealId) {
    if (!confirm("Diesen freien Termin endgültig löschen?")) return;
    try {
      await apiFetch(`deals/${dealId}`, { method: "DELETE" });
    } catch (error) {
      showToast("Löschen fehlgeschlagen: " + error.message, "error");
      return;
    }
    showToast("Termin gelöscht.", "success");
    await LC.refreshAll();
  },

  async setBookingStatus(bookingId, status) {
    try {
      await apiFetch(`bookings/${bookingId}`, {
        method: "POST",
        body: JSON.stringify({ action: "status", status }),
      });
    } catch (error) {
      showToast("Status konnte nicht geändert werden: " + error.message, "error");
      return;
    }
    showToast(`Buchung auf „${status}“ gesetzt.`, "success");
    await LC.refreshAll();
  },

  downloadCalendarIcs(bookingId) {
    const b = state.customerBookings.find((item) => item.id === bookingId);
    if (!b || !b.deals?.appointment_time) return;

    const start = new Date(b.deals.appointment_time);
    const end = new Date(start.getTime() + Number(b.deals.duration_min || 60) * 60000);
    const toIcsDate = (d) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//LAST CALL//Beauty Booking//DE",
      "BEGIN:VEVENT",
      `UID:${b.id}@lastcall`,
      `DTSTAMP:${toIcsDate(new Date())}`,
      `DTSTART:${toIcsDate(start)}`,
      `DTEND:${toIcsDate(end)}`,
      `SUMMARY:LAST CALL – ${b.deals.title}`,
      `LOCATION:${b.studios?.studio_name || ""}, ${b.studios?.address || ""}, ${b.studios?.city || ""}`,
      `DESCRIPTION:Buchungscode ${shortBookingCode(b.id)} | Preis vor Ort: ${formatEuro(b.price_eur)}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `LASTCALL-${shortBookingCode(b.id)}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  },

  exportStudioBookingsCsv() {
    if (state.studioBookings.length === 0) {
      showToast("Noch keine Buchungen für den Export vorhanden.", "info");
      return;
    }

    const header = ["Buchungscode", "Datum", "Behandlung", "Kunde", "E-Mail", "Telefon", "Typ", "Satz (%)", "Preis (EUR)", "Provision (EUR)", "Status"];
    const rows = state.studioBookings.map((b) => [
      shortBookingCode(b.id),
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
      .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(";"))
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
      title.textContent = "Impressum – Entwurf";
      content.innerHTML = `
        <p><strong>LAST CALL</strong> ist eine geplante Online-Plattform zur Vermittlung kurzfristig verfügbarer Beauty-Termine.</p>
        <p><strong>Geplante Rechtsform:</strong> GmbH. Die Gesellschaftsgründung und Eintragung sind noch vor dem kommerziellen Plattformstart abzuschließen.</p>
        <p><strong>Rechtsträger:</strong> [Firmenname nach Gründung]<br />
        <strong>Vertretungsbefugte Person:</strong> [wird vor Veröffentlichung ergänzt]<br />
        <strong>Geschäftsanschrift:</strong> [wird vor Veröffentlichung ergänzt]<br />
        <strong>Kontakt:</strong> [geschäftliche E-Mail und Telefonnummer ergänzen]<br />
        <strong>Firmenbuch / UID / zuständige Behörde:</strong> [Angaben nach Gründung und Gewerbeanmeldung ergänzen]</p>
        <p><strong>Hinweis:</strong> Dieses Impressum ist ein Arbeitsentwurf und nicht vollständig. Vor dem öffentlichen Geschäftsbetrieb müssen die tatsächlichen Unternehmensdaten eingetragen und die Angaben rechtlich geprüft werden.</p>
      `;
    } else if (type === "datenschutz") {
      title.textContent = "Datenschutz – Entwurf";
      content.innerHTML = `
        <p>Diese Datenschutzhinweise sind ein Entwurf für die geplante Plattform LAST CALL. Verantwortliche Stelle, Kontakt und Aufbewahrungsfristen müssen vor dem Produktivstart ergänzt und rechtlich geprüft werden.</p>
        <p><strong>Geplante Datenverarbeitung:</strong> Konto- und Profildaten (Name, E-Mail-Adresse und gegebenenfalls Telefonnummer), Studioangaben sowie Termin- und Buchungsdaten zur Bereitstellung der Plattform und Abwicklung von Reservierungen.</p>
        <p><strong>Geplante technische Anbieter:</strong> Supabase Auth für die Anmeldung, Neon für die Anwendungsdatenbank und Netlify für Hosting und Server-Funktionen. Die konkreten Hosting-Regionen, Auftragsverarbeitungsverträge, Speicherfristen und etwaige Drittlandübermittlungen sind vor dem Start anhand der tatsächlich gewählten Kontoeinstellungen zu prüfen.</p>
        <p>Betroffenenrechte, zuständige Aufsichtsbehörde, Kontakt für Datenschutzanfragen und Informationen zu lokalen Speicherungen (z. B. Merkliste und Darstellungseinstellungen) müssen in der endgültigen Erklärung vollständig beschrieben werden.</p>
      `;
    } else {
      title.textContent = "AGB & Stornierung – Entwurf";
      content.innerHTML = `
        <p>Diese Nutzungsbedingungen sind noch nicht final und begründen kein verbindliches Angebot. Vermittlungsmodell, Vertragspartner, Preise und Gebühren müssen vor dem Start eindeutig festgelegt werden.</p>
        <p><strong>Geplantes Modell:</strong> LAST CALL soll freie Beauty-Termine zwischen Kund:innen und teilnehmenden Studios vermitteln. Die konkreten Buchungs-, Zahlungs-, Stornierungs- und Provisionsbedingungen sind noch zu prüfen und zu ergänzen.</p>
        <p><strong>Vor Produktivstart:</strong> Rechtliche Prüfung der Verbraucherinformationen, Rücktrittsrechte, Stornoregeln und Studiovereinbarungen; anschließend müssen diese Entwürfe durch vollständige, verbindliche Bedingungen ersetzt werden.</p>
      `;
    }

    document.getElementById("legalModal").classList.add("open");
  },
};
/* --- Apple Ambient Spotlight & Theme Toggle --- */
(function initAppleEffects() {
  const savedTheme = localStorage.getItem("lastcall_theme") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);

  const updateBtn = () => {
    const btn = document.getElementById("themeToggleBtn");
    if (!btn) return;
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    btn.textContent = isLight ? "☾" : "☀";
  };
  updateBtn();

  window.LC.toggleTheme = function () {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("lastcall_theme", next);
    updateBtn();
  };

  const spotlight = document.getElementById("ambientSpotlight");
  if (spotlight) {
    window.addEventListener("mousemove", (e) => {
      spotlight.style.background = `radial-gradient(circle 760px at ${e.clientX}px ${e.clientY}px, rgba(255, 55, 95, 0.085), transparent 70%)`;
    });
  }
})();
/* ==========================================================================
   APPLE MORPH ENGINE – Spotlight, Theme, Sliding Pills, 3D Tilt & Scroll Morph
   ========================================================================== */
(function initAppleMorphEngine() {
  // 1. Dark/Light Theme (Standard: dark)
  const savedTheme = localStorage.getItem("lastcall_theme") || "dark";
  document.documentElement.setAttribute("data-theme", savedTheme);

  const updateThemeIcon = () => {
    const btn = document.getElementById("themeToggleBtn");
    if (!btn) return;
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    btn.textContent = isLight ? "☾" : "☀";
  };
  updateThemeIcon();

  window.LC.toggleTheme = function () {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("lastcall_theme", next);
    updateThemeIcon();
  };

  // 2. Mausfolgendes Ambient-Spotlight
  const spotlight = document.getElementById("ambientSpotlight");
  if (spotlight) {
    window.addEventListener("mousemove", (e) => {
      spotlight.style.background = `radial-gradient(circle 760px at ${e.clientX}px ${e.clientY}px, rgba(255, 55, 95, 0.09), transparent 70%)`;
    }, { passive: true });
  }

  // 3. Header Glass-Morph beim Scrollen
  const header = document.querySelector(".site-header");
  const syncHeader = () => {
    if (header) header.classList.toggle("scrolled", window.scrollY > 24);
  };
  window.addEventListener("scroll", syncHeader, { passive: true });
  syncHeader();

  // 4. Sliding Morph-Pill für Filter-Bar & Studio-Tabs
  const pillTrackers = [];

  function attachMorphPill(containerSelector, itemSelector) {
    const container = document.querySelector(containerSelector);
    if (!container) return;

    container.classList.add("has-morph-pill");
    const pill = document.createElement("span");
    pill.className = "morph-pill-indicator";
    container.prepend(pill);

    const moveToActive = () => {
      const active = container.querySelector(`${itemSelector}.active`);
      if (!active || active.offsetWidth === 0) {
        pill.classList.remove("ready");
        return;
      }
      pill.style.width = `${active.offsetWidth}px`;
      pill.style.height = `${active.offsetHeight}px`;
      pill.style.transform = `translate3d(${active.offsetLeft}px, ${active.offsetTop}px, 0)`;
      pill.classList.toggle("is-hot", active.classList.contains("hot"));
      pill.classList.add("ready");
    };

    container.addEventListener("click", () => requestAnimationFrame(moveToActive));
    pillTrackers.push(moveToActive);
    requestAnimationFrame(moveToActive);
  }

  function syncAllPills() {
    pillTrackers.forEach((fn) => fn());
  }

  // Auch aktualisieren, wenn Kategorien per Schnellkarte oder Reset geändert werden
  ["quickSelectCategory", "resetFilters", "switchStudioTab"].forEach((fnName) => {
    const orig = window.LC[fnName];
    if (typeof orig === "function") {
      window.LC[fnName] = function (...args) {
        const res = orig.apply(this, args);
        requestAnimationFrame(syncAllPills);
        return res;
      };
    }
  });

  // 5. 3D-Tilt & Liquid-Glass Lichtreflex auf allen Karten (inkl. dynamischer Deals)
  const TILT_SELECTOR = ".deal-card, .cat-card, .step-card, .kpi-card";
  let activeTiltCard = null;

  function resetTiltCard() {
    if (!activeTiltCard) return;
    activeTiltCard.classList.remove("is-tilting");
    activeTiltCard.style.transform = "";
    activeTiltCard = null;
  }

  document.addEventListener("mousemove", (e) => {
    const card = e.target.closest(TILT_SELECTOR);
    if (card !== activeTiltCard) {
      resetTiltCard();
      activeTiltCard = card;
    }
    if (!card) return;

    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rotY = ((x / rect.width) - 0.5) * 6;
    const rotX = ((y / rect.height) - 0.5) * -6;

    card.classList.add("is-tilting");
    card.style.setProperty("--mx", `${x}px`);
    card.style.setProperty("--my", `${y}px`);
    card.style.transform = `perspective(900px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-4px)`;
  }, { passive: true });

  document.addEventListener("mouseleave", resetTiltCard);

  // 6. Scroll-Reveal Blur & Scale Morph (IntersectionObserver)
  function initScrollReveal() {
    const targets = [
      { sel: ".section-head, .panel-header", cls: "reveal-blur" },
      { sel: ".hero-search-panel, .studio-showcase, .dashboard-panel", cls: "reveal-scale" },
      { sel: ".cat-card, .step-card, .faq-item, .hero-stat", cls: "reveal-up", stagger: true },
    ];

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -30px 0px" });

    targets.forEach(({ sel, cls, stagger }) => {
      document.querySelectorAll(sel).forEach((el, idx) => {
        el.classList.add(cls);
        if (stagger) {
          el.style.setProperty("--delay", `${(idx % 4) * 0.07}s`);
        }
        observer.observe(el);
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    attachMorphPill("#filterBar", ".filter-pill");
    attachMorphPill(".studio-tabs", ".tab-btn");
    initScrollReveal();
    setTimeout(syncAllPills, 250);
  });

  window.addEventListener("resize", syncAllPills, { passive: true });
})();
