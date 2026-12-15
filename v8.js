/* arde v8 · comportamiento mínimo: titulares al píxel, menú, hoja de la puerta, fechas reales de las noches,
   manifiesto que se enciende, barra de acción inferior y mapa a pedido. Sin librerías. */
(function () {
  'use strict';
  var d = document, w = window, root = d.documentElement;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var reduce = w.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* --- LOCKUP: la línea de Archivo Black mide exactamente lo mismo que la de Deformica --- */
  function fitLocks() {
    $$('.lock').forEach(function (l) {
      var ab = $('.ab', l), df = $('.df', l);
      if (!ab || !df) return;
      ab.style.fontSize = '';
      var wd = df.getBoundingClientRect().width, wa = ab.getBoundingClientRect().width;
      if (!wd || !wa) return;
      /* tamaño con el que la línea de arriba mide lo mismo que la de abajo; data-abw la acorta a propósito */
      var size = parseFloat(getComputedStyle(ab).fontSize) * wd / wa * parseFloat(l.dataset.abw || 1);
      var cap = parseFloat(l.dataset.cap || 0);            /* tope: fracción del tamaño de la Deformica */
      if (cap) size = Math.min(size, parseFloat(getComputedStyle(df).fontSize) * cap);
      ab.style.fontSize = size.toFixed(2) + 'px';
    });
    /* apertura: las tres noches miden lo que mide el titular, de la altura de mayúsculas a la línea base */
    var op = $('.open-panel'), ol = op && $('.open-lock .lock', op);
    if (ol) op.style.setProperty('--lock-h', Math.round(ol.getBoundingClientRect().height) + 'px');
  }
  (d.fonts && d.fonts.ready ? d.fonts.ready : Promise.resolve()).then(fitLocks);
  w.addEventListener('load', fitLocks);
  var rz; w.addEventListener('resize', function () { cancelAnimationFrame(rz); rz = requestAnimationFrame(fitLocks); });

  /* --- menú móvil: hoja a pantalla completa; la página de atrás no se mueve --- */
  var menu = $('#menu'), mbtn = $('#menu-btn');
  function setMenu(open) {
    if (!menu || !mbtn) return;
    menu.classList.toggle('open', open);
    root.classList.toggle('menu-on', open);
    mbtn.setAttribute('aria-expanded', String(open));
    mbtn.textContent = open ? 'Cerrar' : 'Menú';
  }
  if (mbtn) mbtn.addEventListener('click', function () { setMenu(!menu.classList.contains('open')); });
  if (menu) $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  w.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  w.addEventListener('resize', function () { if (w.innerWidth >= 900) setMenu(false); });

  /* --- hoja de la puerta --- */
  var sheet = $('#door');
  if (sheet && sheet.showModal) {
    $$('[data-door]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); setMenu(false); sheet.showModal(); }); });
    $$('[data-door-close]', sheet).forEach(function (b) { b.addEventListener('click', function () { sheet.close(); }); });
    sheet.addEventListener('click', function (e) { if (e.target === sheet) sheet.close(); });
  }

  /* --- fechas reales: la próxima noche de cada día, en hora de Santo Domingo --- */
  var DAY = { jueves: 4, viernes: 5, sabado: 6 };
  function today() {
    var p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santo_Domingo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    /* primera noche: hasta ese día no se ofrece ninguna fecha anterior (config.js → desde: "AAAA-MM-DD") */
    var desde = String((w.ARDE_CONFIG || {}).desde || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(desde) && desde > p) p = desde;
    return new Date(p + 'T12:00:00');
  }
  function nextDate(day) { var t = today(); t.setDate(t.getDate() + (DAY[day] - t.getDay() + 7) % 7); return t; }
  function fmt(dt) {
    return new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short' }).format(dt).replace('.', '');
  }
  w.ardeDates = { next: nextDate, fmt: fmt, today: today, DAY: DAY };
  var soon = null;
  $$('[data-next]').forEach(function (el) {
    var dt = nextDate(el.dataset.next);
    el.textContent = fmt(dt);
    el.setAttribute('datetime', dt.toISOString().slice(0, 10));
    if (!soon || dt < soon.dt) soon = { dt: dt, day: el.dataset.next };
  });
  if (soon) $$('.ncard[data-night="' + soon.day + '"]').forEach(function (el) { el.classList.add('is-next'); });

  /* --- manifiesto: cada fila se enciende al cruzar el 65% de la pantalla; solo cambia el color --- */
  var lines = $$('.mf-row');
  if (lines.length) {
    if (reduce || !('IntersectionObserver' in w)) lines.forEach(function (r) { r.classList.add('on'); });
    else {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) e.target.classList.add('on'); else if (e.boundingClientRect.top > 0) e.target.classList.remove('on'); });
      }, { rootMargin: '0px 0px -35% 0px', threshold: 0 });
      lines.forEach(function (r) { io.observe(r); });
    }
  }

  /* --- barra de acción inferior (móvil): nunca al cargar; se esconde si hay en pantalla otra acción igual o el pie --- */
  var bbar = $('#bbar');
  if (bbar && 'IntersectionObserver' in w) {
    var seen = [], targets = $$('main a.act[href^="mesas.html"], .foot');
    var paintBar = function () { bbar.classList.toggle('show', seen.length === 0 && w.scrollY > 40); };
    var bio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { var k = seen.indexOf(e.target); if (e.isIntersecting && k < 0) seen.push(e.target); else if (!e.isIntersecting && k >= 0) seen.splice(k, 1); });
      paintBar();
    }, { rootMargin: '-44px 0px 0px 0px' });
    targets.forEach(function (a) { bio.observe(a); });
    w.addEventListener('scroll', paintBar, { passive: true });
    paintBar();
  }

  /* --- mapa: la celda muestra la marca de ubicación; el mapa de Google solo se carga al pulsar --- */
  var map = $('[data-map]');
  if (map) {
    var b = $('button', map);
    if (b) b.addEventListener('click', function () {
      if (map.dataset.loaded) return; map.dataset.loaded = '1';
      var f = d.createElement('iframe');
      f.src = map.dataset.map; f.title = 'Mapa: Av. Tiradentes 26, Naco, Santo Domingo'; f.loading = 'lazy'; f.referrerPolicy = 'no-referrer-when-downgrade';
      map.appendChild(f);
      /* el emblema marca el local: va fijo en el centro, que es la coordenada exacta de Av. Tiradentes 26 */
      var pin = d.createElement('span'); pin.className = 'map-pin'; pin.setAttribute('aria-hidden', 'true');
      pin.innerHTML = '<i class="lg lg-emblem"></i>';
      map.appendChild(pin); map.classList.add('loaded');
    });
  }

  /* --- navegación: página actual (sin contar el ancla) --- */
  var here = location.pathname.split('/').pop() || 'index.html';
  $$('.nav-links a, .menu-links a').forEach(function (a) {
    var href = a.getAttribute('href');
    if (href.indexOf('#') < 0 && href === here) a.setAttribute('aria-current', 'page');
  });
})();
