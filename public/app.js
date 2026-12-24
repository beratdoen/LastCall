/* ============================================================================
   LAST CALL — Frontend Application Logic & Morph Interactions
   ============================================================================ */

(() => {
  const state = {
    user: null,
    studio: null,
    deals: [],
    isPreviewMode: false,
    filters: {
      category: 'Alle',
      search: '',
      timeframe: 'all',
      maxPrice: 200,
      lastMinuteOnly: false,
      sort: 'soonest',
    },
    pendingVerifyEmail: '',
    resendCooldownTimer: null,
    studioLogoDataUrl: '',
    studioDeals: [],
  };

  // Realistische Vorschau-Termine falls noch keine Live-Termine in der DB sind
  function buildPreviewDeals() {
    const now = Date.now();
    const h = 3600 * 1000;
    return [
      {
        id: 'preview-1',
        is_preview: true,
        category: 'Nägel',
        title: 'Russian Manicure + BIAB Gloss Finish',
        description: 'Kurzfristige Absage! Präzise Nagelhautpflege, stärkender BIAB-Aufbau und Wunschfarbe mit High-Gloss-Finish.',
        appointment_time: new Date(now + 2.5 * h).toISOString(),
        duration_min: 60,
        old_price: 68,
        new_price: 44,
        is_last_minute: true,
        studio_name: 'Velvet Nails Atelier',
        city: 'München',
        address: 'Hohenzollernstraße 42, 80801 München',
        studio_instagram: '@velvetnails.muc',
        studio_verified: true,
        studio_logo: '',
        is_favorite: false,
      },
      {
        id: 'preview-2',
        is_preview: true,
        category: 'Wimpern',
        title: 'Keratin Lash Lifting + Färben & Vitamin-Boost',
        description: 'Natürlicher Augenaufschlag für 6–8 Wochen ohne Extensions. Inkl. tiefenpflegendem Keratin-Serum.',
        appointment_time: new Date(now + 4.5 * h).toISOString(),
        duration_min: 55,
        old_price: 79,
        new_price: 49,
        is_last_minute: true,
        studio_name: 'Maison Lash & Brow',
        city: 'Berlin',
        address: 'Torstraße 118, 10119 Berlin',
        studio_instagram: '@maisonlash.berlin',
        studio_verified: true,
        studio_logo: '',
        is_favorite: false,
      },
      {
        id: 'preview-3',
        is_preview: true,
        category: 'Hautpflege',
        title: 'Hydra-Glow Facial + LED-Lichttherapie',
        description: 'Sanfte Aquabrasion, Poren-Tiefenreinigung, Hyaluron-Infusion und beruhigende Rotlicht-Maske für sofortigen Glow.',
        appointment_time: new Date(now + 25 * h).toISOString(),
        duration_min: 75,
        old_price: 129,
        new_price: 85,
        is_last_minute: true,
        studio_name: 'AURA Skin Lab',
        city: 'Hamburg',
        address: 'Eppendorfer Landstraße 64, 20249 Hamburg',
        studio_instagram: '@auraskinlab.hh',
        studio_verified: true,
        studio_logo: '',
        is_favorite: false,
      },
      {
        id: 'preview-4',
        is_preview: true,
        category: 'Beauty',
        title: 'Brow Lamination + Shaping & Tint',
        description: 'Perfekt definierte, volle Augenbrauen inkl. Fadentechnik-Shaping, Färben und pflegendem Brow-Öl.',
        appointment_time: new Date(now + 28 * h).toISOString(),
        duration_min: 45,
        old_price: 59,
        new_price: 39,
        is_last_minute: true,
        studio_name: 'Studio Noir Beauty',
        city: 'Frankfurt',
        address: 'Berger Straße 91, 60316 Frankfurt',
        studio_instagram: '@studionoir.ffm',
        studio_verified: true,
        studio_logo: '',
        is_favorite: false,
      },
      {
        id: 'preview-5',
        is_preview: true,
        category: 'Nägel',
        title: 'Shellac Pediküre Spa-Edition',
        description: 'Aroma-Fußbad, Hornhautpflege, Peeling, entspannende Fußmassage und langanhaltender Shellac-Lack.',
        appointment_time: new Date(now + 50 * h).toISOString(),
        duration_min: 60,
        old_price: 65,
        new_price: 49,
        is_last_minute: false,
        studio_name: 'Nude & Gloss Studio',
        city: 'Köln',
        address: 'Belgisches Viertel, Brüsseler Str. 29',
        studio_instagram: '@nudegloss.cgn',
        studio_verified: true,
        studio_logo: '',
        is_favorite: false,
      },
      {
        id: 'preview-6',
        is_preview: true,
        category: 'Hautpflege',
        title: 'Microneedling Anti-Aging & Meso-Serum',
        description: 'Regenerierendes Microneedling mit sterilem Peptid-Cocktail für verfeinerte Poren und straffe Konturen.',
        appointment_time: new Date(now + 74 * h).toISOString(),
        duration_min: 70,
        old_price: 155,
        new_price: 112,
        is_last_minute: false,
        studio_name: 'Lumière Aesthetics',
        city: 'Düsseldorf',
        address: 'Königsallee Seitenstr. 14, 40212 Düsseldorf',
        studio_instagram: '@lumiere.dus',
        studio_verified: true,
        studio_logo: '',
        is_favorite: false,
      },
    ];
  }

  const STUDIO_TEMPLATES = {
    Nägel: {
      category: 'Nägel',
      title: 'Shellac Maniküre & High-Gloss Finish',
      duration_min: 50,
      old_price: 58,
      new_price: 39,
      is_last_minute: true,
      description: 'Inkl. Nagelhautpflege, Wunschfarbe und langlebiger UV-Versiegelung.',
    },
    Wimpern: {
      category: 'Wimpern',
      title: 'Wimpernlifting + Keratin-Boost & Färben',
      duration_min: 60,
      old_price: 75,
      new_price: 52,
      is_last_minute: true,
      description: 'Schwungvolle Naturwimpern für bis zu 6 Wochen inkl. pflegendem Keratin-Treatment.',
    },
    Hautpflege: {
      category: 'Hautpflege',
      title: 'Hydra-Glow Facial & Enzympeeling',
      duration_min: 75,
      old_price: 119,
      new_price: 85,
      is_last_minute: true,
      description: 'Tiefenreinigung, sanfte Ausreinigung, Hyaluron-Serum und LED-Maske.',
    },
    Beauty: {
      category: 'Beauty',
      title: 'Brow Lamination, Shaping & Färben',
      duration_min: 45,
      old_price: 59,
      new_price: 39,
      is_last_minute: true,
      description: 'Ausdrucksstarke, perfekt geformte Augenbrauen inkl. Pflege-Finish.',
    },
  };

  // ==========================================================================
  // Helpers
  // ==========================================================================

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function eur(val) {
    return `${Number(val || 0).toFixed(2).replace('.', ',')} €`;
  }

  function discountPct(oldP, newP) {
    const o = Number(oldP || 0);
    const n = Number(newP || 0);
    if (o <= 0 || n >= o) return 0;
    return Math.round(((o - n) / o) * 100);
  }

  function formatDateTime(iso) {
    const d = new Date(iso);
    return new Intl.DateTimeFormat('de-DE', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  }

  function relativeDayLabel(iso) {
    const d = new Date(iso);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((startTarget - startToday) / 86400000);
    if (diffDays === 0) return 'Heute';
    if (diffDays === 1) return 'Morgen';
    if (diffDays > 1 && diffDays <= 6) return `In ${diffDays} Tagen`;
    return formatDateTime(iso);
  }

  function toLocalDateTimeInputValue(date) {
    const d = new Date(date);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function initials(name) {
    return String(name || 'LC')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0] || '')
      .join('')
      .toUpperCase();
  }

  function toast(message, type = 'info') {
    const stack = $('#toastStack');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 4500);
  }

  async function api(url, options = {}) {
    const opts = {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    };
    if (opts.body && typeof opts.body !== 'string') {
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(url, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Anfrage fehlgeschlagen (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('is-open');
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('is-open');
  }

  // ==========================================================================
  // Morph Effects: Spotlight, Sliding Pill, 3D Tilt, Scroll Reveal
  // ==========================================================================

  function initSpotlight() {
    const spot = $('#ambientSpotlight');
    if (!spot) return;
    window.addEventListener(
      'pointermove',
      (e) => {
        spot.style.setProperty('--mouse-x', `${e.clientX}px`);
        spot.style.setProperty('--mouse-y', `${e.clientY}px`);
      },
      { passive: true }
    );
  }

  function positionMorphPill(container) {
    if (!container) return;
    const pill = $('.morph-pill', container);
    const active = $('.morph-tab.is-active', container);
    if (!pill || !active) return;
    pill.style.width = `${active.offsetWidth}px`;
    pill.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  function initMorphTabs(containerId, onSelect) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const tabs = $$('.morph-tab', container);
    tabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        tabs.forEach((t) => t.classList.remove('is-active'));
        btn.classList.add('is-active');
        positionMorphPill(container);
        if (onSelect) onSelect(btn);
      });
    });
    requestAnimationFrame(() => positionMorphPill(container));
    window.addEventListener('resize', () => positionMorphPill(container));
  }

  function bindTiltCards(root = document) {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    $$('.tilt-card', root).forEach((card) => {
      if (card.dataset.tiltBound) return;
      card.dataset.tiltBound = '1';
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const rx = ((y / rect.height) - 0.5) * -7;
        const ry = ((x / rect.width) - 0.5) * 7;
        card.style.setProperty('--mx', `${x}px`);
        card.style.setProperty('--my', `${y}px`);
        card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-3px)`;
      });
      card.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });
  }

  function initScrollReveal() {
    const els = $$('.reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    els.forEach((el) => io.observe(el));
  }

  // ==========================================================================
  // Theme Toggle
  // ==========================================================================

  function initTheme() {
    const saved = localStorage.getItem('lc_theme') || 'dark';
    applyTheme(saved);
    $('#themeToggle').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      localStorage.setItem('lc_theme', next);
    });
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    $('#themeIcon').textContent = theme === 'dark' ? '☀️' : '🌙';
  }

  // ==========================================================================
  // Auth UI & Flows
  // ==========================================================================

  function updateAuthUI() {
    const isLoggedIn = Boolean(state.user);
    $('#navAuthGuest').classList.toggle('hidden', isLoggedIn);
    $('#navAuthUser').classList.toggle('hidden', !isLoggedIn);

    const isStudioOrAdmin = isLoggedIn && (state.user.role === 'studio' || state.user.role === 'admin');
    const isAdmin = isLoggedIn && state.user.role === 'admin';

    $('#navStudioPortalBtn').classList.toggle('hidden', !isStudioOrAdmin);
    $('#navAdminBtn').classList.toggle('hidden', !isAdmin);
    $('#studio-portal').classList.toggle('hidden', !isStudioOrAdmin);

    if (isStudioOrAdmin) {
      $('#studioPortalHeading').textContent = state.studio
        ? `${state.studio.studio_name} – Studio-Portal`
        : 'Dein Studio-Portal';
      requestAnimationFrame(() => positionMorphPill($('#studioTabs')));
      loadStudioPortalData();
    }
  }

  function setAuthMode(mode) {
    $('#loginForm').classList.toggle('hidden', mode !== 'login');
    $('#registerForm').classList.toggle('hidden', mode !== 'register');
    $('#forgotForm').classList.toggle('hidden', mode !== 'forgot');
    $('#resetPasswordForm').classList.toggle('hidden', mode !== 'reset');

    $('#authTabLogin').className = mode === 'login' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';
    $('#authTabRegister').className = mode === 'register' ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm';
    $('#authTabForgot').className = mode === 'forgot' || mode === 'reset' ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm';
  }

  function openVerifyModal(email, devCode) {
    state.pendingVerifyEmail = email;
    $('#verifyEmailDisplay').textContent = email;
    $('#verifyCodeInput').value = devCode || '';
    const banner = $('#verifyDevCodeBanner');
    if (devCode) {
      banner.innerHTML = `<strong>Dev-Modus (kein SMTP konfiguriert):</strong> Dein 6-stelliger Code lautet <span class="mono" style="font-weight:700;font-size:1.05rem;">${esc(devCode)}</span>`;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
    closeModal('authModal');
    openModal('verifyModal');
    $('#verifyCodeInput').focus();
  }

  function startResendCooldown(seconds) {
    const btn = $('#resendCodeBtn');
    if (state.resendCooldownTimer) clearInterval(state.resendCooldownTimer);
    let left = seconds;
    btn.disabled = true;
    btn.textContent = `Erneut senden (${left}s)`;
    state.resendCooldownTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(state.resendCooldownTimer);
        btn.disabled = false;
        btn.textContent = 'Code erneut senden';
      } else {
        btn.textContent = `Erneut senden (${left}s)`;
      }
    }, 1000);
  }

  async function refreshSession() {
    try {
      const data = await api('/api/auth/me');
      state.user = data.user;
      state.studio = data.studio;
    } catch {
      state.user = null;
      state.studio = null;
    }
    updateAuthUI();
  }

  // ==========================================================================
  // Deals Laden & Rendern
  // ==========================================================================

  async function loadDeals() {
    const params = new URLSearchParams();
    if (state.filters.category && state.filters.category !== 'Alle') {
      params.set('category', state.filters.category);
    }
    if (state.filters.search) params.set('search', state.filters.search);
    if (state.filters.timeframe !== 'all') params.set('timeframe', state.filters.timeframe);
    if (state.filters.maxPrice < 250) params.set('maxPrice', String(state.filters.maxPrice));
    if (state.filters.lastMinuteOnly) params.set('lastMinuteOnly', 'true');
    params.set('sort', state.filters.sort);

    try {
      const data = await api(`/api/deals?${params.toString()}`);
      if (data.totalLiveCount === 0) {
        state.isPreviewMode = true;
        state.deals = filterPreviewDeals(buildPreviewDeals());
      } else {
        state.isPreviewMode = false;
        state.deals = data.deals || [];
      }
    } catch {
      state.isPreviewMode = true;
      state.deals = filterPreviewDeals(buildPreviewDeals());
    }

    $('#previewBanner').classList.toggle('hidden', !state.isPreviewMode);
    $('#heroLivePill').textContent = state.isPreviewMode
      ? 'Vorschau-Deals aktiv • Studios können sofort Live-Slots anlegen'
      : `${state.deals.length} freie Beauty-Slots verfügbar • Bezahlung vor Ort`;

    renderDeals();
  }

  function filterPreviewDeals(list) {
    const f = state.filters;
    let out = list.filter((d) => {
      if (f.category !== 'Alle' && d.category !== f.category) return false;
      if (f.lastMinuteOnly && !d.is_last_minute) return false;
      if (Number(d.new_price) > Number(f.maxPrice)) return false;
      if (f.search) {
        const q = f.search.toLowerCase();
        const hay = `${d.title} ${d.description} ${d.studio_name} ${d.city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (f.timeframe !== 'all') {
        const dt = new Date(d.appointment_time);
        const now = new Date();
        const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
        const dayT = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
        const diff = Math.round((dayT - day0) / 86400000);
        if (f.timeframe === 'today' && diff !== 0) return false;
        if (f.timeframe === 'tomorrow' && diff !== 1) return false;
        if (f.timeframe === 'week' && diff > 7) return false;
      }
      return true;
    });

    if (f.sort === 'price_asc') out.sort((a, b) => a.new_price - b.new_price);
    else if (f.sort === 'discount_desc') {
      out.sort((a, b) => discountPct(b.old_price, b.new_price) - discountPct(a.old_price, a.new_price));
    } else {
      out.sort((a, b) => new Date(a.appointment_time) - new Date(b.appointment_time));
    }
    return out;
  }

  function renderDeals() {
    const grid = $('#dealsGrid');
    if (!state.deals.length) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1 / -1;">
          <h3 style="margin:0 0 8px;color:var(--text-primary);">Keine passenden Termine gefunden</h3>
          <p style="margin:0 0 16px;">Passe deine Filter an oder erhöhe den Maximalpreis, um weitere Beauty-Slots zu sehen.</p>
          <button type="button" class="btn btn-secondary btn-sm" id="resetFiltersBtn">Filter zurücksetzen</button>
        </div>`;
      const resetBtn = $('#resetFiltersBtn');
      if (resetBtn) {
        resetBtn.addEventListener('click', () => {
          state.filters = { category: 'Alle', search: '', timeframe: 'all', maxPrice: 200, lastMinuteOnly: false, sort: 'soonest' };
          $('#searchInput').value = '';
          $('#timeframeSelect').value = 'all';
          $('#maxPriceSlider').value = '200';
          $('#maxPriceLabel').textContent = '200 €';
          $('#lastMinuteOnly').checked = false;
          $('#sortSelect').value = 'soonest';
          selectCategoryTab('Alle');
          loadDeals();
        });
      }
      return;
    }

    grid.innerHTML = state.deals
      .map((deal) => {
        const pct = discountPct(deal.old_price, deal.new_price);
        const avatar = deal.studio_logo
          ? `<img src="${esc(deal.studio_logo)}" alt="${esc(deal.studio_name)}">`
          : esc(initials(deal.studio_name));
        return `
        <article class="tilt-card deal-card" data-deal-id="${esc(deal.id)}">
          <div class="deal-top">
            <div class="studio-mini">
              <div class="studio-avatar">${avatar}</div>
              <div style="min-width:0;">
                <div class="studio-name">
                  <span>${esc(deal.studio_name)}</span>
                  ${deal.studio_verified ? '<span class="verified-dot" title="Verifiziertes Studio">✓</span>' : ''}
                </div>
                <div class="studio-city">${esc(deal.city || 'Vor Ort')}</div>
              </div>
            </div>
            <button type="button" class="fav-btn ${deal.is_favorite ? 'is-fav' : ''}" data-fav-id="${esc(deal.id)}" title="Merken" aria-label="Auf Merkliste setzen">
              ${deal.is_favorite ? '♥' : '♡'}
            </button>
          </div>

          <div class="deal-badges">
            <span class="badge badge-neutral">${esc(deal.category)}</span>
            ${deal.is_last_minute ? '<span class="badge badge-rose">Last-Minute</span>' : ''}
            ${pct > 0 ? `<span class="badge badge-purple">-${pct} %</span>` : ''}
            ${deal.is_preview ? '<span class="badge badge-warning">Vorschau</span>' : ''}
          </div>

          <h3 class="deal-title">${esc(deal.title)}</h3>
          <p class="deal-desc">${esc(deal.description || 'Exklusiver Beauty-Termin mit Bezahlung direkt vor Ort im Studio.')}</p>

          <div class="deal-meta">
            <span>🗓 ${esc(relativeDayLabel(deal.appointment_time))} &bull; ${esc(formatDateTime(deal.appointment_time))}</span>
            <span>⏱ ${Number(deal.duration_min || 60)} Min.</span>
          </div>

          <div class="deal-footer">
            <div class="price-block">
              ${deal.old_price > deal.new_price ? `<span class="price-old">${esc(eur(deal.old_price))}</span>` : ''}
              <span class="price-new">${esc(eur(deal.new_price))}</span>
              <span class="pay-note">Bezahlung vor Ort</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-open-deal="${esc(deal.id)}">Details &amp; Buchen</button>
          </div>
        </article>`;
      })
      .join('');

    bindTiltCards(grid);

    $$('[data-open-deal]', grid).forEach((btn) => {
      btn.addEventListener('click', () => {
        const deal = state.deals.find((d) => d.id === btn.dataset.openDeal);
        if (deal) openDealModal(deal);
      });
    });

    $$('[data-fav-id]', grid).forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleFavorite(btn.dataset.favId, btn);
      });
    });
  }

  async function toggleFavorite(dealId, btnEl) {
    if (String(dealId).startsWith('preview-')) {
      toast('Vorschau-Termine können nicht gemerkt werden. Melde dich an, sobald Live-Termine online sind.', 'info');
      return;
    }
    if (!state.user) {
      toast('Bitte melde dich an, um Termine auf deine Merkliste zu setzen.', 'info');
      setAuthMode('login');
      openModal('authModal');
      return;
    }
    try {
      const res = await api(`/api/favorites/${dealId}`, { method: 'POST' });
      const deal = state.deals.find((d) => d.id === dealId);
      if (deal) deal.is_favorite = res.favorited;
      if (btnEl) {
        btnEl.classList.toggle('is-fav', res.favorited);
        btnEl.textContent = res.favorited ? '♥' : '♡';
      }
      toast(res.favorited ? 'Auf deiner Merkliste gespeichert.' : 'Von Merkliste entfernt.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ==========================================================================
  // Deal Detail & Atomare Buchung
  // ==========================================================================

  function openDealModal(deal) {
    const pct = discountPct(deal.old_price, deal.new_price);
    $('#dealModalTitle').textContent = deal.title;

    const bookingBlock = deal.is_preview
      ? `<div class="notice-box" style="margin-top:16px;">
           <strong>Dies ist ein Beispiel-Termin (Vorschau).</strong><br>
           Registriere dich als Studio und klicke im Studio-Portal auf „3 Beispiel-Termine anlegen“, um echte buchbare Live-Termine zu testen.
         </div>
         <div style="margin-top:16px;display:flex;justify-content:flex-end;">
           <button type="button" class="btn btn-primary" id="previewModalStudioBtn">Als Studio registrieren</button>
         </div>`
      : !state.user
        ? `<div class="notice-box" style="margin-top:16px;">
             <strong>Fast geschafft!</strong> Melde dich kurz an oder erstelle ein kostenloses Konto, um diesen Termin verbindlich zu reservieren.
           </div>
           <div style="margin-top:16px;display:flex;gap:10px;justify-content:flex-end;">
             <button type="button" class="btn btn-secondary" id="bookNeedLoginBtn">Anmelden</button>
             <button type="button" class="btn btn-primary" id="bookNeedRegBtn">Registrieren</button>
           </div>`
        : `<form id="confirmBookingForm" class="form-grid" style="margin-top:16px;">
             <div class="form-field">
               <label for="bookCustName">Dein Name</label>
               <input type="text" id="bookCustName" class="input" value="${esc(state.user.full_name)}" required>
             </div>
             <div class="form-field">
               <label for="bookCustPhone">Telefon für Rückfragen</label>
               <input type="tel" id="bookCustPhone" class="input" value="${esc(state.user.phone || '')}" placeholder="+49 …">
             </div>
             <div class="form-field full notice-box">
               💳 <strong>Bezahlung vor Ort im Studio:</strong> Du zahlst <strong>${esc(eur(deal.new_price))}</strong> erst nach deiner Behandlung direkt im Studio. Keine Vorauszahlung online.
             </div>
             <div class="form-field full" style="align-items:flex-end;">
               <button type="submit" class="btn btn-primary btn-lg" id="confirmBookingBtn">Jetzt verbindlich reservieren</button>
             </div>
           </form>`;

    $('#dealModalBody').innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <span class="badge badge-neutral">${esc(deal.category)}</span>
        ${deal.is_last_minute ? '<span class="badge badge-rose">Last-Minute-Deal</span>' : ''}
        ${pct > 0 ? `<span class="badge badge-purple">-${pct} % Ersparnis</span>` : ''}
      </div>

      <p style="margin:0 0 16px;color:var(--text-secondary);font-size:0.92rem;">${esc(deal.description || 'Professionelle Beauty-Behandlung im verifizierten Partner-Studio.')}</p>

      <div style="display:grid;gap:8px;padding:16px;border-radius:14px;background:var(--bg-card);border:1px solid var(--border-subtle);font-size:0.88rem;">
        <div style="display:flex;justify-content:space-between;gap:12px;"><span style="color:var(--text-secondary);">Studio</span><strong>${esc(deal.studio_name)} ${deal.studio_verified ? '✓' : ''}</strong></div>
        <div style="display:flex;justify-content:space-between;gap:12px;"><span style="color:var(--text-secondary);">Ort</span><span>${esc([deal.address, deal.city].filter(Boolean).join(', ') || 'Siehe Bestätigung')}</span></div>
        ${deal.studio_instagram ? `<div style="display:flex;justify-content:space-between;gap:12px;"><span style="color:var(--text-secondary);">Instagram</span><span class="mono">${esc(deal.studio_instagram)}</span></div>` : ''}
        <div style="display:flex;justify-content:space-between;gap:12px;"><span style="color:var(--text-secondary);">Termin</span><strong>${esc(formatDateTime(deal.appointment_time))} (${Number(deal.duration_min)} Min.)</strong></div>
        <div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline;padding-top:8px;border-top:1px solid var(--border-subtle);">
          <span style="color:var(--text-secondary);">Deal-Preis (vor Ort)</span>
          <span>
            ${deal.old_price > deal.new_price ? `<span class="price-old" style="margin-right:8px;">${esc(eur(deal.old_price))}</span>` : ''}
            <strong style="font-size:1.3rem;color:var(--accent-rose);">${esc(eur(deal.new_price))}</strong>
          </span>
        </div>
      </div>

      ${bookingBlock}
    `;

    openModal('dealModal');

    const prevBtn = $('#previewModalStudioBtn');
    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        closeModal('dealModal');
        openStudioRegistration();
      });
    }

    const needLogin = $('#bookNeedLoginBtn');
    if (needLogin) {
      needLogin.addEventListener('click', () => {
        closeModal('dealModal');
        setAuthMode('login');
        openModal('authModal');
      });
    }
    const needReg = $('#bookNeedRegBtn');
    if (needReg) {
      needReg.addEventListener('click', () => {
        closeModal('dealModal');
        setAuthMode('register');
        openModal('authModal');
      });
    }

    const form = $('#confirmBookingForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = $('#confirmBookingBtn');
        btn.disabled = true;
        btn.textContent = 'Reserviere Termin…';
        try {
          const result = await api('/api/bookings', {
            method: 'POST',
            body: {
              dealId: deal.id,
              customerName: $('#bookCustName').value.trim(),
              customerPhone: $('#bookCustPhone').value.trim(),
            },
          });

          toast(`Buchung ${result.booking.booking_code} erfolgreich bestätigt!`, 'success');
          $('#dealModalTitle').textContent = 'Buchung bestätigt!';
          $('#dealModalBody').innerHTML = `
            <div style="text-align:center;padding:12px 0;">
              <div class="badge badge-success" style="margin-bottom:12px;">✓ Termin verbindlich reserviert</div>
              <div class="mono" style="font-size:2rem;font-weight:800;letter-spacing:0.12em;color:var(--accent-rose);margin:6px 0 12px;">
                ${esc(result.booking.booking_code)}
              </div>
              <p style="margin:0 0 18px;color:var(--text-secondary);font-size:0.9rem;">
                Wir haben dir und <strong>${esc(result.studio.studio_name)}</strong> eine Bestätigung per E-Mail geschickt.
                Bezahlung von <strong>${esc(eur(result.booking.price_eur))}</strong> erfolgt vor Ort im Studio.
              </p>
              <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
                <a href="/api/bookings/${esc(result.booking.id)}/ics" class="btn btn-primary">📅 Kalender (.ics) laden</a>
                <button type="button" class="btn btn-secondary" id="goMyBookingsAfter">Meine Buchungen öffnen</button>
              </div>
            </div>`;
          $('#goMyBookingsAfter').addEventListener('click', () => {
            closeModal('dealModal');
            openCustomerHub('bookings');
          });
          loadDeals();
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Jetzt verbindlich reservieren';
        }
      });
    }
  }

  // ==========================================================================
  // Kunden-Bereich (Buchungen, .ics, Storno, Merkliste)
  // ==========================================================================

  async function openCustomerHub(tab = 'bookings') {
    openModal('customerModal');
    switchCustomerTab(tab);
    requestAnimationFrame(() => positionMorphPill($('#customerTabs')));
    await Promise.all([loadMyBookings(), loadMyFavorites()]);
  }

  function switchCustomerTab(tab) {
    const tabs = $$('#customerTabs .morph-tab');
    tabs.forEach((t) => t.classList.toggle('is-active', t.dataset.customerTab === tab));
    $('#customerBookingsPane').classList.toggle('hidden', tab !== 'bookings');
    $('#customerFavoritesPane').classList.toggle('hidden', tab !== 'favorites');
    positionMorphPill($('#customerTabs'));
  }

  async function loadMyBookings() {
    const pane = $('#customerBookingsPane');
    pane.innerHTML = '<p style="color:var(--text-secondary);">Lade Buchungen…</p>';
    try {
      const { bookings } = await api('/api/bookings/my');
      if (!bookings.length) {
        pane.innerHTML = '<div class="empty-state">Du hast noch keine Buchungen. Entdecke jetzt freie Last-Minute-Deals!</div>';
        return;
      }
      pane.innerHTML = bookings
        .map((b) => {
          const statusBadge =
            b.status === 'gebucht'
              ? '<span class="badge badge-success">Bestätigt</span>'
              : b.status === 'erledigt'
                ? '<span class="badge badge-purple">Erledigt</span>'
                : b.status === 'storniert'
                  ? '<span class="badge badge-neutral">Storniert</span>'
                  : '<span class="badge badge-danger">Nicht erschienen</span>';
          return `
          <div style="padding:16px;border-radius:16px;background:var(--bg-card);border:1px solid var(--border-subtle);margin-bottom:12px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px;">
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="mono" style="font-weight:700;color:var(--accent-rose);">${esc(b.booking_code)}</span>
                ${statusBadge}
              </div>
              <strong style="font-size:1.05rem;">${esc(eur(b.price_eur))} <span style="font-size:0.75rem;color:var(--text-secondary);font-weight:500;">(vor Ort)</span></strong>
            </div>
            <div style="font-weight:700;margin-bottom:4px;">${esc(b.deal_title)}</div>
            <div style="font-size:0.84rem;color:var(--text-secondary);margin-bottom:12px;">
              ${esc(b.studio_name)}${b.city ? ` (${esc(b.city)})` : ''} &bull; 🗓 ${esc(formatDateTime(b.appointment_time))} (${Number(b.duration_min)} Min.)
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${
                b.status === 'gebucht'
                  ? `<a href="/api/bookings/${esc(b.id)}/ics" class="btn btn-secondary btn-sm">📅 .ics herunterladen</a>
                     <button type="button" class="btn btn-danger btn-sm" data-cancel-booking="${esc(b.id)}">Termin stornieren</button>`
                  : ''
              }
            </div>
          </div>`;
        })
        .join('');

      $$('[data-cancel-booking]', pane).forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Möchtest du diesen Termin wirklich stornieren? Der Slot wird sofort wieder freigegeben.')) return;
          try {
            const res = await api(`/api/bookings/${btn.dataset.cancelBooking}/cancel`, { method: 'POST' });
            toast(res.message, 'success');
            await loadMyBookings();
            loadDeals();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      pane.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`;
    }
  }

  async function loadMyFavorites() {
    const pane = $('#customerFavoritesPane');
    pane.innerHTML = '<p style="color:var(--text-secondary);">Lade Merkliste…</p>';
    try {
      const { favorites } = await api('/api/favorites');
      if (!favorites.length) {
        pane.innerHTML = '<div class="empty-state">Noch keine gemerkten Deals. Klicke auf das ♥-Symbol bei einem Termin.</div>';
        return;
      }
      pane.innerHTML = favorites
        .map(
          (f) => `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:14px 16px;border-radius:14px;background:var(--bg-card);border:1px solid var(--border-subtle);margin-bottom:10px;">
          <div>
            <div style="font-weight:700;">${esc(f.title)}</div>
            <div style="font-size:0.82rem;color:var(--text-secondary);">
              ${esc(f.studio_name)} &bull; ${esc(formatDateTime(f.appointment_time))} &bull; <strong>${esc(eur(f.new_price))}</strong>
            </div>
          </div>
          <div style="display:flex;gap:8px;">
            ${f.status === 'frei' ? `<button type="button" class="btn btn-primary btn-sm" data-fav-book="${esc(f.id)}">Buchen</button>` : `<span class="badge badge-neutral">${esc(f.status)}</span>`}
            <button type="button" class="btn btn-ghost btn-sm" data-fav-remove="${esc(f.id)}">Entfernen</button>
          </div>
        </div>`
        )
        .join('');

      $$('[data-fav-remove]', pane).forEach((btn) => {
        btn.addEventListener('click', async () => {
          await toggleFavorite(btn.dataset.favRemove);
          loadMyFavorites();
          loadDeals();
        });
      });
      $$('[data-fav-book]', pane).forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = favorites.find((x) => x.id === btn.dataset.favBook);
          if (item) {
            closeModal('customerModal');
            openDealModal(item);
          }
        });
      });
    } catch (err) {
      pane.innerHTML = `<div class="empty-state">${esc(err.message)}</div>`;
    }
  }

  // ==========================================================================
  // Studio-Portal
  // ==========================================================================

  async function loadStudioPortalData() {
    await Promise.all([loadStudioDeals(), loadStudioBookings(), loadStudioProfile()]);
  }

  async function loadStudioProfile() {
    try {
      const { studio } = await api('/api/studio/profile');
      state.studio = studio;
      state.studioLogoDataUrl = studio.logo_data_url || '';
      $('#profName').value = studio.studio_name || '';
      $('#profCategory').value = studio.category || 'Beauty';
      $('#profCity').value = studio.city || '';
      $('#profAddress').value = studio.address || '';
      $('#profPhone').value = studio.phone || '';
      $('#profInstagram').value = studio.instagram || '';
      $('#profDesc').value = studio.description || '';
      renderStudioLogoPreview();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function renderStudioLogoPreview() {
    const box = $('#studioLogoPreview');
    if (state.studioLogoDataUrl) {
      box.innerHTML = `<img src="${esc(state.studioLogoDataUrl)}" alt="Studio Logo">`;
    } else {
      box.textContent = initials($('#profName').value || 'LC');
    }
  }

  async function compressImageToWebP(file, maxDim = 400) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Ungültiges Bildformat.'));
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          let dataUrl = canvas.toDataURL('image/webp', 0.82);
          if (!dataUrl.startsWith('data:image/webp')) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          }
          resolve({ dataUrl, width: w, height: h });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function loadStudioDeals() {
    const tbody = $('#studioDealsTbody');
    try {
      const { deals } = await api('/api/studio/deals');
      state.studioDeals = deals;
      if (!deals.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);padding:24px;">Noch keine Termine angelegt. Nutze das Formular oder klicke auf „3 Beispiel-Termine anlegen“.</td></tr>';
        return;
      }
      tbody.innerHTML = deals
        .map((d) => {
          const stClass =
            d.status === 'frei'
              ? 'badge-success'
              : d.status === 'gebucht'
                ? 'badge-rose'
                : d.status === 'erledigt'
                  ? 'badge-purple'
                  : 'badge-neutral';
          return `
          <tr>
            <td>
              <strong>${esc(d.title)}</strong>
              <div style="font-size:0.78rem;color:var(--text-secondary);">${esc(d.category)} &bull; ${Number(d.duration_min)} Min. ${d.is_last_minute ? '&bull; Last-Minute' : ''}</div>
            </td>
            <td style="white-space:nowrap;">${esc(formatDateTime(d.appointment_time))}</td>
            <td style="white-space:nowrap;">
              <span class="price-old" style="margin-right:6px;">${esc(eur(d.old_price))}</span>
              <strong>${esc(eur(d.new_price))}</strong>
            </td>
            <td>
              <span class="badge ${stClass}">${esc(d.status)}</span>
              ${d.booking_code ? `<div class="mono" style="font-size:0.74rem;color:var(--text-secondary);margin-top:4px;">${esc(d.booking_code)}</div>` : ''}
            </td>
            <td style="white-space:nowrap;">
              <button type="button" class="btn btn-secondary btn-sm" data-edit-deal="${esc(d.id)}">Bearbeiten</button>
              <button type="button" class="btn btn-ghost btn-sm" data-dup-deal="${esc(d.id)}">Duplizieren</button>
              <button type="button" class="btn btn-danger btn-sm" data-del-deal="${esc(d.id)}">Löschen</button>
            </td>
          </tr>`;
        })
        .join('');

      $$('[data-edit-deal]', tbody).forEach((btn) => {
        btn.addEventListener('click', () => {
          const d = state.studioDeals.find((x) => x.id === btn.dataset.editDeal);
          if (!d) return;
          $('#dealEditId').value = d.id;
          $('#dealCategory').value = d.category;
          $('#dealTitle').value = d.title;
          $('#dealTime').value = toLocalDateTimeInputValue(d.appointment_time);
          $('#dealDuration').value = d.duration_min;
          $('#dealOldPrice').value = d.old_price;
          $('#dealNewPrice').value = d.new_price;
          $('#dealDescription').value = d.description || '';
          $('#dealLastMinute').checked = Boolean(d.is_last_minute);
          $('#saveDealBtn').textContent = 'Änderungen speichern';
          $('#cancelDealEditBtn').classList.remove('hidden');
          $('#dealTitle').focus();
        });
      });

      $$('[data-dup-deal]', tbody).forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await api(`/api/studio/deals/${btn.dataset.dupDeal}/duplicate`, { method: 'POST' });
            toast('Termin dupliziert (+1 Tag).', 'success');
            loadStudioDeals();
            loadDeals();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });

      $$('[data-del-deal]', tbody).forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!confirm('Diesen Termin dauerhaft löschen?')) return;
          try {
            await api(`/api/studio/deals/${btn.dataset.delDeal}`, { method: 'DELETE' });
            toast('Termin gelöscht.', 'success');
            loadStudioDeals();
            loadDeals();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5">${esc(err.message)}</td></tr>`;
    }
  }

  async function loadStudioBookings() {
    const tbody = $('#studioBookingsTbody');
    const kpiGrid = $('#studioKpiGrid');
    try {
      const { bookings, kpis } = await api('/api/studio/bookings');
      kpiGrid.innerHTML = `
        <div class="kpi-card">
          <div class="kpi-label">Umsatz (aktiv + erledigt)</div>
          <div class="kpi-value">${esc(eur(kpis.grossRevenueEur))}</div>
          <div class="kpi-sub">Erledigt: ${esc(eur(kpis.completedRevenueEur))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Provision gesamt</div>
          <div class="kpi-value" style="color:var(--accent-purple);">${esc(eur(kpis.totalCommissionEur))}</div>
          <div class="kpi-sub">Netto: ${esc(eur(kpis.grossRevenueEur - kpis.totalCommissionEur))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Aktive / Erledigte Buchungen</div>
          <div class="kpi-value" style="color:var(--success);">${kpis.activeBookings} / ${kpis.completedBookings}</div>
          <div class="kpi-sub">Gesamt: ${kpis.totalBookings}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Storno / No-Show</div>
          <div class="kpi-value">${kpis.cancelledBookings} / ${kpis.noShowBookings}</div>
          <div class="kpi-sub">Stornos sind provisionsfrei</div>
        </div>`;

      if (!bookings.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-secondary);padding:24px;">Noch keine Buchungen eingegangen.</td></tr>';
        return;
      }

      tbody.innerHTML = bookings
        .map((b) => {
          const typeLabel =
            b.booking_type === 'last_minute'
              ? 'Last-Minute (10,1 %)'
              : b.booking_type === 'neukunde'
                ? 'Neukunde (10,0 %)'
                : 'Folgetermin (5,0 %)';
          const stBadge =
            b.status === 'gebucht'
              ? '<span class="badge badge-rose">Gebucht</span>'
              : b.status === 'erledigt'
                ? '<span class="badge badge-success">Erledigt</span>'
                : b.status === 'storniert'
                  ? '<span class="badge badge-neutral">Storniert</span>'
                  : '<span class="badge badge-danger">Nicht erschienen</span>';
          return `
          <tr>
            <td class="mono" style="font-weight:700;color:var(--accent-rose);">${esc(b.booking_code)}</td>
            <td>
              <strong>${esc(b.deal_title)}</strong>
              <div style="font-size:0.78rem;color:var(--text-secondary);">${esc(formatDateTime(b.appointment_time))}</div>
            </td>
            <td>
              <div>${esc(b.customer_name)}</div>
              <div style="font-size:0.78rem;color:var(--text-secondary);">${esc(b.customer_email)}</div>
            </td>
            <td><span class="badge badge-neutral">${esc(typeLabel)}</span></td>
            <td style="white-space:nowrap;">
              <strong>${esc(eur(b.price_eur))}</strong>
              <div style="font-size:0.78rem;color:var(--accent-purple);">Prov: ${esc(eur(b.commission_eur))}</div>
            </td>
            <td>${stBadge}</td>
            <td style="white-space:nowrap;">
              ${
                b.status === 'gebucht'
                  ? `<button type="button" class="btn btn-success btn-sm" data-mark-status="erledigt" data-booking-id="${esc(b.id)}">Erledigt</button>
                     <button type="button" class="btn btn-danger btn-sm" data-mark-status="nicht_erschienen" data-booking-id="${esc(b.id)}">No-Show</button>`
                  : '<span style="color:var(--text-muted);font-size:0.8rem;">—</span>'
              }
            </td>
          </tr>`;
        })
        .join('');

      $$('[data-mark-status]', tbody).forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await api(`/api/studio/bookings/${btn.dataset.bookingId}/status`, {
              method: 'PATCH',
              body: { status: btn.dataset.markStatus },
            });
            toast('Buchungsstatus aktualisiert.', 'success');
            loadStudioBookings();
            loadStudioDeals();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="7">${esc(err.message)}</td></tr>`;
    }
  }

  function resetDealForm() {
    $('#dealEditId').value = '';
    $('#dealForm').reset();
    $('#dealTime').value = toLocalDateTimeInputValue(Date.now() + 3 * 3600 * 1000);
    $('#dealLastMinute').checked = true;
    $('#saveDealBtn').textContent = 'Termin veröffentlichen';
    $('#cancelDealEditBtn').classList.add('hidden');
  }

  // ==========================================================================
  // Provisions-Rechner & Legal Modals
  // ==========================================================================

  function updateCalculator() {
    const price = Number($('#calcPrice').value || 65);
    const type = $('#calcType').value;
    const rate = type === 'last_minute' ? 10.1 : type === 'neukunde' ? 10.0 : 5.0;
    const fee = Math.round(price * rate) / 100;
    const net = price - fee;
    $('#calcPriceDisplay').textContent = eur(price);
    $('#calcGross').textContent = eur(price);
    $('#calcFee').textContent = `${eur(fee)} (${rate.toFixed(1).replace('.', ',')} %)`;
    $('#calcNet').textContent = eur(net);
  }

  const LEGAL_CONTENT = {
    impressum: {
      title: 'Impressum',
      html: `<p><strong>LAST CALL Beauty Booking Platform</strong><br>Musterstraße 12, 80331 München, Deutschland</p>
             <p><strong>Kontakt:</strong><br>E-Mail: kontakt@lastcall-beauty.de<br>Telefon: +49 (0) 89 123456-0</p>
             <p><strong>Hinweis:</strong> LAST CALL vermittelt Beauty-Termine zwischen eigenständigen Partner-Studios und Kund:innen. Vertragspartner für die kosmetische Behandlung ist das jeweils gebuchte Studio.</p>`,
    },
    dsgvo: {
      title: 'DSGVO & Datenschutz',
      html: `<p>Wir verarbeiten personenbezogene Daten (Name, E-Mail, optional Telefonnummer sowie Buchungsdaten) ausschließlich zur Konto-Verifizierung, Terminvermittlung und Kommunikation zwischen Kund:in und Studio (Art. 6 Abs. 1 lit. b DSGVO).</p>
             <p>Passwörter werden ausschließlich mit kryptografischem <span class="mono">scrypt</span>-Verfahren gehasht; Sitzungen nutzen sichere <span class="mono">HttpOnly</span>-Cookies. Login- und E-Mail-Protokolle dienen der Betrugsprävention und Betriebssicherheit (Art. 6 Abs. 1 lit. f DSGVO).</p>
             <p>Du hast jederzeit das Recht auf Auskunft, Berichtigung und Löschung deiner Daten.</p>`,
    },
    agb: {
      title: 'AGB & Stornierungsbedingungen',
      html: `<p><strong>1. Buchung &amp; Bezahlung:</strong> Die Reservierung eines Termins über LAST CALL ist verbindlich. Die Bezahlung erfolgt vollständig vor Ort im Studio nach der Behandlung.</p>
             <p><strong>2. Stornierung:</strong> Eine Stornierung ist über „Meine Buchungen“ jederzeit möglich; der freigewordene Termin wird automatisch wieder auf der Plattform eingestellt. Bitte storniere fair und frühzeitig.</p>
             <p><strong>3. Studio-Provisionen:</strong> Für Partner-Studios gelten 10,1 % (Last-Minute), 10,0 % (Neukunde) und 5,0 % (Folgetermin). Bei stornierten Terminen fällt keine Provision an.</p>`,
    },
  };

  function selectCategoryTab(category) {
    state.filters.category = category;
    const tabs = $$('#categoryTabs .morph-tab');
    tabs.forEach((t) => t.classList.toggle('is-active', t.dataset.category === category));
    positionMorphPill($('#categoryTabs'));
  }

  function openStudioRegistration() {
    setAuthMode('register');
    const studioRadio = $('input[name="regRole"][value="studio"]');
    if (studioRadio) {
      studioRadio.checked = true;
      $('#regStudioFields').classList.remove('hidden');
      $('#regStudioName').required = true;
    }
    openModal('authModal');
  }

  // ==========================================================================
  // Event Listeners & Init
  // ==========================================================================

  function bindEvents() {
    // Modal close buttons & backdrop click
    $$('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.closeModal));
    });
    $$('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.remove('is-open');
      });
    });

    // Navbar & CTA Buttons
    $('#openLoginBtn').addEventListener('click', () => {
      setAuthMode('login');
      openModal('authModal');
    });
    $('#openRegisterBtn').addEventListener('click', () => {
      setAuthMode('register');
      openModal('authModal');
    });
    $('#heroStudioCta').addEventListener('click', () => {
      if (state.user && (state.user.role === 'studio' || state.user.role === 'admin')) {
        $('#studio-portal').scrollIntoView({ behavior: 'smooth' });
      } else {
        openStudioRegistration();
      }
    });
    $('#studioSectionRegisterBtn').addEventListener('click', openStudioRegistration);
    $('#previewStartStudioBtn').addEventListener('click', () => {
      if (state.user && (state.user.role === 'studio' || state.user.role === 'admin')) {
        $('#studio-portal').scrollIntoView({ behavior: 'smooth' });
      } else {
        openStudioRegistration();
      }
    });
    $('#openCustomerHubBtn').addEventListener('click', () => openCustomerHub('bookings'));
    $('#logoutBtn').addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
      state.user = null;
      state.studio = null;
      updateAuthUI();
      loadDeals();
      toast('Erfolgreich abgemeldet.', 'info');
    });

    // Category quick jump cards
    $$('[data-jump-category]').forEach((card) => {
      card.addEventListener('click', () => {
        selectCategoryTab(card.dataset.jumpCategory);
        loadDeals();
        $('#deals').scrollIntoView({ behavior: 'smooth' });
      });
    });

    // Filters
    let searchDebounce;
    $('#searchInput').addEventListener('input', (e) => {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        state.filters.search = e.target.value.trim();
        loadDeals();
      }, 240);
    });
    $('#timeframeSelect').addEventListener('change', (e) => {
      state.filters.timeframe = e.target.value;
      loadDeals();
    });
    $('#maxPriceSlider').addEventListener('input', (e) => {
      state.filters.maxPrice = Number(e.target.value);
      $('#maxPriceLabel').textContent = state.filters.maxPrice >= 250 ? 'Alle' : `${state.filters.maxPrice} €`;
    });
    $('#maxPriceSlider').addEventListener('change', () => loadDeals());
    $('#sortSelect').addEventListener('change', (e) => {
      state.filters.sort = e.target.value;
      loadDeals();
    });
    $('#lastMinuteOnly').addEventListener('change', (e) => {
      state.filters.lastMinuteOnly = e.target.checked;
      loadDeals();
    });

    // Auth Modal Tabs & Role Toggle
    $('#authTabLogin').addEventListener('click', () => setAuthMode('login'));
    $('#authTabRegister').addEventListener('click', () => setAuthMode('register'));
    $('#authTabForgot').addEventListener('click', () => setAuthMode('forgot'));

    $$('input[name="regRole"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        const isStudio = radio.value === 'studio' && radio.checked;
        $('#regStudioFields').classList.toggle('hidden', !isStudio);
        $('#regStudioName').required = isStudio;
      });
    });

    // Login Submit
    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/auth/login', {
          method: 'POST',
          body: {
            email: $('#loginEmail').value.trim(),
            password: $('#loginPassword').value,
          },
        });
        state.user = res.user;
        state.studio = res.studio;
        closeModal('authModal');
        updateAuthUI();
        loadDeals();
        toast(`Willkommen zurück, ${res.user.full_name}!`, 'success');
      } catch (err) {
        if (err.data && err.data.code === 'EMAIL_NOT_VERIFIED') {
          toast(err.message, 'info');
          openVerifyModal(err.data.email);
        } else {
          toast(err.message, 'error');
        }
      }
    });

    // Register Submit
    $('#registerForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const role = $('input[name="regRole"]:checked').value;
      try {
        const res = await api('/api/auth/register', {
          method: 'POST',
          body: {
            fullName: $('#regName').value.trim(),
            phone: $('#regPhone').value.trim(),
            email: $('#regEmail').value.trim(),
            password: $('#regPassword').value,
            role,
            studioName: $('#regStudioName').value.trim(),
            category: $('#regStudioCategory').value,
            city: $('#regStudioCity').value.trim(),
          },
        });
        toast(res.message, 'success');
        openVerifyModal(res.email, res.devCode);
        startResendCooldown(60);
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Verify 6-Digit Code Submit
    $('#verifyCodeForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/auth/verify-email', {
          method: 'POST',
          body: {
            email: state.pendingVerifyEmail,
            code: $('#verifyCodeInput').value.trim(),
          },
        });
        state.user = res.user;
        state.studio = res.studio;
        closeModal('verifyModal');
        updateAuthUI();
        loadDeals();
        toast(res.message, 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Resend Verification Code
    $('#resendCodeBtn').addEventListener('click', async () => {
      try {
        const res = await api('/api/auth/resend-code', {
          method: 'POST',
          body: { email: state.pendingVerifyEmail, type: 'email_verify' },
        });
        toast(res.message, 'success');
        if (res.devCode) openVerifyModal(state.pendingVerifyEmail, res.devCode);
        startResendCooldown(60);
      } catch (err) {
        toast(err.message, 'error');
        if (err.data && err.data.retryAfterSec) startResendCooldown(err.data.retryAfterSec);
      }
    });

    // Forgot Password Step 1
    $('#forgotForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('#forgotEmail').value.trim();
      try {
        const res = await api('/api/auth/forgot-password', {
          method: 'POST',
          body: { email },
        });
        toast(res.message, 'success');
        $('#resetEmail').value = email;
        const devBanner = $('#resetDevCodeBanner');
        if (res.devCode) {
          devBanner.innerHTML = `<strong>Dev-Modus:</strong> Dein Reset-Code lautet <span class="mono" style="font-weight:700;">${esc(res.devCode)}</span>`;
          devBanner.classList.remove('hidden');
          $('#resetCode').value = res.devCode;
        } else {
          devBanner.classList.add('hidden');
          $('#resetCode').value = '';
        }
        setAuthMode('reset');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Reset Password Step 2
    $('#resetPasswordForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/auth/reset-password', {
          method: 'POST',
          body: {
            email: $('#resetEmail').value.trim(),
            code: $('#resetCode').value.trim(),
            newPassword: $('#resetNewPassword').value,
          },
        });
        toast(res.message, 'success');
        $('#loginEmail').value = $('#resetEmail').value.trim();
        setAuthMode('login');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Studio Quick Templates
    $$('[data-template]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = STUDIO_TEMPLATES[btn.dataset.template];
        if (!tpl) return;
        $('#dealCategory').value = tpl.category;
        $('#dealTitle').value = tpl.title;
        $('#dealDuration').value = tpl.duration_min;
        $('#dealOldPrice').value = tpl.old_price;
        $('#dealNewPrice').value = tpl.new_price;
        $('#dealDescription').value = tpl.description;
        $('#dealLastMinute').checked = tpl.is_last_minute;
        $('#dealTime').value = toLocalDateTimeInputValue(Date.now() + 3 * 3600 * 1000);
        toast(`Vorlage „${tpl.category}“ geladen.`, 'info');
      });
    });

    // Studio Seed 3 Examples
    $('#seedExamplesBtn').addEventListener('click', async () => {
      try {
        const res = await api('/api/studio/deals/seed-examples', { method: 'POST' });
        toast(res.message, 'success');
        loadStudioDeals();
        loadDeals();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Studio Save / Update Deal
    $('#dealForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const editId = $('#dealEditId').value;
      const payload = {
        category: $('#dealCategory').value,
        title: $('#dealTitle').value.trim(),
        appointment_time: new Date($('#dealTime').value).toISOString(),
        duration_min: Number($('#dealDuration').value),
        old_price: Number($('#dealOldPrice').value),
        new_price: Number($('#dealNewPrice').value),
        description: $('#dealDescription').value.trim(),
        is_last_minute: $('#dealLastMinute').checked,
      };
      try {
        if (editId) {
          await api(`/api/studio/deals/${editId}`, { method: 'PUT', body: payload });
          toast('Termin aktualisiert.', 'success');
        } else {
          await api('/api/studio/deals', { method: 'POST', body: payload });
          toast('Neuer Termin veröffentlicht!', 'success');
        }
        resetDealForm();
        loadStudioDeals();
        loadDeals();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    $('#cancelDealEditBtn').addEventListener('click', resetDealForm);

    // Studio Logo Upload (max 400px WebP in browser)
    $('#studioLogoInput').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const { dataUrl, width, height } = await compressImageToWebP(file, 400);
        state.studioLogoDataUrl = dataUrl;
        renderStudioLogoPreview();
        const kb = Math.round((dataUrl.length * 3) / 4 / 1024);
        $('#logoInfoText').textContent = `Komprimiert: ${width}×${height}px (~${kb} KB WebP). Zum Übernehmen Profil speichern.`;
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('#removeLogoBtn').addEventListener('click', () => {
      state.studioLogoDataUrl = '';
      $('#studioLogoInput').value = '';
      renderStudioLogoPreview();
      $('#logoInfoText').textContent = 'Logo entfernt. Zum Übernehmen Profil speichern.';
    });

    // Studio Profile Submit
    $('#studioProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/studio/profile', {
          method: 'PUT',
          body: {
            studio_name: $('#profName').value.trim(),
            category: $('#profCategory').value,
            city: $('#profCity').value.trim(),
            address: $('#profAddress').value.trim(),
            phone: $('#profPhone').value.trim(),
            instagram: $('#profInstagram').value.trim(),
            description: $('#profDesc').value.trim(),
            logo_data_url: state.studioLogoDataUrl,
          },
        });
        state.studio = res.studio;
        $('#studioPortalHeading').textContent = `${res.studio.studio_name} – Studio-Portal`;
        toast('Studio-Profil gespeichert!', 'success');
        loadDeals();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Commission Calculator
    $('#calcPrice').addEventListener('input', updateCalculator);
    $('#calcType').addEventListener('change', updateCalculator);

    // Legal Modals
    $$('[data-legal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = LEGAL_CONTENT[btn.dataset.legal];
        if (!item) return;
        $('#legalModalTitle').textContent = item.title;
        $('#legalModalBody').innerHTML = item.html;
        openModal('legalModal');
      });
    });
  }

  async function init() {
    initTheme();
    initSpotlight();
    initScrollReveal();
    bindTiltCards(document);

    initMorphTabs('categoryTabs', (btn) => {
      state.filters.category = btn.dataset.category;
      loadDeals();
    });
    initMorphTabs('studioTabs', (btn) => {
      const tab = btn.dataset.studioTab;
      $('#studioTabDeals').classList.toggle('hidden', tab !== 'deals');
      $('#studioTabBookings').classList.toggle('hidden', tab !== 'bookings');
      $('#studioTabProfile').classList.toggle('hidden', tab !== 'profile');
      if (tab === 'bookings') loadStudioBookings();
    });
    initMorphTabs('customerTabs', (btn) => {
      switchCustomerTab(btn.dataset.customerTab);
    });

    resetDealForm();
    updateCalculator();
    bindEvents();

    await refreshSession();
    await loadDeals();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
