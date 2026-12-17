/*
 * LsgeAnalytics — Control de audiencia para web y diccionario LSGE
 * Registra: visitas, clics, horas/segundos activos de lectura, país/ciudad por IP,
 * signos más consultados y descargas de la App Android.
 * Compatible con Google Analytics 4 (si ga4Id está configurado) + Google Sheets (Audiencia_LSGE).
 */
(function () {
  'use strict';
  if (window.LsgeAnalytics) return;

  var cfg = window.LSGE_ANALYTICS_CONFIG || {};
  var GA4_ID = (cfg.ga4Id || '').trim();
  var ENDPOINT = (cfg.sheetsEndpoint || '').trim();

  var state = {
    sessionId: 'w_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36),
    page: location.pathname || '/',
    source: location.pathname.indexOf('/diccionario') !== -1 ? 'diccionario' : 'web',
    country: 'Desconocido',
    city: 'Desconocida',
    visitsToSend: 1,
    clicksToSend: 0,
    activeSecondsToSend: 0,
    downloadsToSend: 0,
    signViewsToSend: {},
    lastActivityAt: Date.now()
  };

  /* === 1. Google Analytics 4 (si está configurado ga4Id) === */
  function initGa4() {
    if (!GA4_ID || GA4_ID.indexOf('G-') !== 0) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA4_ID, { anonymize_ip: true });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA4_ID);
    document.head.appendChild(s);
  }

  function gaEvent(name, params) {
    if (typeof window.gtag === 'function' && GA4_ID) {
      window.gtag('event', name, params || {});
    }
  }

  /* === 2. País y ciudad por IP (cached por sesión, sin cookies) === */
  function loadGeo() {
    try {
      var cached = sessionStorage.getItem('lsge_geo_v1');
      if (cached) {
        var parsed = JSON.parse(cached);
        if (parsed && parsed.country) {
          state.country = parsed.country;
          state.city = parsed.city || 'Desconocida';
          return;
        }
      }
    } catch (e) {}

    if (location.protocol === 'file:' || !window.fetch) return;
    fetch('https://ipwho.is/?fields=success,country,city')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.success) {
          state.country = d.country || 'Desconocido';
          state.city = d.city || 'Desconocida';
          try {
            sessionStorage.setItem('lsge_geo_v1', JSON.stringify({ country: state.country, city: state.city }));
          } catch (e) {}
        }
      })
      .catch(function () {});
  }

  /* === 3. Tiempo real de lectura activa === */
  function markActive() {
    state.lastActivityAt = Date.now();
  }

  window.setInterval(function () {
    if (document.visibilityState === 'visible' && (Date.now() - state.lastActivityAt) < 60000) {
      state.activeSecondsToSend += 1;
    }
  }, 1000);

  ['click', 'scroll', 'keydown', 'mousemove', 'touchstart'].forEach(function (ev) {
    window.addEventListener(ev, markActive, { passive: true });
  });

  /* === 4. Clics y descargas APK === */
  document.addEventListener('click', function (e) {
    var target = e.target && e.target.closest ? e.target.closest('a, button, .signo-card') : null;
    if (!target) return;
    state.clicksToSend += 1;

    var dlType = target.getAttribute('data-lsge-download');
    if (dlType) {
      state.downloadsToSend += 1;
      gaEvent('app_download', { file_name: dlType, page_path: state.page });
      flush(true);
    }
  }, true);

  function trackSign(sign) {
    if (!sign) return;
    var key = sign.id || sign.g;
    if (!key) return;
    if (!state.signViewsToSend[key]) {
      state.signViewsToSend[key] = { glosa: sign.g || key, count: 0 };
    }
    state.signViewsToSend[key].count += 1;
    gaEvent('sign_view', { sign_id: key, sign_glosa: sign.g || key });
  }

  /* === 5. Envío a Google Sheets (Audiencia_LSGE) === */
  function hasPending() {
    if (state.visitsToSend > 0 || state.clicksToSend > 0 || state.activeSecondsToSend > 0 || state.downloadsToSend > 0) {
      return true;
    }
    return Object.keys(state.signViewsToSend).length > 0;
  }

  function flush(force) {
    if (!ENDPOINT || location.protocol === 'file:') return;
    if (!force && !hasPending()) return;

    var payload = {
      action: 'analytics',
      source: state.source,
      page: state.page,
      country: state.country,
      city: state.city,
      visits: state.visitsToSend,
      clicks: state.clicksToSend,
      activeSeconds: state.activeSecondsToSend,
      downloads: state.downloadsToSend,
      signViews: state.signViewsToSend,
      sessionId: state.sessionId
    };

    state.visitsToSend = 0;
    state.clicksToSend = 0;
    state.activeSecondsToSend = 0;
    state.downloadsToSend = 0;
    state.signViewsToSend = {};

    var body = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
        if (navigator.sendBeacon(ENDPOINT, blob)) return;
      }
    } catch (e) {}

    if (window.fetch) {
      fetch(ENDPOINT, {
        method: 'POST',
        mode: 'no-cors',
        keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: body
      }).catch(function () {});
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush(false);
  });
  window.addEventListener('pagehide', function () { flush(false); });
  window.setInterval(function () {
    if (state.activeSecondsToSend >= 30 || state.visitsToSend > 0) flush(false);
  }, 45000);

  initGa4();
  loadGeo();
  window.setTimeout(function () { flush(false); }, 3500);

  window.LsgeAnalytics = {
    trackSign: trackSign,
    flush: function () { flush(true); }
  };
})();
