/* ============================================================================
   LAST CALL — Admin Dashboard Logic
   ============================================================================ */

(() => {
  const state = {
    user: null,
    activeTab: 'overview',
    health: null,
  };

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

  function fmtDate(iso) {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  }

  function toast(message, type = 'info') {
    const stack = $('#toastStack');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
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
      const err = new Error(data.error || `Fehler (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function initThemeAndSpotlight() {
    const saved = localStorage.getItem('lc_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', saved);
    $('#themeIcon').textContent = saved === 'dark' ? '☀️' : '🌙';
    $('#themeToggle').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      $('#themeIcon').textContent = next === 'dark' ? '☀️' : '🌙';
      localStorage.setItem('lc_theme', next);
    });

    const spot = $('#ambientSpotlight');
    window.addEventListener(
      'pointermove',
      (e) => {
        spot.style.setProperty('--mouse-x', `${e.clientX}px`);
        spot.style.setProperty('--mouse-y', `${e.clientY}px`);
      },
      { passive: true }
    );
  }

  function positionAdminPill() {
    const container = $('#adminTabs');
    if (!container) return;
    const pill = $('.morph-pill', container);
    const active = $('.morph-tab.is-active', container);
    if (!pill || !active) return;
    pill.style.width = `${active.offsetWidth}px`;
    pill.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  function switchTab(tab) {
    state.activeTab = tab;
    $$('#adminTabs .morph-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.adminTab === tab);
    });
    $$('.admin-pane').forEach((pane) => {
      pane.classList.toggle('hidden', pane.id !== `tab-${tab}`);
    });
    positionAdminPill();

    if (tab === 'overview') loadOverview();
    if (tab === 'emails') loadEmailLogs();
    if (tab === 'auth') loadAuthLogs();
    if (tab === 'users') loadUsersAndStudios();
    if (tab === 'bookings') loadAllBookings();
  }

  async function loadHealth() {
    const badge = $('#healthBadge');
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      state.health = data;
      if (data.status === 'ok') {
        badge.className = 'badge badge-success mono';
        badge.textContent = `DB OK • ${data.latencyMs}ms`;
      } else {
        badge.className = 'badge badge-danger mono';
        badge.textContent = `DB FEHLER`;
      }
    } catch {
      badge.className = 'badge badge-danger mono';
      badge.textContent = 'API OFFLINE';
    }
  }

  async function loadOverview() {
    const grid = $('#overviewKpis');
    const details = $('#overviewSystemDetails');
    try {
      const { kpis, smtpConfigured } = await api('/api/admin/overview');
      grid.innerHTML = `
        <div class="kpi-card">
          <div class="kpi-label">Nutzer gesamt</div>
          <div class="kpi-value">${kpis.users.total}</div>
          <div class="kpi-sub">Verifiziert: ${kpis.users.verified}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Partner-Studios</div>
          <div class="kpi-value">${kpis.studios.total}</div>
          <div class="kpi-sub">Verifiziert: ${kpis.studios.verified}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Freie Live-Termine</div>
          <div class="kpi-value" style="color:var(--success);">${kpis.deals.open_upcoming}</div>
          <div class="kpi-sub">Termine gesamt: ${kpis.deals.total}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Buchungen</div>
          <div class="kpi-value">${kpis.bookings.total}</div>
          <div class="kpi-sub">Aktiv: ${kpis.bookings.active} • Erledigt: ${kpis.bookings.completed}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Gesamt-Provision</div>
          <div class="kpi-value" style="color:var(--accent-rose);">${esc(eur(kpis.bookings.total_commission_eur))}</div>
          <div class="kpi-sub">Brutto-Umsatz: ${esc(eur(kpis.bookings.gross_revenue_eur))}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">E-Mails gesendet</div>
          <div class="kpi-value" style="color:var(--success);">${kpis.emails.sent}</div>
          <div class="kpi-sub">dev_console: ${kpis.emails.dev_console}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">E-Mails fehlgeschlagen</div>
          <div class="kpi-value" style="color:${kpis.emails.failed > 0 ? 'var(--danger)' : 'var(--text-primary)'};">${kpis.emails.failed}</div>
          <div class="kpi-sub">Gesamt geloggt: ${kpis.emails.total}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Fehl-Logins (24h)</div>
          <div class="kpi-value" style="color:${kpis.auth.failed_24h > 5 ? 'var(--warning)' : 'var(--text-primary)'};">${kpis.auth.failed_24h}</div>
          <div class="kpi-sub">Auth-Events gesamt: ${kpis.auth.total}</div>
        </div>`;

      details.innerHTML = `
        <div><strong>Datenbank-Status:</strong> ${state.health && state.health.status === 'ok' ? `<span style="color:var(--success);">Verbunden (${state.health.latencyMs} ms)</span>` : 'Unbekannt'}</div>
        <div><strong>E-Mail-Provider:</strong> ${smtpConfigured ? '<span style="color:var(--success);">SMTP aktiv</span>' : '<span style="color:var(--warning);">Kein SMTP_HOST gesetzt (dev_console Fallback aktiv)</span>'}</div>
        <div><strong>Stornierungen / No-Shows:</strong> ${kpis.bookings.cancelled} storniert &bull; ${kpis.bookings.no_show} nicht erschienen</div>`;
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function loadEmailLogs() {
    const tbody = $('#emailLogsTbody');
    const q = $('#emailSearchInput').value.trim();
    const status = $('#emailStatusFilter').value;
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status) params.set('status', status);

    try {
      const { logs } = await api(`/api/admin/email-logs?${params.toString()}`);
      if (!logs.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);padding:24px;">Keine E-Mail-Logs gefunden.</td></tr>';
        return;
      }
      tbody.innerHTML = logs
        .map((l) => {
          const stClass =
            l.status === 'sent'
              ? 'badge-success'
              : l.status === 'failed'
                ? 'badge-danger'
                : 'badge-warning';
          return `
          <tr>
            <td class="mono" style="white-space:nowrap;font-size:0.78rem;">${esc(fmtDate(l.created_at))}</td>
            <td>${esc(l.recipient_email)}</td>
            <td>
              <span class="badge badge-neutral mono" style="margin-bottom:4px;">${esc(l.template_type)}</span>
              <div style="font-weight:600;">${esc(l.subject)}</div>
            </td>
            <td><span class="badge ${stClass} mono">${esc(l.status)}</span></td>
            <td style="max-width:340px;">
              ${l.error_message ? `<div style="color:var(--danger);font-size:0.8rem;margin-bottom:4px;"><strong>Fehler:</strong> ${esc(l.error_message)}</div>` : ''}
              <div style="font-size:0.8rem;color:var(--text-secondary);white-space:pre-wrap;word-break:break-word;">${esc(l.preview_text || '—')}</div>
            </td>
          </tr>`;
        })
        .join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5">${esc(err.message)}</td></tr>`;
    }
  }

  async function loadAuthLogs() {
    const tbody = $('#authLogsTbody');
    const q = $('#authSearchInput').value.trim();
    const eventType = $('#authEventFilter').value;
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (eventType) params.set('eventType', eventType);

    try {
      const { logs } = await api(`/api/admin/auth-logs?${params.toString()}`);
      if (!logs.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);padding:24px;">Keine Auth-Logs gefunden.</td></tr>';
        return;
      }
      tbody.innerHTML = logs
        .map((l) => {
          const evClass =
            l.event_type === 'login_ok' || l.event_type === 'verify_ok'
              ? 'badge-success'
              : l.event_type === 'login_fail' || l.event_type === 'verify_fail'
                ? 'badge-danger'
                : l.event_type === 'password_reset'
                  ? 'badge-purple'
                  : 'badge-neutral';
          return `
          <tr>
            <td class="mono" style="white-space:nowrap;font-size:0.78rem;">${esc(fmtDate(l.created_at))}</td>
            <td>${esc(l.email)}</td>
            <td><span class="badge ${evClass} mono">${esc(l.event_type)}</span></td>
            <td class="mono" style="font-size:0.8rem;">${esc(l.ip_address || '—')}</td>
            <td style="max-width:300px;font-size:0.78rem;color:var(--text-secondary);word-break:break-word;">${esc(l.user_agent || '—')}</td>
          </tr>`;
        })
        .join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5">${esc(err.message)}</td></tr>`;
    }
  }

  async function loadUsersAndStudios() {
    const sBody = $('#adminStudiosTbody');
    const uBody = $('#adminUsersTbody');
    try {
      const { users, studios } = await api('/api/admin/users');

      sBody.innerHTML = studios.length
        ? studios
            .map(
              (s) => `
          <tr>
            <td><strong>${esc(s.studio_name)}</strong><div style="font-size:0.78rem;color:var(--text-secondary);">${esc(s.address || '—')}</div></td>
            <td>${esc(s.owner_name)}<div style="font-size:0.78rem;color:var(--text-secondary);">${esc(s.owner_email)}</div></td>
            <td>${esc(s.category)} &bull; ${esc(s.city || '—')}</td>
            <td class="mono">${s.deal_count} / ${s.booking_count}</td>
            <td>${s.is_verified ? '<span class="badge badge-success">Verifiziert</span>' : '<span class="badge badge-warning">Ungeprüft</span>'}</td>
            <td>
              <button type="button" class="btn ${s.is_verified ? 'btn-ghost' : 'btn-success'} btn-sm"
                data-toggle-studio="${esc(s.id)}" data-next-val="${s.is_verified ? 'false' : 'true'}">
                ${s.is_verified ? 'Entziehen' : 'Verifizieren'}
              </button>
            </td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="6" style="text-align:center;color:var(--text-secondary);padding:20px;">Noch keine Studios registriert.</td></tr>';

      uBody.innerHTML = users
        .map(
          (u) => `
        <tr>
          <td><strong>${esc(u.full_name)}</strong><div style="font-size:0.78rem;color:var(--text-secondary);">${esc(u.email)}</div></td>
          <td><span class="badge ${u.role === 'admin' ? 'badge-rose' : u.role === 'studio' ? 'badge-purple' : 'badge-neutral'} mono">${esc(u.role)}</span></td>
          <td>${u.is_verified ? '<span class="badge badge-success">Ja</span>' : '<span class="badge badge-warning">Nein</span>'}</td>
          <td class="mono" style="font-size:0.78rem;">${esc(fmtDate(u.last_login_at))}</td>
          <td style="white-space:nowrap;">
            ${!u.is_verified ? `<button type="button" class="btn btn-success btn-sm" data-verify-user="${esc(u.id)}">Manuell verifizieren</button>` : ''}
            <button type="button" class="btn btn-secondary btn-sm" data-reset-user="${esc(u.id)}">Passwort-Reset senden</button>
          </td>
        </tr>`
        )
        .join('');

      $$('[data-toggle-studio]', sBody).forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await api(`/api/admin/studios/${btn.dataset.toggleStudio}/verify`, {
              method: 'POST',
              body: { is_verified: btn.dataset.nextVal === 'true' },
            });
            toast('Studio-Status aktualisiert.', 'success');
            loadUsersAndStudios();
            loadOverview();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });

      $$('[data-verify-user]', uBody).forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await api(`/api/admin/users/${btn.dataset.verifyUser}/verify`, { method: 'POST' });
            toast('Nutzer wurde manuell verifiziert.', 'success');
            loadUsersAndStudios();
            loadOverview();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });

      $$('[data-reset-user]', uBody).forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            const res = await api(`/api/admin/users/${btn.dataset.resetUser}/trigger-reset`, {
              method: 'POST',
            });
            toast(res.devCode ? `${res.message} (Dev-Code: ${res.devCode})` : res.message, 'success');
            loadEmailLogs();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function loadAllBookings() {
    const tbody = $('#adminBookingsTbody');
    try {
      const { bookings } = await api('/api/admin/bookings');
      if (!bookings.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-secondary);padding:24px;">Noch keine Buchungen vorhanden.</td></tr>';
        return;
      }
      tbody.innerHTML = bookings
        .map((b) => {
          const stClass =
            b.status === 'gebucht'
              ? 'badge-rose'
              : b.status === 'erledigt'
                ? 'badge-success'
                : b.status === 'storniert'
                  ? 'badge-neutral'
                  : 'badge-danger';
          return `
          <tr>
            <td class="mono" style="font-weight:700;color:var(--accent-rose);">${esc(b.booking_code)}</td>
            <td><strong>${esc(b.deal_title)}</strong><div style="font-size:0.78rem;color:var(--text-secondary);">${esc(fmtDate(b.appointment_time))}</div></td>
            <td>${esc(b.studio_name)}<div style="font-size:0.78rem;color:var(--text-secondary);">${esc(b.studio_city || '')}</div></td>
            <td>${esc(b.customer_name)}<div style="font-size:0.78rem;color:var(--text-secondary);">${esc(b.customer_email)}</div></td>
            <td><span class="badge badge-neutral mono">${esc(b.booking_type)}</span></td>
            <td class="mono">${esc(eur(b.price_eur))}</td>
            <td class="mono" style="color:var(--accent-purple);">${esc(eur(b.commission_eur))} (${b.commission_rate}%)</td>
            <td><span class="badge ${stClass}">${esc(b.status)}</span></td>
          </tr>`;
        })
        .join('');
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="8">${esc(err.message)}</td></tr>`;
    }
  }

  function showGate(message) {
    $('#adminDashboard').classList.add('hidden');
    $('#adminGate').classList.remove('hidden');
    $('#adminLogoutBtn').classList.add('hidden');
    if (message) $('#adminGateMessage').textContent = message;
  }

  function showDashboard() {
    $('#adminGate').classList.add('hidden');
    $('#adminDashboard').classList.remove('hidden');
    $('#adminLogoutBtn').classList.remove('hidden');
    $('#adminWelcomeSub').textContent = `Angemeldet als ${state.user.full_name} (${state.user.email})`;
    $('#testEmailRecipient').value = state.user.email;
    requestAnimationFrame(() => positionAdminPill());
    switchTab(state.activeTab);
  }

  async function checkAdminSession() {
    try {
      const { user } = await api('/api/auth/me');
      if (user && user.role === 'admin') {
        state.user = user;
        showDashboard();
      } else if (user) {
        showGate(`Angemeldet als ${user.email} (${user.role}). Für die Admin-Zentrale ist ein Admin-Account erforderlich.`);
      } else {
        showGate('Bitte melde dich mit deinem Admin-Account an.');
      }
    } catch {
      showGate('Bitte melde dich mit deinem Admin-Account an.');
    }
  }

  function bindEvents() {
    $$('#adminTabs .morph-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.adminTab));
    });
    window.addEventListener('resize', positionAdminPill);

    $('#refreshAllBtn').addEventListener('click', async () => {
      await loadHealth();
      switchTab(state.activeTab);
      toast('Daten aktualisiert.', 'info');
    });

    $('#adminLoginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/auth/login', {
          method: 'POST',
          body: {
            email: $('#adminEmail').value.trim(),
            password: $('#adminPassword').value,
          },
        });
        if (res.user.role !== 'admin') {
          toast('Dieser Account hat keine Admin-Berechtigung.', 'error');
          return;
        }
        state.user = res.user;
        toast('Admin-Login erfolgreich.', 'success');
        showDashboard();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('#adminLogoutBtn').addEventListener('click', async () => {
      await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
      state.user = null;
      showGate('Du wurdest abgemeldet.');
    });

    $('#emailFilterBtn').addEventListener('click', loadEmailLogs);
    $('#emailStatusFilter').addEventListener('change', loadEmailLogs);
    $('#emailSearchInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') loadEmailLogs();
    });

    $('#testEmailForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/api/admin/email-logs/test', {
          method: 'POST',
          body: { email: $('#testEmailRecipient').value.trim() },
        });
        toast(res.message, res.result && res.result.status === 'failed' ? 'error' : 'success');
        loadEmailLogs();
        loadOverview();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('#authFilterBtn').addEventListener('click', loadAuthLogs);
    $('#authEventFilter').addEventListener('change', loadAuthLogs);
    $('#authSearchInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') loadAuthLogs();
    });
  }

  async function init() {
    initThemeAndSpotlight();
    bindEvents();
    await loadHealth();
    await checkAdminSession();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
