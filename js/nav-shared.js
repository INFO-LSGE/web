/* Menú de navegación e idiomas compartidos con la portada */
(function () {
  'use strict';

  /* --- IDIOMA COMPARTIDO --- */
  function applyLang(lang, announce) {
    try { localStorage.setItem('lsge-lang', lang); } catch (e) {}
    document.querySelectorAll('.lang-btn').forEach(function (b) {
      var active = b.dataset.lang === lang;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    document.documentElement.lang = lang;
    if (typeof I18N !== 'undefined') {
      var translations = I18N[lang] || I18N.es;
      document.querySelectorAll('[data-i18n]').forEach(function (el) {
        var key = el.getAttribute('data-i18n');
        if (translations[key]) el.innerHTML = translations[key];
      });
      document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
        var key = el.getAttribute('data-i18n-placeholder');
        if (translations[key]) el.placeholder = translations[key];
      });
    }
    if (announce) {
      var st = document.getElementById('a11yStatus');
      var names = { es: 'Español', fr: 'Français', fang: 'Fang', bubi: 'Bubi' };
      if (st) { st.textContent = ''; setTimeout(function () { st.textContent = 'Idioma cambiado a ' + (names[lang] || lang) + '.'; }, 40); }
    }
  }

  var langBtns = document.querySelectorAll('.lang-btn');
  if (langBtns.length) {
    var savedLang = 'es';
    try { savedLang = localStorage.getItem('lsge-lang') || 'es'; } catch (e) {}
    applyLang(savedLang, false);
    langBtns.forEach(function (btn) {
      btn.addEventListener('click', function () { applyLang(this.dataset.lang, true); });
    });
  }

  /* --- NAV Y MENÚ MÓVIL --- */
  var nav = document.getElementById('nav');
  var toggle = document.getElementById('navToggle');
  var links = document.getElementById('navLinks');
  if (!nav) return;

  function updateNav() { nav.classList.toggle('scrolled', window.scrollY > 20); }
  updateNav();
  window.addEventListener('scroll', updateNav, { passive: true });

  if (!toggle || !links) return;

  function setMenu(open) {
    toggle.classList.toggle('active', open);
    links.classList.toggle('active', open);
    document.body.style.overflow = open ? 'hidden' : '';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Cerrar menú de navegación' : 'Abrir menú de navegación');
  }

  toggle.addEventListener('click', function () {
    var open = !links.classList.contains('active');
    setMenu(open);
    if (open) {
      var first = links.querySelector('a, button');
      if (first) first.focus();
    }
  });

  links.querySelectorAll('a, button').forEach(function (link) {
    link.addEventListener('click', function () { setMenu(false); });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && links.classList.contains('active')) {
      setMenu(false);
      toggle.focus();
    }
  });
})();
