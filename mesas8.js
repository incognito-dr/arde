/* arde v8 · consulta de mesa en tres pasos (Noche → Mesa → Consulta).
   No cobra ni confirma nada: arma el mensaje que el invitado envía por WhatsApp (o copia, mientras no haya número).
   Estado: { date, party, table, list }. Cada paso es una vista de la misma página, entra una sola vez al historial
   del navegador y sobrevive a una recarga (sessionStorage). */
(function () {
  'use strict';
  var d = document, w = window;
  var $ = function (s, r) { return (r || d).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); };
  var flow = $('#flow'); if (!flow) return;

  var PREMIUM = { 12: 1, 13: 1, 14: 1, 15: 1 };
  var price = function (id) { return PREMIUM[Number(id)] ? 30000 : 20000; };
  var money = function (n) { return 'RD$' + n.toLocaleString('en-US'); };
  var D = w.ardeDates;
  var iso = function (dt) { return [dt.getFullYear(), ('0' + (dt.getMonth() + 1)).slice(-2), ('0' + dt.getDate()).slice(-2)].join('-'); };
  var asDate = function (s) { return new Date(s + 'T12:00:00'); };
  var short = function (s) { return new Intl.DateTimeFormat('es-DO', { weekday: 'short', day: 'numeric', month: 'short' }).format(asDate(s)).replace(/\./g, '').replace(',', ''); };
  var people = function (n) { return n + (n === 1 ? ' persona' : ' personas'); };
  var STEPS = { 1: 'noche', 2: 'mesa', 3: 'consulta' };
  var phone = function () { return w.matchMedia('(max-width:899px)').matches; };
  var KEY = 'arde-consulta';

  var st = { date: null, party: null, table: null, list: false, step: 1, name: '', phone: '', key: '', keyFor: '', done: null };

  /* ---------- paso 1: calendario. El día de la semana es la columna; cada celda es una fecha ---------- */
  var grid = $('#nights'), weeks = 0, MAXW = 12;
  function baseThursday() {                    /* el jueves de la semana en curso (jue a sáb); desde el domingo, el próximo */
    var t = D.today(), wd = t.getDay(), dt = new Date(t);
    dt.setDate(t.getDate() + (wd >= 5 ? 4 - wd : (4 - wd + 7) % 7));
    return dt;
  }
  function addWeeks(n) {
    var today = iso(D.today()), thu = baseThursday();
    for (var k = 0; k < n && weeks < MAXW; k++, weeks++) {
      [0, 1, 2].forEach(function (off) {
        var dt = new Date(thu); dt.setDate(thu.getDate() + 7 * weeks + off);
        var v = iso(dt), past = v < today;
        var b = d.createElement(past ? 'div' : 'button');
        b.className = 'ncell' + (past ? ' is-void' : '');
        if (past) { b.setAttribute('aria-hidden', 'true'); grid.appendChild(b); return; }
        b.type = 'button'; b.dataset.date = v; b.setAttribute('aria-pressed', String(st.date === v));
        b.textContent = D.fmt(dt);
        b.setAttribute('aria-label', new Intl.DateTimeFormat('es-DO', { weekday: 'long', day: 'numeric', month: 'long' }).format(dt));
        b.addEventListener('click', function () { setDate(v); });
        grid.appendChild(b);
      });
    }
    if (more) more.hidden = weeks >= MAXW;
  }
  function setDate(v) {
    st.date = v;
    /* si la fecha queda fuera de las semanas visibles, se añaden hasta mostrarla */
    while (v && !$('.ncell[data-date="' + v + '"]', grid) && weeks < MAXW) addWeeks(1);
    $$('.ncell[data-date]', grid).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.date === v)); });
    clearErr('night'); paint();
  }
  function setParty(n) {
    st.party = n;
    $$('.pcell').forEach(function (b) { b.setAttribute('aria-pressed', String(Number(b.dataset.party) === n)); });
    clearErr('night'); paint();
  }
  $$('.pcell').forEach(function (b) { b.addEventListener('click', function () { setParty(Number(b.dataset.party)); }); });
  var more = $('#moreNights');
  if (more) more.addEventListener('click', function () { addWeeks(phone() ? 3 : 4); });

  /* ---------- paso 2: mesa (plano o lista) ---------- */
  function setTable(id) {
    st.table = id;
    $$('[data-table]').forEach(function (el) { el.setAttribute('aria-pressed', String(el.dataset.table === id)); });
    clearErr('table'); paint();
  }
  $$('[data-table]').forEach(function (el) {
    el.addEventListener('click', function () { setTable(el.dataset.table); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setTable(el.dataset.table); }
      var dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!dir || !el.closest('.plan-svg')) return;
      e.preventDefault();
      /* flechas: salta a la mesa más cercana en esa dirección */
      var r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, best = null;
      $$('.plan-svg [data-table]').forEach(function (o) {
        if (o === el) return;
        var q = o.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
        var along = dx * dir[0] + dy * dir[1], across = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]);
        if (along <= 4) return;
        var score = along + across * 2.2;
        if (!best || score < best.s) best = { s: score, o: o };
      });
      if (best) best.o.focus();
    });
  });
  var asList = $('#asList');
  function setList(on) {
    st.list = on; flow.classList.toggle('list-on', on);
    if (asList) { asList.setAttribute('aria-pressed', String(on)); asList.textContent = on ? 'Ver el plano' : 'Ver como lista'; }
    if (!on) fitPlan();
  }
  if (asList) asList.addEventListener('click', function () { setList(!st.list); save(); });

  /* el plano se dibuja a escala; textos y zonas de toque se mantienen a tamaño de pantalla */
  var svg = $('.plan-svg');
  function fitPlan() {
    if (!svg || !svg.getScreenCTM) return;
    var m = svg.getScreenCTM();
    if (m && m.a) svg.style.setProperty('--pl-s', m.a.toFixed(4));
  }
  var rz; w.addEventListener('resize', function () { cancelAnimationFrame(rz); rz = requestAnimationFrame(fitPlan); });

  /* ---------- resumen: barra de pasos, hojas de datos y barra de acción del teléfono ---------- */
  function valid(n) {
    if (n >= 2 && !(st.date && st.party && st.party >= 1 && st.party <= 6 && st.date >= iso(D.today()))) return 1;
    if (n >= 3 && !st.table) return 2;
    return 0;
  }
  function paint() {
    var night = st.date ? short(st.date) : '', party = st.party ? people(st.party) : '';
    var table = st.table ? 'mesa ' + st.table : '', min = st.table ? money(price(st.table)) : '';
    var set = function (k, v, empty) { $$('[data-sum="' + k + '"]').forEach(function (el) { el.textContent = v || empty || ''; el.classList.toggle('is-empty', !v); }); };
    set('night', night, 'por elegir'); set('party', party, 'por elegir'); set('table', table, 'por elegir'); set('min', min, 'según la mesa');
    set('step1', night ? night + (st.party ? ' · ' + st.party : '') : '');
    set('step1l', night ? night + (party ? ' · ' + party : '') : '');
    set('step2', table);
    /* barra del teléfono: a la izquierda lo elegido, a la derecha la acción del paso */
    if (st.step === 1) { set('bar1', night || 'Elige la fecha.'); set('bar2', party || 'Personas: por elegir'); set('barAct', 'Elegir mesa'); }
    else if (st.step === 2) { set('bar1', st.table ? table + ' · ' + min : 'Elige una mesa'); set('bar2', st.table ? 'Consumo mínimo' : ''); set('barAct', 'Revisar consulta'); }
    var ok1 = !valid(2), ok2 = !valid(3);
    $$('[data-need="1"]').forEach(function (b) { b.setAttribute('aria-disabled', String(!ok1)); });
    $$('[data-need="2"]').forEach(function (b) { b.setAttribute('aria-disabled', String(!ok2)); });
    var fgo = $('[data-fgo]'); if (fgo) fgo.setAttribute('aria-disabled', String(st.step === 1 ? !ok1 : !ok2));
    $$('.steps button').forEach(function (b) { b.disabled = valid(Number(b.dataset.go)) !== 0; });
    save();
  }
  function save() {
    try { sessionStorage.setItem(KEY, JSON.stringify({ date: st.date, party: st.party, table: st.table, list: st.list, name: st.name, phone: st.phone, key: st.key, keyFor: st.keyFor, done: st.done })); } catch (e) { /* sin almacenamiento: no pasa nada */ }
  }
  var ERR = { night: 'Revisa la fecha e indica de 1 a 6 personas.', table: 'Elige una mesa en el plano o en la lista.' };
  function showErr(which) {
    var el = $('#' + which + 'Error'); if (el) { el.textContent = ERR[which]; el.hidden = false; }
    if (which === 'night') { grid.classList.toggle('is-missing', !st.date); $('.pgrid').classList.toggle('is-missing', !st.party); }
    else $('.s2-plan').classList.add('is-missing');
  }
  function clearErr(which) {
    var el = $('#' + which + 'Error'); if (el) { el.textContent = ''; el.hidden = true; }
    if (which === 'night') { if (st.date) grid.classList.remove('is-missing'); if (st.party) $('.pgrid').classList.remove('is-missing'); }
    else $('.s2-plan').classList.remove('is-missing');
  }

  /* ---------- navegación entre pasos ---------- */
  function show(n, push) {
    var prev = st.step, bad = valid(n);
    if (bad === 1) { n = 1; if (push !== null) showErr('night'); }
    else if (bad === 2) { n = 2; if (push !== null) showErr('table'); }
    st.step = n; flow.dataset.step = n;
    $$('[data-view]').forEach(function (v) { v.hidden = Number(v.dataset.view) !== n; });
    $$('.steps button').forEach(function (b) {
      var k = Number(b.dataset.go);
      if (k === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('is-done', k < n);
    });
    /* acciones de la barra del teléfono: pasos 1 y 2 avanzan; el paso 3 envía */
    var fgo = $('[data-fgo]'); if (fgo) fgo.hidden = n === 3;
    if (n === 3) buildMessage(); else $$('.fbar [data-wa], .fbar [data-copy], .fbar [data-res]').forEach(function (el) { el.hidden = true; });
    paint();
    if (n === 2) fitPlan();
    if (push && n !== prev) history.pushState({ step: n }, '', '#' + STEPS[n]);
    if (push !== null && n !== prev) {
      var h = $('[data-view="' + n + '"] h2'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      var navH = getComputedStyle($('.nav')).position === 'fixed' ? (parseFloat(getComputedStyle(d.documentElement).getPropertyValue('--nav')) || 48) : 0;
      w.scrollTo({ top: flow.getBoundingClientRect().top + w.scrollY - navH, behavior: 'auto' });
    } else if (bad && push !== null) {
      /* acción pulsada sin lo necesario: el foco va al primer grupo que falta */
      var miss = bad === 1 ? (!st.date ? $('.ncell[data-date]', grid) : $('.pcell')) : $('.plan-svg [data-table], .trow');
      if (miss && miss.focus) miss.focus({ preventScroll: phone() });
    }
  }
  flow.addEventListener('click', function (e) {
    var b = e.target.closest('[data-go],[data-fgo]'); if (!b) return;
    e.preventDefault();
    show(b.hasAttribute('data-fgo') ? st.step + 1 : Number(b.dataset.go), true);
  });
  w.addEventListener('popstate', function (e) { show(e.state && e.state.step ? e.state.step : 1, false); });

  /* ---------- paso 3: mensaje y envío ----------
     El mensaje llega como una ficha de terminal: solo datos, en filas con puntos y rayas. Para WhatsApp va entre
     ``` y así se muestra en letra monoespaciada, con las columnas cuadradas. Ancho fijo de TW caracteres: cabe en
     la burbuja de un teléfono pequeño sin partirse. Para cambiar el texto, editar ticket().
     Regla del dueño: el invitado no ve el mensaje en la página; lo ve cuando se le abre WhatsApp. */
  var TW = 22, RULE = new Array(TW + 1).join('-');
  var DIAS = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  var MESES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  var stamp = function (s) { var t = asDate(s); return DIAS[t.getDay()] + ' ' + ('0' + t.getDate()).slice(-2) + ' ' + MESES[t.getMonth()]; };
  /* fila "DATO ...... VALOR": el dato a la izquierda, el valor a la derecha, puntos en medio */
  var row = function (k, v) { var n = TW - k.length - v.length - 2; return k + ' ' + (n > 0 ? new Array(n + 1).join('.') + ' ' : '') + v; };
  var firma = function () { return [st.date, st.table, st.party].join('|'); };
  /* el nombre, en una o dos líneas de TW caracteres, cortando por espacios */
  function lineas(texto) {
    var out = [], l = '';
    texto.toUpperCase().split(' ').forEach(function (p) {
      if (!l) l = p.slice(0, TW); else if ((l + ' ' + p).length <= TW) l += ' ' + p; else { out.push(l); l = p.slice(0, TW); }
    });
    if (l) out.push(l);
    return out.slice(0, 2);
  }
  /* sin reserva: la consulta de siempre. Con la reserva ya registrada en TOi: su clave y a nombre de quién */
  function ticket(hecha) {
    var datos = [row('MESA', st.table), row('NOCHE', stamp(st.date)), row('PERSONAS', String(st.party))];
    var minimo = ['CONSUMO MÍNIMO', row('POR MESA', money(price(st.table)))];
    if (hecha) {
      return ['ARDE® RESERVA DE MESA', RULE, row('RESERVA', hecha.key)].concat(datos, ['A NOMBRE DE'], lineas(hecha.name), minimo,
        [RULE, row('REGISTRADA', 'SÍ'), row('CONDICIONES', '?'), RULE]).join('\n');
    }
    return ['ARDE® CONSULTA DE MESA', RULE].concat(datos, minimo, [RULE, row('DISPONIBILIDAD', '?'), row('CONDICIONES', '?'), RULE]).join('\n');
  }

  /* ---------- reserva en TOi (el punto de venta) ----------
     Se enciende en config.js con reservas:"toi" y llegada:"HH:MM" (hora fija de llegada). Apagado, el paso 3 sigue
     como siempre: solo WhatsApp. Encendido, el paso 3 pide nombre y teléfono, registra la reserva en api/reservas
     (que habla con TOi desde el servidor; aquí no hay ninguna credencial) y después ofrece WhatsApp con la ficha
     y la clave de la reserva. Si el servidor no responde, queda la consulta por WhatsApp como respaldo. */
  var CFG = w.ARDE_CONFIG || {};
  var TOI = CFG.reservas === 'toi' && /^([01]\d|2[0-3]):[0-5]\d$/.test(CFG.llegada || '') && !!w.fetch;
  var msg = $('#message'), status = $('#copyStatus'), ig = $('#igLink');
  var form = $('#resForm'), nameIn = $('#resName'), phoneIn = $('#resPhone'), doneBox = $('#resDone'), codeEl = $('#resCode');
  var resErr = $('#resError'), note = $('#resNote'), backBtn = $('.s3-ctl .back');
  var NOTA = note ? note.textContent : '', busy = false, respaldo = false;
  if (!form || !nameIn || !phoneIn || !doneBox || !codeEl || !resErr || !note) TOI = false;
  function buildMessage() {
    var hecha = TOI && st.done && st.done.sig === firma() ? st.done : null;
    var body = ticket(hecha), text = '```' + body + '```';
    /* el mensaje no se enseña en la página: el invitado lo ve cuando se abre WhatsApp. El nodo oculto guarda el
       texto (sin las comillas de WhatsApp) para el respaldo de copiar, que solo existe si falta el número */
    msg.textContent = body; msg.hidden = true;
    var num = (CFG.whatsapp || '').trim(), ok = /^[1-9][0-9]{7,14}$/.test(num);
    var conWa = !TOI || !!hecha || respaldo;          /* con TOi, WhatsApp llega después de registrar la reserva */
    $$('[data-wa]').forEach(function (a) { a.hidden = !(ok && conWa); if (ok) a.href = 'https://wa.me/' + num + '?text=' + encodeURIComponent(text); });
    $$('[data-copy]').forEach(function (b) { b.hidden = ok || !conWa; });
    $$('[data-res]').forEach(function (b) { b.hidden = !TOI || !!hecha || respaldo; });
    if (TOI) {
      form.hidden = !!hecha || respaldo; doneBox.hidden = !hecha;
      if (backBtn) backBtn.hidden = !!hecha;          /* una reserva ya registrada se cambia hablando con el equipo */
      if (hecha) codeEl.textContent = hecha.key;
      else { if (!nameIn.value && st.name) nameIn.value = st.name; if (!phoneIn.value && st.phone) phoneIn.value = st.phone; }
      note.textContent = hecha ? 'Falta un paso: envíanos la ficha por WhatsApp para confirmar las condiciones.'
        : respaldo ? NOTA
          : st.done ? 'Ya registraste la reserva ' + st.done.key + '. Si quieres cambiarla, escríbenos por WhatsApp. Si sigues aquí, esta será una reserva nueva.'
            : 'Con tu nombre y tu teléfono registramos la reserva. Después seguimos por WhatsApp para confirmar las condiciones.';
      if (!hecha) aviso('');
    }
    status.textContent = ''; if (ig) ig.hidden = true;
  }
  /* clave de esta consulta: una sola por combinación de noche, mesa y personas. Si el envío se repite (mala señal,
     doble toque), viaja la misma clave y TOi no crea otra reserva */
  function clave() {
    if (!st.key || st.keyFor !== firma()) {
      var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', u = new Uint8Array(8), k = '';
      (w.crypto || w.msCrypto).getRandomValues(u);
      for (var i = 0; i < 8; i++) k += abc.charAt(u[i] % abc.length);
      st.key = k; st.keyFor = firma();
    }
    return st.key;
  }
  function campo(input, texto) {
    var el = $('#' + input.id + 'Err');
    input.setAttribute('aria-invalid', String(!!texto));
    input.parentNode.classList.toggle('is-missing', !!texto);
    if (el) { el.textContent = texto || ''; el.hidden = !texto; }
    return !texto;
  }
  function aviso(texto) { if (!resErr) return; resErr.textContent = texto || ''; resErr.hidden = !texto; }
  function ocupado(on) {
    busy = on;
    $$('[data-res]').forEach(function (b) { b.setAttribute('aria-disabled', String(on)); var t = $('span', b); if (t) t.textContent = on ? 'Registrando' : 'Reservar'; });
  }
  function reservar(e) {
    if (e) e.preventDefault();
    if (!TOI || busy) return;
    if (valid(3)) { show(3, true); return; }
    var nombre = nameIn.value.replace(/\s+/g, ' ').trim(), tel = phoneIn.value.trim(), n = tel.replace(/\D/g, '');
    var telOk = tel.charAt(0) === '+' ? n.length >= 8 && n.length <= 15 : n.length === 10 || (n.length === 11 && n.charAt(0) === '1');
    var a = campo(nameIn, nombre.length < 2 ? 'Escribe tu nombre.' : ''), b = campo(phoneIn, telOk ? '' : 'Escribe tu teléfono con el código de área.');
    aviso('');
    if (!a || !b) { (a ? phoneIn : nameIn).focus(); return; }
    st.name = nombre; st.phone = tel;
    var k = clave(), trampa = $('[name="trampa"]', form);
    save(); ocupado(true);
    fetch('api/reservas', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fecha: st.date, hora: CFG.llegada, personas: st.party, mesa: st.table, nombre: nombre, telefono: tel, clave: k, trampa: trampa ? trampa.value : '' })
    }).then(function (r) { return r.json().then(function (j) { return j; }, function () { return null; }); }, function () { return null; })
      .then(function (j) {
        ocupado(false);
        if (j && j.ok && j.reserva) {
          st.done = { sig: firma(), key: k, name: nombre }; respaldo = false; save(); buildMessage();
          var h = $('p', doneBox); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
          return;
        }
        if (j && j.campos) {
          campo(nameIn, j.campos.nombre || ''); campo(phoneIn, j.campos.telefono || '');
          var otro = ['fecha', 'hora', 'personas', 'mesa', 'clave'].filter(function (c) { return j.campos[c]; })[0];
          if (otro) aviso(j.campos[otro]);
          return;
        }
        /* sin respuesta útil del servidor, o TOi sin configurar: la consulta por WhatsApp sigue ahí */
        if (!j || j.code === 'SIN_SERVICIO') {
          respaldo = true; buildMessage();
          aviso(j && j.message ? j.message : 'Ahora mismo no podemos tomar la reserva por la web. Escríbenos por WhatsApp y la vemos contigo.');
          return;
        }
        aviso(j.message || 'No pudimos confirmar tu reserva. Inténtalo de nuevo en un momento.');
      });
  }
  if (TOI) {
    flow.classList.add('con-toi');
    form.addEventListener('submit', reservar);
    [nameIn, phoneIn].forEach(function (i) { i.addEventListener('input', function () { campo(i, ''); aviso(''); }); });
  }
  $$('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () {
      var text = msg.textContent;
      var done = function () {
        status.textContent = 'Consulta copiada. Envíala por Instagram a @arde____________. La reserva no está confirmada.';
        if (ig) ig.hidden = false;
        status.scrollIntoView({ block: 'nearest' });
      };
      var manual = function () {
        msg.hidden = false;                      /* único caso en que se ve: no se pudo copiar solo y hay que seleccionarlo */
        var r = d.createRange(); r.selectNodeContents(msg); var s = w.getSelection(); s.removeAllRanges(); s.addRange(r);
        status.textContent = 'Seleccionamos el mensaje. Cópialo con el teclado o mantén pulsado el texto.';
        msg.scrollIntoView({ block: 'nearest' });
      };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, manual); else manual();
    });
  });

  /* ---------- arranque: restaura lo elegido; ?dia= manda; el paso sale del ancla ---------- */
  var saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
  var q = new URLSearchParams(location.search).get('dia');
  if (saved && saved.date && saved.date >= iso(D.today())) st.date = saved.date;
  if (saved && saved.party >= 1 && saved.party <= 6) st.party = saved.party;
  if (saved && /^(0[1-9]|1[0-7])$/.test(saved.table || '')) st.table = saved.table;
  if (saved) {
    if (typeof saved.name === 'string') st.name = saved.name.slice(0, 40);
    if (typeof saved.phone === 'string') st.phone = saved.phone.slice(0, 20);
    if (/^[A-Z0-9]{8}$/.test(saved.key || '')) { st.key = saved.key; st.keyFor = String(saved.keyFor || ''); }
    if (saved.done && /^[A-Z0-9]{8}$/.test(saved.done.key || '')) st.done = { sig: String(saved.done.sig || ''), key: saved.done.key, name: String(saved.done.name || '').slice(0, 40) };
  }
  if (q && D.DAY[q]) st.date = iso(D.next(q));
  addWeeks(phone() ? 2 : 4);
  if (st.date) setDate(st.date);
  if (st.party) setParty(st.party);
  if (st.table) setTable(st.table);
  if (saved && saved.list && !phone()) setList(true);
  var want = { '#mesa': 2, '#consulta': 3 }[location.hash] || 1;
  var start = valid(want) ? (valid(2) ? 1 : (want === 3 ? 2 : want)) : want;
  history.replaceState({ step: start }, '', location.pathname + location.search + (start > 1 ? '#' + STEPS[start] : ''));
  show(start, null);
  flow.classList.add('js');
})();
