/*
 * LsgeDict — Motor de búsqueda del Diccionario Visual LSGE
 * v2.1 — Buscador insensible a tildes, catálogo unificado y reproductor YouTube
 */
var LsgeDict = (function() {
  'use strict';

  /* === STATE === */
  var data = typeof SIGNOS !== 'undefined' ? SIGNOS : [];
  var activeCat = 'all';
  var onlyVideo = false;
  var searchQuery = '';
  var debounceTimer = null;
  var currentSign = null;
  var categories = [];
  var totalShown = 0;

  var CAT_ICONS = {
    saludos: 'waving_hand',
    familia: 'family_restroom',
    comida: 'restaurant',
    verbos: 'directions_run',
    tiempo: 'schedule',
    colores: 'palette',
    numeros: '123',
    lugares: 'location_on',
    adjetivos: 'auto_awesome',
    animales: 'pets',
    casa: 'home',
    cuerpo: 'favorite',
    escuela: 'school',
    naturaleza: 'park',
    profesiones: 'work',
    ropa: 'checkroom',
    transporte: 'directions_bus',
    otros: 'category'
  };

  var CAT_LABELS = {
    saludos: 'Saludos',
    familia: 'Familia y personas',
    comida: 'Alimentos y bebida',
    verbos: 'Verbos',
    tiempo: 'Tiempo y clima',
    colores: 'Colores, formas y números',
    numeros: 'Números',
    lugares: 'Lugares',
    adjetivos: 'Adjetivos',
    animales: 'Animales',
    casa: 'Casa',
    cuerpo: 'Cuerpo y salud',
    escuela: 'Escuela',
    naturaleza: 'Naturaleza',
    profesiones: 'Profesiones',
    ropa: 'Ropa',
    transporte: 'Transporte',
    otros: 'Otros'
  };

  function norm(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hasVideo(s) {
    return Boolean(s && (s.youtubeId || s.video));
  }

  function ytThumb(s) {
    if (!s || !s.youtubeId) return '';
    return s.thumbnailUrl || ('https://i.ytimg.com/vi/' + s.youtubeId + '/hqdefault.jpg');
  }

  function ytUrl(s) {
    if (!s || !s.youtubeId) return '';
    return s.youtubeUrl || ('https://www.youtube.com/watch?v=' + s.youtubeId);
  }

  var ytPlayer = null;
  var ytLoopTimer = null;
  var ytApiCallbacks = [];
  var ytApiLoading = false;

  function loadYtApi(cb) {
    if (window.YT && window.YT.Player) { cb(); return; }
    ytApiCallbacks.push(cb);
    if (ytApiLoading) return;
    ytApiLoading = true;
    var prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = function() {
      if (typeof prevReady === 'function') prevReady();
      var list = ytApiCallbacks.slice();
      ytApiCallbacks = [];
      list.forEach(function(fn) { try { fn(); } catch (e) {} });
    };
    var tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  }

  function destroyYtPlayer() {
    if (ytLoopTimer) {
      clearInterval(ytLoopTimer);
      ytLoopTimer = null;
    }
    if (ytPlayer && typeof ytPlayer.destroy === 'function') {
      try { ytPlayer.destroy(); } catch (e) {}
    }
    ytPlayer = null;
    if (els.modalYt) els.modalYt.innerHTML = '';
  }

  function mountYtPlayer(s) {
    destroyYtPlayer();
    if (!els.modalYt || !s || !s.youtubeId) return;
    var videoId = s.youtubeId;
    els.modalYt.hidden = false;
    els.modalYt.innerHTML =
      '<div id="modalYtTarget"></div>' +
      '<div class="modal__yt-shield" aria-hidden="true" oncontextmenu="return false"></div>';

    loadYtApi(function() {
      if (!currentSign || currentSign.youtubeId !== videoId) return;
      var target = document.getElementById('modalYtTarget');
      if (!target) return;
      ytPlayer = new window.YT.Player(target, {
        host: 'https://www.youtube-nocookie.com',
        videoId: videoId,
        playerVars: {
          autoplay: 1,
          mute: 1,
          controls: 0,
          disablekb: 1,
          fs: 0,
          rel: 0,
          iv_load_policy: 3,
          playsinline: 1
        },
        events: {
          onReady: function(ev) {
            var iframe = ev.target.getIframe && ev.target.getIframe();
            if (iframe) {
              iframe.setAttribute('tabindex', '-1');
              iframe.setAttribute('title', (s.g || 'LSGE') + ' (LSGE)');
            }
            ev.target.mute();
            ev.target.playVideo();
            ytLoopTimer = setInterval(function() {
              if (!ytPlayer || typeof ytPlayer.getDuration !== 'function') return;
              var dur = ytPlayer.getDuration();
              var cur = ytPlayer.getCurrentTime();
              if (dur > 0.5 && cur >= dur - 0.18) {
                ytPlayer.seekTo(0, true);
                ytPlayer.playVideo();
              }
            }, 120);
          },
          onStateChange: function(ev) {
            if (ev.data === window.YT.PlayerState.ENDED) {
              ev.target.seekTo(0, true);
              ev.target.playVideo();
            }
          }
        }
      });
    });
  }

  /* === DOM refs === */
  var els = {};
  function cache() {
    els.grid = document.getElementById('signosGrid');
    els.search = document.getElementById('searchInput');
    els.suggestions = document.getElementById('suggestions');
    els.empty = document.getElementById('emptyState');
    els.stats = document.getElementById('searchStats');
    els.statsText = document.getElementById('statsText');
    els.cats = document.getElementById('categoryFilters');
    els.resultCount = document.getElementById('resultCount');
    els.signCount = document.getElementById('signCount');
    els.dictKicker = document.getElementById('dictKicker');
    els.tltp = document.getElementById('tltp');
    els.tltpGlosa = document.getElementById('tltpGlosa');
    els.tltpParams = document.getElementById('tltpParams');
    els.tltpVid = document.getElementById('tltpVid');
    els.tltpVideo = document.getElementById('tltpVideo');
    els.tltpThumb = document.getElementById('tltpThumb');
    els.tltpYtBadge = document.getElementById('tltpYtBadge');
    els.tltpPlaceholder = document.getElementById('tltpPlaceholder');
    els.modal = document.getElementById('modal');
    els.modalOverlay = document.getElementById('modalOverlay');
    els.modalYt = document.getElementById('modalYt');
    els.testResult = document.getElementById('testResult');
  }

  /* === VALIDATE DATA === */
  function validateData() {
    if (!Array.isArray(data)) { console.error('SIGNOS no es un array'); return false; }
    var errors = [];
    var seen = {};
    data.forEach(function(s, i) {
      if (!s.g) errors.push('Falta glosa en índice ' + i);
      if (!s.cat) errors.push('Falta cat en ' + (s.g || i));
      var k = s.g ? norm(s.g) : '';
      if (k && seen[k]) errors.push('Duplicado: ' + s.g);
      if (k) seen[k] = 1;
    });
    if (errors.length) { console.warn('Validación:', errors); }
    return errors.length === 0;
  }

  /* === EXTRACT CATEGORIES === */
  function extractCats() {
    var set = {};
    data.forEach(function(s) { if (s.cat) set[s.cat] = 1; });
    categories = Object.keys(set).sort();
  }

  function updateKicker() {
    if (!els.dictKicker) return;
    var ytCount = data.filter(function(s) { return Boolean(s.youtubeId); }).length;
    els.dictKicker.textContent = data.length + ' signos documentados · ' + ytCount + ' con vídeo en YouTube · LSGE';
  }

  /* === BUILD CATEGORY BUTTONS === */
  function buildCats() {
    if (!els.cats) return;
    var ytCount = data.filter(function(s) { return Boolean(s.youtubeId); }).length;
    function btnHtml(cat, icon, label, active, extraClass) {
      return '<button class="cat-btn' + (extraClass ? ' ' + extraClass : '') + (active ? ' active' : '') + '" data-cat="' + esc(cat) + '">' +
        '<span class="material-symbols-outlined" aria-hidden="true">' + icon + '</span> ' + esc(label) + '</button>';
    }
    var html = btnHtml('all', 'apps', 'Todos (' + data.length + ')', true, '');
    if (ytCount > 0) {
      html += '<button class="cat-btn cat-btn--video" id="videoOnlyBtn" type="button" aria-pressed="false">' +
        '<span class="material-symbols-outlined" aria-hidden="true">play_circle</span> Con vídeo YouTube (' + ytCount + ')</button>';
    }
    categories.forEach(function(c) {
      html += btnHtml(c, CAT_ICONS[c] || 'label', CAT_LABELS[c] || c, false, '');
    });
    els.cats.innerHTML = html;

    els.cats.querySelectorAll('.cat-btn[data-cat]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        els.cats.querySelectorAll('.cat-btn[data-cat]').forEach(function(b) { b.classList.remove('active'); });
        this.classList.add('active');
        activeCat = this.dataset.cat;
        render();
      });
    });

    var vBtn = document.getElementById('videoOnlyBtn');
    if (vBtn) {
      vBtn.addEventListener('click', function() {
        onlyVideo = !onlyVideo;
        this.classList.toggle('active', onlyVideo);
        this.setAttribute('aria-pressed', String(onlyVideo));
        render();
      });
    }
  }

  /* === FILTER & RANK === */
  function scoreSign(s, qNorm) {
    if (!qNorm) return 1;
    var gNorm = norm(s.g);
    var defNorm = norm(s.def);
    var idNorm = norm(s.id);
    var catNorm = norm(CAT_LABELS[s.cat] || s.cat);
    if (gNorm === qNorm || idNorm === qNorm) return 100;
    if (gNorm.indexOf(qNorm) === 0) return 80;
    if (gNorm.indexOf(qNorm) !== -1) return 60;
    if (catNorm.indexOf(qNorm) !== -1 || defNorm.indexOf(qNorm) !== -1 || idNorm.indexOf(qNorm) !== -1) return 30;
    return 0;
  }

  function filter() {
    var qNorm = norm(searchQuery);
    var scored = [];
    data.forEach(function(s) {
      if (activeCat !== 'all' && s.cat !== activeCat) return;
      if (onlyVideo && !s.youtubeId) return;
      var sc = scoreSign(s, qNorm);
      if (sc > 0) scored.push({ s: s, sc: sc });
    });
    scored.sort(function(a, b) {
      if (b.sc !== a.sc) return b.sc - a.sc;
      var aYt = a.s.youtubeId ? 1 : 0;
      var bYt = b.s.youtubeId ? 1 : 0;
      if (bYt !== aYt) return bYt - aYt;
      return (a.s.id || a.s.g).localeCompare(b.s.id || b.s.g);
    });
    return scored.map(function(x) { return x.s; });
  }

  /* === RENDER GRID === */
  function render() {
    if (!els.grid) return;
    var results = filter();
    totalShown = results.length;
    els.grid.innerHTML = '';

    if (!results.length) {
      if (els.empty) els.empty.style.display = 'block';
      if (els.stats) els.stats.style.display = 'none';
      if (els.resultCount) els.resultCount.textContent = '';
      return;
    }
    if (els.empty) els.empty.style.display = 'none';

    var frag = document.createDocumentFragment();
    results.forEach(function(s) {
      var card = document.createElement('div');
      var hasYt = Boolean(s.youtubeId);
      card.className = 'signo-card' + (hasYt ? ' signo-card--yt' : '');
      card.setAttribute('data-g', s.g);
      card.setAttribute('data-idx', data.indexOf(s));
      card.setAttribute('tabindex', '0');
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', 'Ver ficha de ' + s.g);
      var catLabel = CAT_LABELS[s.cat] || s.cat;
      var badgeHtml = hasYt
        ? '<span class="signo-card__yt-badge">▶ YouTube</span>'
        : '';
      var hintIcon = hasYt ? 'play_circle' : (s.video ? 'videocam' : 'edit_note');
      var hintText = hasYt ? 'Clic para ver el vídeo LSGE' : (s.video ? 'Pasa el cursor para ver el signo' : 'Clic para ver ficha');
      card.innerHTML =
        '<div class="signo-card__top">' +
          '<div class="signo-card__icon" aria-hidden="true">' + esc(s.icon || '🤟') + '</div>' +
          '<div><div class="signo-card__glosa">' + esc(s.g) + '</div><div class="signo-card__cat">' + esc(catLabel) + '</div></div>' +
          badgeHtml +
        '</div>' +
        '<div class="signo-card__def">' + esc(s.def || '') + '</div>' +
        '<div class="signo-card__hint"><span class="material-symbols-outlined" aria-hidden="true">' + hintIcon + '</span> ' + esc(hintText) + '</div>';
      card.addEventListener('mouseenter', function(e) { showTooltip(s, e); });
      card.addEventListener('mouseleave', hideTooltip);
      card.addEventListener('mousemove', function(e) { moveTooltip(e); });
      card.addEventListener('click', function() { openDetail(s); });
      card.addEventListener('focus', function(e) {
        var r = e.target.getBoundingClientRect();
        showTooltip(s, { clientX: r.left, clientY: r.top });
      });
      card.addEventListener('blur', hideTooltip);
      card.addEventListener('keydown', function(e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(s); }
      });
      frag.appendChild(card);
    });
    els.grid.appendChild(frag);

    if (els.resultCount) els.resultCount.textContent = totalShown + ' de ' + data.length + ' signos mostrados';
    if (els.signCount) els.signCount.textContent = totalShown + ' / ' + data.length;
    updateStats(results.length);
  }

  /* === UPDATE STATS === */
  function updateStats(n) {
    if (!els.stats) return;
    if (n < data.length || searchQuery || onlyVideo || activeCat !== 'all') {
      els.stats.style.display = 'block';
      els.statsText.textContent = n + ' resultado' + (n !== 1 ? 's' : '') + (searchQuery ? ' para "' + searchQuery + '"' : '');
    } else {
      els.stats.style.display = 'none';
    }
  }

  /* === SEARCH WITH DEBOUNCE & AUTOCOMPLETE === */
  function onSearchInput() {
    var val = els.search.value.trim();
    if (val === searchQuery) return;
    searchQuery = val;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function() {
      render();
      showSuggestions();
    }, 150);
  }

  function showSuggestions() {
    if (!els.suggestions) return;
    var qNorm = norm(searchQuery);
    if (!qNorm) { closeSuggestions(); return; }
    var matches = [];
    data.forEach(function(s) {
      var sc = scoreSign(s, qNorm);
      if (sc >= 60) matches.push({ s: s, sc: sc });
    });
    matches.sort(function(a, b) {
      if (b.sc !== a.sc) return b.sc - a.sc;
      return (b.s.youtubeId ? 1 : 0) - (a.s.youtubeId ? 1 : 0);
    });
    matches = matches.slice(0, 6).map(function(x) { return x.s; });

    if (!matches.length) { closeSuggestions(); return; }

    var html = '';
    matches.forEach(function(s, i) {
      var catLabel = CAT_LABELS[s.cat] || s.cat;
      html += '<div class="suggestion-item" role="option" id="sugg-' + i + '" aria-selected="false" data-idx="' + data.indexOf(s) + '" data-i="' + i + '">' +
                '<span class="suggestion-icon" aria-hidden="true">' + esc(s.icon || '🤟') + '</span>' +
                '<span class="suggestion-text">' + esc(s.g) + (s.youtubeId ? ' ▶' : '') + '</span>' +
                '<span class="suggestion-cat">' + esc(catLabel) + '</span>' +
              '</div>';
    });
    els.suggestions.innerHTML = html;
    els.suggestions.style.display = 'block';
    els.suggestions.removeAttribute('hidden');
    suggIndex = -1;
    if (els.search) els.search.setAttribute('aria-expanded', 'true');

    els.suggestions.querySelectorAll('.suggestion-item').forEach(function(item) {
      item.addEventListener('click', function() { chooseSuggestion(parseInt(this.dataset.idx, 10)); });
    });
  }

  var suggIndex = -1;

  function closeSuggestions() {
    if (!els.suggestions) return;
    els.suggestions.innerHTML = '';
    els.suggestions.style.display = 'none';
    els.suggestions.setAttribute('hidden', '');
    suggIndex = -1;
    if (els.search) {
      els.search.setAttribute('aria-expanded', 'false');
      els.search.removeAttribute('aria-activedescendant');
    }
  }

  function highlightSuggestion(i) {
    var items = els.suggestions.querySelectorAll('.suggestion-item');
    if (!items.length) return;
    if (i < 0) i = items.length - 1;
    if (i >= items.length) i = 0;
    suggIndex = i;
    items.forEach(function(el, n) {
      var on = n === i;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-selected', String(on));
    });
    els.search.setAttribute('aria-activedescendant', items[i].id);
  }

  function chooseSuggestion(idx) {
    var sign = data[idx];
    if (!sign) return;
    searchQuery = sign.g;
    els.search.value = sign.g;
    closeSuggestions();
    render();
    openDetail(sign);
  }

  /* === TOOLTIP === */
  var tipTimeout = null;
  function showTooltip(s, e) {
    if (tipTimeout) clearTimeout(tipTimeout);
    currentSign = s;
    els.tltpGlosa.textContent = s.g;
    if (s.cm || s.loc || s.mov || s.op) {
      els.tltpParams.innerHTML =
        '<strong>CM:</strong> ' + esc(s.cm || '—') + ' | <strong>LOC:</strong> ' + esc(s.loc || '—') + '<br>' +
        '<strong>MOV:</strong> ' + esc(s.mov || '—') + ' | <strong>OP:</strong> ' + esc(s.op || '—') +
        (s.cnm ? ' | <strong>CNM:</strong> ' + esc(s.cnm) : '');
    } else {
      els.tltpParams.innerHTML =
        '<strong>Categoría:</strong> ' + esc(CAT_LABELS[s.cat] || s.cat) +
        (s.id ? ' | <strong>Código:</strong> ' + esc(s.id) : '');
    }
    els.tltpPlaceholder.textContent = s.icon || '🤟';

    if (s.youtubeId) {
      els.tltpVideo.pause();
      els.tltpVideo.style.display = 'none';
      els.tltpPlaceholder.style.display = 'none';
      if (els.tltpThumb) {
        els.tltpThumb.src = ytThumb(s);
        els.tltpThumb.hidden = false;
      }
      if (els.tltpYtBadge) els.tltpYtBadge.hidden = false;
    } else if (s.video) {
      if (els.tltpThumb) els.tltpThumb.hidden = true;
      if (els.tltpYtBadge) els.tltpYtBadge.hidden = true;
      els.tltpVideo.style.display = 'block';
      els.tltpPlaceholder.style.display = 'none';
      var src = els.tltpVideo.querySelector('source');
      src.src = '../videos/' + s.video;
      els.tltpVideo.load();
      els.tltpVideo.play().catch(function(){});
    } else {
      if (els.tltpThumb) els.tltpThumb.hidden = true;
      if (els.tltpYtBadge) els.tltpYtBadge.hidden = true;
      els.tltpVideo.style.display = 'none';
      els.tltpPlaceholder.style.display = 'flex';
      els.tltpVideo.pause();
    }
    els.tltp.classList.add('visible');
    els.tltp.removeAttribute('inert');
    var detailBtn = document.getElementById('tltpDetailBtn');
    if (detailBtn) detailBtn.removeAttribute('tabindex');
    moveTooltip(e);
  }

  function hideTooltip() {
    tipTimeout = setTimeout(function() {
      els.tltp.classList.remove('visible');
      els.tltp.setAttribute('inert', '');
      var detailBtn = document.getElementById('tltpDetailBtn');
      if (detailBtn) detailBtn.setAttribute('tabindex', '-1');
      if (els.tltpVideo) els.tltpVideo.pause();
    }, 200);
  }

  function moveTooltip(e) {
    var x = e.clientX + 20, y = e.clientY - 240;
    if (y < 5) y = 5;
    if (x + 300 > window.innerWidth) x = e.clientX - 310;
    els.tltp.style.left = x + 'px';
    els.tltp.style.top = y + 'px';
  }

  /* === MODAL DETAIL === */
  var lastFocused = null;
  function openDetail(s) {
    s = s || currentSign;
    if (!s) return;
    currentSign = s;
    lastFocused = document.activeElement;
    if (window.LsgeAnalytics && typeof window.LsgeAnalytics.trackSign === 'function') {
      window.LsgeAnalytics.trackSign(s);
    }
    document.getElementById('modalGlosa').textContent = s.g;
    var modalCat = document.querySelector('.modal__cat');
    if (modalCat) modalCat.textContent = (CAT_LABELS[s.cat] || s.cat) + (s.id ? ' · ' + s.id : '');
    document.getElementById('modalCM').textContent = s.cm || '—';
    document.getElementById('modalLOC').textContent = s.loc || '—';
    document.getElementById('modalMOV').textContent = s.mov || '—';
    document.getElementById('modalOP').textContent = s.op || '—';
    document.getElementById('modalCNM').textContent = s.cnm || '—';
    document.getElementById('modalDef').textContent = s.def || '—';

    var overlay = document.getElementById('modalOverlay');
    overlay.style.display = 'flex';
    overlay.removeAttribute('aria-hidden');
    document.body.style.overflow = 'hidden';
    var closeBtn = document.querySelector('.modal__close');
    if (closeBtn) closeBtn.focus();

    var mv = document.getElementById('modalVideo');
    var mp = document.getElementById('modalPlaceholder');
    destroyYtPlayer();

    if (s.youtubeId && els.modalYt) {
      mv.pause();
      mv.style.display = 'none';
      mp.style.display = 'none';
      mountYtPlayer(s);
    } else if (s.video) {
      if (els.modalYt) els.modalYt.hidden = true;
      mp.style.display = 'none';
      mv.style.display = 'block';
      mv.querySelector('source').src = '../videos/' + s.video;
      mv.load();
      mv.play().catch(function(){});
    } else {
      if (els.modalYt) els.modalYt.hidden = true;
      mv.style.display = 'none';
      mp.style.display = 'flex';
      mp.textContent = s.icon || '🤟';
    }
  }

  function closeDetail() {
    var overlay = document.getElementById('modalOverlay');
    overlay.style.display = 'none';
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    var mv = document.getElementById('modalVideo');
    if (mv) mv.pause();
    destroyYtPlayer();
    if (els.modalYt) els.modalYt.hidden = true;
    currentSign = null;
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  /* Trampa de foco en la ficha del signo */
  function trapModalFocus(e) {
    if (e.key !== 'Tab' || !els.modalOverlay || els.modalOverlay.style.display !== 'flex') return;
    var f = els.modalOverlay.querySelectorAll('button, [href], video, iframe, [tabindex]:not([tabindex="-1"])');
    f = Array.prototype.filter.call(f, function(el) { return el.offsetParent !== null; });
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  /* === EXPORT === */
  function exportData() {
    console.table(data);
    alert('Datos exportados a la consola. Pulsa F12 > Console para verlos.');
  }

  /* === RESET === */
  function reset() {
    if (els.search) els.search.value = '';
    searchQuery = '';
    activeCat = 'all';
    onlyVideo = false;
    if (els.cats) {
      els.cats.querySelectorAll('.cat-btn[data-cat]').forEach(function(b) {
        b.classList.toggle('active', b.dataset.cat === 'all');
      });
      var vBtn = document.getElementById('videoOnlyBtn');
      if (vBtn) {
        vBtn.classList.remove('active');
        vBtn.setAttribute('aria-pressed', 'false');
      }
    }
    render();
  }

  /* === TESTS === */
  function runTests() {
    var passed = 0, failed = 0, logs = [];
    function t(desc, fn) {
      try { fn(); passed++; logs.push('✅ ' + desc); }
      catch(e) { failed++; logs.push('❌ ' + desc + ' — ' + e.message); }
    }
    t('SIGNOS es array', function() { if (!Array.isArray(data) || !data.length) throw new Error('SIGNOS vacío o inválido'); });
    t('Cada signo tiene glosa', function() { data.forEach(function(s, i) { if (!s.g) throw new Error('índice ' + i + ' sin glosa'); }); });
    t('Cada signo tiene categoría', function() { data.forEach(function(s) { if (!s.cat) throw new Error(s.g + ' sin categoría'); }); });
    t('No hay glosas duplicadas', function() { var m = {}; data.forEach(function(s) { var k = norm(s.g); if (m[k]) throw new Error(s.g + ' duplicado'); m[k] = 1; }); });
    t('Grid renderiza', function() { if (!document.getElementById('signosGrid')) throw new Error('Grid no encontrado'); });
    t('Buscador existe', function() { if (!document.getElementById('searchInput')) throw new Error('Input no encontrado'); });
    t('Tooltip existe', function() { if (!document.getElementById('tltp')) throw new Error('Tooltip no encontrado'); });

    var msg = passed + '/' + (passed + failed) + ' tests pasados';
    if (els.testResult) els.testResult.textContent = failed ? msg + ' (' + failed + ' fallos)' : msg;
    alert(msg + '\n\n' + logs.join('\n'));
    console.log('=== LSGE DICT TESTS ===\n' + logs.join('\n'));
  }

  /* === KEYBOARD === */
  function onKey(e) {
    if (e.key === 'Escape') {
      if (els.suggestions && els.suggestions.style.display === 'block') {
        closeSuggestions();
      } else if (els.modalOverlay && els.modalOverlay.style.display === 'flex') {
        closeDetail();
      } else if (els.tltp) {
        els.tltp.classList.remove('visible');
        if (els.tltpVideo) els.tltpVideo.pause();
      }
    }
  }

  /* === CLICK OUTSIDE === */
  function onClickOutside(e) {
    if (els.suggestions && !e.target.closest('.search-box')) {
      closeSuggestions();
    }
  }

  /* === INIT === */
  function init() {
    cache();
    if (!els.grid) { console.error('LsgeDict: grid no encontrado'); return; }
    if (!validateData()) { console.warn('LsgeDict: datos con errores, ver consola'); }
    extractCats();
    updateKicker();
    buildCats();
    render();

    if (els.search) {
      els.search.addEventListener('input', onSearchInput);
      els.search.addEventListener('focus', function() { if (searchQuery) showSuggestions(); });
      els.search.addEventListener('keydown', function(e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          if (els.suggestions.style.display !== 'block') return;
          e.preventDefault();
          highlightSuggestion(suggIndex + (e.key === 'ArrowDown' ? 1 : -1));
          return;
        }
        if (e.key === 'Enter' && suggIndex >= 0) {
          e.preventDefault();
          var active = els.suggestions.querySelectorAll('.suggestion-item')[suggIndex];
          if (active) chooseSuggestion(parseInt(active.dataset.idx, 10));
          return;
        }
        if (e.key === 'Escape' && els.suggestions.style.display === 'block') {
          e.stopPropagation();
          closeSuggestions();
          els.search.focus();
        }
      });
    }

    if (els.tltp) {
      els.tltp.addEventListener('mouseenter', function() { if (tipTimeout) clearTimeout(tipTimeout); });
      els.tltp.addEventListener('mouseleave', function() {
        els.tltp.classList.remove('visible');
        els.tltp.setAttribute('inert', '');
        var detailBtn = document.getElementById('tltpDetailBtn');
        if (detailBtn) detailBtn.setAttribute('tabindex', '-1');
        if (els.tltpVideo) els.tltpVideo.pause();
      });
    }

    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClickOutside);
    if (els.modalOverlay) {
      els.modalOverlay.addEventListener('click', function(e) { if (e.target === this) closeDetail(); });
      els.modalOverlay.addEventListener('keydown', trapModalFocus);
      els.modalOverlay.setAttribute('aria-hidden', 'true');
    }
    var modalVidEl = document.getElementById('modalVid');
    if (modalVidEl) {
      modalVidEl.addEventListener('contextmenu', function(e) { e.preventDefault(); });
    }

    if (els.tltpVideo) {
      els.tltpVideo.addEventListener('error', function() {
        if (!currentSign || !currentSign.youtubeId) {
          els.tltpVideo.style.display = 'none';
          els.tltpPlaceholder.style.display = 'flex';
        }
      });
    }
    var modalVideoEl = document.getElementById('modalVideo');
    if (modalVideoEl) {
      modalVideoEl.addEventListener('error', function() {
        if (!currentSign || !currentSign.youtubeId) {
          var mp = document.getElementById('modalPlaceholder');
          modalVideoEl.style.display = 'none';
          mp.style.display = 'flex';
          mp.textContent = (currentSign && currentSign.icon) || '🤟';
        }
      });
    }

    setTimeout(runSilentTests, 500);
  }

  function runSilentTests() {
    try {
      if (!Array.isArray(data) || !data.length) throw new Error('Datos');
      data.forEach(function(s) { if (!s.g) throw new Error('Glosa'); });
    } catch(e) { console.error('LsgeDict test: ' + e.message); }
  }

  return {
    init: init, reset: reset,
    openDetail: openDetail, closeDetail: closeDetail,
    exportData: exportData, runTests: runTests
  };
})();

document.addEventListener('DOMContentLoaded', function() { LsgeDict.init(); });
