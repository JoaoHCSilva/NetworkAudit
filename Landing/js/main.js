(() => {
  'use strict';

  // =========================================================================
  // 1. Theme Toggle (Dark default, persisted in localStorage)
  // =========================================================================
  const root = document.documentElement;
  const themeToggle = document.getElementById('theme-toggle');
  const iconSun = document.getElementById('icon-sun');
  const iconMoon = document.getElementById('icon-moon');

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    root.classList.toggle('dark', isDark);
    if (iconSun && iconMoon) {
      iconSun.classList.toggle('hidden', !isDark);
      iconMoon.classList.toggle('hidden', isDark);
    }
    if (themeToggle) {
      themeToggle.setAttribute(
        'aria-label',
        isDark ? 'Alternar para tema claro' : 'Alternar para tema escuro'
      );
    }
  }

  const savedTheme = localStorage.getItem('networkaudit-landing-theme');
  applyTheme(savedTheme || 'dark');

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const next = root.classList.contains('dark') ? 'light' : 'dark';
      localStorage.setItem('networkaudit-landing-theme', next);
      applyTheme(next);
    });
  }

  // =========================================================================
  // 2. Mobile Navigation Drawer
  // =========================================================================
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  const mobileMenu = document.getElementById('mobile-menu');

  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', () => {
      const isOpen = !mobileMenu.classList.contains('hidden');
      mobileMenu.classList.toggle('hidden', isOpen);
      mobileMenuBtn.setAttribute('aria-expanded', String(!isOpen));
      mobileMenuBtn.setAttribute('aria-label', isOpen ? 'Abrir menu' : 'Fechar menu');
    });

    mobileMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileMenu.classList.add('hidden');
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
        mobileMenuBtn.setAttribute('aria-label', 'Abrir menu');
      });
    });
  }

  // =========================================================================
  // 3. Scroll Spy for Navbar
  // =========================================================================
  const sections = document.querySelectorAll('section[id]');
  const navLinks = document.querySelectorAll('.nav-link[data-section]');

  if (sections.length && navLinks.length && 'IntersectionObserver' in window) {
    const spyObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            navLinks.forEach((link) => {
              link.classList.toggle('active', link.dataset.section === id);
            });
          }
        });
      },
      { rootMargin: '-35% 0px -55% 0px' }
    );

    sections.forEach((sec) => spyObserver.observe(sec));
  }

  // =========================================================================
  // 4. Scroll Reveal Animation
  // =========================================================================
  const revealEls = document.querySelectorAll('.reveal');
  if (revealEls.length && 'IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  // =========================================================================
  // 5. Interactive Hero Terminal Simulator
  // =========================================================================
  const demoTabs = document.querySelectorAll('.demo-tab');
  const demoHostInput = document.getElementById('demo-host-input');
  const demoRunBtn = document.getElementById('demo-run-btn');
  const demoEndpointEl = document.getElementById('demo-endpoint');
  const demoStatusEl = document.getElementById('demo-status');
  const demoLatencyEl = document.getElementById('demo-latency');
  const demoOutputEl = document.getElementById('demo-output');
  const demoCopyCurlBtn = document.getElementById('demo-copy-curl');

  let currentDemo = 'audit';

  function sanitizeHost(raw) {
    const cleaned = (raw || '')
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/\/.*$/, '')
      .replace(/[^a-zA-Z0-9.-]/g, '');
    return cleaned || 'api.empresa.com.br';
  }

  function buildDemoPayload(mode, host) {
    const payloads = {
      audit: {
        endpoint: `GET /api/audit?host=${host}`,
        curl: `curl "http://localhost:3002/api/audit?host=${host}"`,
        status: '200 OK · SAUDÁVEL',
        latency: '68 ms',
        lines: [
          `{`,
          `  <span class="text-sky-400">"target"</span>: <span class="text-amber-300">"${host}"</span>,`,
          `  <span class="text-sky-400">"status"</span>: <span class="text-emerald-400">"healthy"</span>,`,
          `  <span class="text-sky-400">"dns"</span>: { <span class="text-sky-400">"a"</span>: [<span class="text-amber-300">"172.67.142.84"</span>], <span class="text-sky-400">"latencyMs"</span>: <span class="text-violet-300">9</span> },`,
          `  <span class="text-sky-400">"tcp"</span>: { <span class="text-sky-400">"port443"</span>: <span class="text-emerald-400">true</span>, <span class="text-sky-400">"port80"</span>: <span class="text-emerald-400">true</span>, <span class="text-sky-400">"rttMs"</span>: <span class="text-violet-300">14</span> },`,
          `  <span class="text-sky-400">"http"</span>: { <span class="text-sky-400">"code"</span>: <span class="text-violet-300">200</span>, <span class="text-sky-400">"ttfbMs"</span>: <span class="text-violet-300">41</span> },`,
          `  <span class="text-sky-400">"tls"</span>: { <span class="text-sky-400">"protocol"</span>: <span class="text-amber-300">"TLSv1.3"</span>, <span class="text-sky-400">"daysRemaining"</span>: <span class="text-emerald-400">84</span> }`,
          `}`,
        ],
      },
      dns: {
        endpoint: `GET /api/dns/inspect?domain=${host}`,
        curl: `curl "http://localhost:3002/api/dns/inspect?domain=${host}"`,
        status: '200 OK · RESOLVIDO',
        latency: '11 ms',
        lines: [
          `{`,
          `  <span class="text-sky-400">"domain"</span>: <span class="text-amber-300">"${host}"</span>,`,
          `  <span class="text-sky-400">"records"</span>: {`,
          `    <span class="text-sky-400">"A"</span>: [<span class="text-amber-300">"172.67.142.84"</span>, <span class="text-amber-300">"104.21.58.19"</span>],`,
          `    <span class="text-sky-400">"AAAA"</span>: [<span class="text-amber-300">"2606:4700:3034::ac43:8e54"</span>],`,
          `    <span class="text-sky-400">"MX"</span>: [{ <span class="text-sky-400">"exchange"</span>: <span class="text-amber-300">"mail.${host}"</span>, <span class="text-sky-400">"priority"</span>: <span class="text-violet-300">10</span> }],`,
          `    <span class="text-sky-400">"NS"</span>: [<span class="text-amber-300">"ns1.dns-edge.net"</span>, <span class="text-amber-300">"ns2.dns-edge.net"</span>]`,
          `  }`,
          `}`,
        ],
      },
      tcp: {
        endpoint: `GET /api/tcp?host=${host}&ports=80,443,5432`,
        curl: `curl "http://localhost:3002/api/tcp?host=${host}&ports=80,443,5432"`,
        status: '200 OK · 2/3 ABERTAS',
        latency: '32 ms',
        lines: [
          `{`,
          `  <span class="text-sky-400">"host"</span>: <span class="text-amber-300">"${host}"</span>,`,
          `  <span class="text-sky-400">"results"</span>: [`,
          `    { <span class="text-sky-400">"port"</span>: <span class="text-violet-300">80</span>,   <span class="text-sky-400">"open"</span>: <span class="text-emerald-400">true</span>,  <span class="text-sky-400">"latencyMs"</span>: <span class="text-violet-300">13</span> },`,
          `    { <span class="text-sky-400">"port"</span>: <span class="text-violet-300">443</span>,  <span class="text-sky-400">"open"</span>: <span class="text-emerald-400">true</span>,  <span class="text-sky-400">"latencyMs"</span>: <span class="text-violet-300">14</span> },`,
          `    { <span class="text-sky-400">"port"</span>: <span class="text-violet-300">5432</span>, <span class="text-sky-400">"open"</span>: <span class="text-rose-400">false</span>, <span class="text-sky-400">"reason"</span>: <span class="text-amber-300">"timeout"</span> }`,
          `  ]`,
          `}`,
        ],
      },
      tls: {
        endpoint: `GET /api/tls?host=${host}&port=443`,
        curl: `curl "http://localhost:3002/api/tls?host=${host}&port=443"`,
        status: '200 OK · CERTIFICADO VÁLIDO',
        latency: '27 ms',
        lines: [
          `{`,
          `  <span class="text-sky-400">"subject"</span>: <span class="text-amber-300">"CN=${host}"</span>,`,
          `  <span class="text-sky-400">"issuer"</span>: <span class="text-amber-300">"Let's Encrypt E6"</span>,`,
          `  <span class="text-sky-400">"protocol"</span>: <span class="text-emerald-400">"TLSv1.3"</span>,`,
          `  <span class="text-sky-400">"cipher"</span>: <span class="text-amber-300">"TLS_AES_256_GCM_SHA384"</span>,`,
          `  <span class="text-sky-400">"valid"</span>: <span class="text-emerald-400">true</span>,`,
          `  <span class="text-sky-400">"daysRemaining"</span>: <span class="text-emerald-400">84</span>,`,
          `  <span class="text-sky-400">"sans"</span>: [<span class="text-amber-300">"${host}"</span>, <span class="text-amber-300">"*.${host}"</span>]`,
          `}`,
        ],
      },
      speedtest: {
        endpoint: `GET /api/speedtest/stream`,
        curl: `curl -N "http://localhost:3002/api/speedtest/stream"`,
        status: 'SSE STREAM · ATIVO',
        latency: '12.4 ms',
        lines: [
          `{`,
          `  <span class="text-sky-400">"stage"</span>: <span class="text-emerald-400">"complete"</span>,`,
          `  <span class="text-sky-400">"pingMs"</span>: <span class="text-violet-300">12.4</span>,`,
          `  <span class="text-sky-400">"jitterMs"</span>: <span class="text-violet-300">1.8</span>,`,
          `  <span class="text-sky-400">"downloadMbps"</span>: <span class="text-emerald-400">486.2</span>,`,
          `  <span class="text-sky-400">"uploadMbps"</span>: <span class="text-sky-400">241.7</span>,`,
          `  <span class="text-sky-400">"packetLoss"</span>: <span class="text-emerald-400">"0%"</span>`,
          `}`,
        ],
      },
    };

    return payloads[mode] || payloads.audit;
  }

  function renderDemo(animate = false) {
    const host = sanitizeHost(demoHostInput ? demoHostInput.value : '');
    const data = buildDemoPayload(currentDemo, host);

    if (demoEndpointEl) demoEndpointEl.textContent = data.endpoint;
    if (demoCopyCurlBtn) demoCopyCurlBtn.dataset.copy = data.curl;

    if (animate && demoOutputEl && demoStatusEl) {
      demoStatusEl.textContent = 'EXECUTANDO...';
      demoOutputEl.innerHTML =
        '<span class="text-slate-400">// consultando módulo ' +
        currentDemo.toUpperCase() +
        ' para ' +
        host +
        '...</span>';
      setTimeout(() => {
        if (demoStatusEl) demoStatusEl.textContent = data.status;
        if (demoLatencyEl) demoLatencyEl.textContent = data.latency;
        if (demoOutputEl) demoOutputEl.innerHTML = data.lines.join('\n');
      }, 260);
    } else {
      if (demoStatusEl) demoStatusEl.textContent = data.status;
      if (demoLatencyEl) demoLatencyEl.textContent = data.latency;
      if (demoOutputEl) demoOutputEl.innerHTML = data.lines.join('\n');
    }
  }

  demoTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      currentDemo = tab.dataset.demo || 'audit';
      demoTabs.forEach((t) => t.classList.toggle('active', t === tab));
      renderDemo(true);
    });
  });

  if (demoRunBtn) {
    demoRunBtn.addEventListener('click', () => renderDemo(true));
  }

  if (demoHostInput) {
    demoHostInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        renderDemo(true);
      }
    });
  }

  renderDemo(false);

  // =========================================================================
  // 6. Quick Start Tabs
  // =========================================================================
  const qsTabBtns = document.querySelectorAll('.qs-tab-btn');
  const qsPanels = document.querySelectorAll('.qs-panel');

  qsTabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.qsTab;
      qsTabBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      qsPanels.forEach((panel) => {
        panel.classList.toggle('hidden', panel.dataset.qsPanel !== target);
      });
    });
  });

  // =========================================================================
  // 7. API Documentation Filter
  // =========================================================================
  const filterBtns = document.querySelectorAll('.filter-btn');
  const apiCards = document.querySelectorAll('.api-card');

  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const category = btn.dataset.filter;
      filterBtns.forEach((b) => b.classList.toggle('active', b === btn));
      apiCards.forEach((card) => {
        const match = category === 'all' || card.dataset.category === category;
        card.classList.toggle('hidden', !match);
      });
    });
  });

  // =========================================================================
  // 8. Copy-to-Clipboard Buttons with Toast Feedback
  // =========================================================================
  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.remove('opacity-0', 'translate-y-2', 'pointer-events-none');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add('opacity-0', 'translate-y-2', 'pointer-events-none');
    }, 2200);
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }

  document.querySelectorAll('[data-copy], [data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      let text = btn.dataset.copy || '';
      if (!text && btn.dataset.copyTarget) {
        const el = document.getElementById(btn.dataset.copyTarget);
        text = el ? el.textContent.trim() : '';
      }
      if (!text) return;

      try {
        await copyText(text);
        const original = btn.innerHTML;
        btn.dataset.copied = 'true';
        btn.innerHTML =
          '<svg class="w-3.5 h-3.5 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg><span>Copiado</span>';
        showToast('Comando copiado para a área de transferência');
        setTimeout(() => {
          btn.innerHTML = original;
          delete btn.dataset.copied;
        }, 1600);
      } catch {
        showToast('Não foi possível copiar automaticamente');
      }
    });
  });

  // End of IIFE
})();
