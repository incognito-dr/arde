/* En Santo Domingo (UTC−4), una noche sigue vigente hasta las 06:00, las 10:00 UTC. */
(function () {
  'use strict';
  const DAY = 86400000;
  const CUTOFF = 10 * 3600000;
  const nights = { 4: 'jueves', 5: 'viernes', 6: 'sabado' };
  const iso = ms => new Date(ms).toISOString().slice(0, 10);

  function valid(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const ms = Date.parse(value);
    return Number.isFinite(ms) && iso(ms) === value;
  }

  function weekday(value) {
    return valid(value) ? nights[new Date(value).getUTCDay()] || '' : '';
  }

  function plan(isoList, desde, nowMs = Date.now()) {
    const current = iso(nowMs - CUTOFF);
    const first = valid(desde) && desde > current ? desde : current;
    const active = [...new Set(isoList.filter(d => valid(d) && d >= first))].sort();
    const dates = new Set(active);
    const start = new Date(first);
    for (const day of [4, 5, 6]) {
      const delta = (day - start.getUTCDay() + 7) % 7;
      dates.add(iso(start.getTime() + delta * DAY));
    }
    /* noches cerradas (config.cerradas): no se ofrecen aunque caigan en jueves, viernes o sábado. */
    const closed = new Set((window.ARDE_CONFIG || {}).cerradas || []);
    return { active: active.filter(d => !closed.has(d)), dates: [...dates].filter(d => !closed.has(d)).sort(), current };
  }

  window.ArdeNoches = { plan, weekday };
})();

/* arde · comportamiento de las páginas públicas */
(() => {
  'use strict';
  const $ = (q, scope = document) => scope.querySelector(q);
  const all = (q, scope = document) => [...scope.querySelectorAll(q)];
  const config = window.ARDE_CONFIG || {};
  const { plan, weekday } = window.ArdeNoches;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const menu = $('#menu');
  const door = $('#door');
  const mast = $('.mast');
  function contrast() {
    if (document.body.classList.contains('inside')) mast.classList.toggle('dark',scrollY > 28);
  }
  contrast();
  addEventListener('scroll', contrast, {passive: true});
  addEventListener('resize', contrast);
  $('.open-menu').addEventListener('click', () => menu.showModal());
  all('a', menu).forEach(a => a.addEventListener('click', () => menu.close()));
  matchMedia('(min-width: 860px)').addEventListener('change', event => {
    if (event.matches) menu.close();
  });
  all('[data-door]').forEach(b => b.addEventListener('click', () => {
    menu.close();
    door.showModal();
  }));
  all('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  door.addEventListener('click', event => {
    if (event.target !== door) return;
    const b = door.getBoundingClientRect();
    if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) door.close();
  });

  // La fotografía con alfa es también la máscara del vídeo. Sin vídeo sigue siendo una portada completa.
  function illuminate(button) {
    const video = $('video', button);
    let visible = true;
    let enabled = !motion.matches && !navigator.connection?.saveData;
    function update() {
      button.setAttribute('aria-label', enabled ? 'Pausar reflejo del emblema' : 'Reproducir reflejo del emblema');
      if (!visible || !enabled || document.hidden) {
        video.pause();
        return;
      }
      if (!video.hasAttribute('src')) video.src = video.dataset.src;
      video.muted = true;
      video.play().catch(error => {
        if (error.name !== 'AbortError') {
          enabled = false;
          button.setAttribute('aria-label', 'Reproducir reflejo del emblema');
        }
      });
    }
    if (!CSS.supports('mask-image', 'url("")') && !CSS.supports('-webkit-mask-image', 'url("")')) return;
    button.disabled = false;
    video.addEventListener('playing', () => button.classList.add('played'));
    video.addEventListener('error', () => {
      button.classList.remove('played');
      button.disabled = true;
    });
    button.addEventListener('click', () => { enabled = !enabled; update(); });
    motion.addEventListener('change', () => { enabled = !motion.matches; update(); });
    document.addEventListener('visibilitychange', update);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; update(); }).observe(button);
    } else update();
  }
  if ($('.metal')) illuminate($('.metal'));

  function pretty(iso) {
    return new Intl.DateTimeFormat('es-DO', {timeZone:'UTC', weekday:'long', day:'numeric', month:'long'})
      .format(new Date(iso)).replace(',', '');
  }
  const refresh = [];
  function sharing(button, readDay) {
    const status = $('.share-result', button.parentElement.parentElement);
    if (!navigator.share && !navigator.clipboard?.writeText) return;
    button.hidden = false;
    button.addEventListener('click', async () => {
      const iso = readDay();
      if (!iso) return;
      const url = new URL('https://www.arde.do/mesas.html');
      url.searchParams.set('dia', weekday(iso));
      url.searchParams.set('fecha', iso);
      status.textContent = '';
      try {
        if (navigator.share) {
          await navigator.share({title:'arde', text:'¿Nos vemos en arde el ' + pretty(iso) + '?', url:url.href});
        } else {
          await navigator.clipboard.writeText(url.href);
          status.textContent = 'Enlace copiado.';
          setTimeout(() => { if (status.textContent === 'Enlace copiado.') status.textContent = ''; }, 2400);
        }
      } catch (error) {
        if (error.name !== 'AbortError') status.textContent = url.href;
      }
    });
  }

  const calendar = $('#noches');
  const programme = $('#programa');
  const byDay = new Map(all('[data-dia]',programme).map(link=>[link.dataset.dia,link]));
  const arrow = $('.flyer svg') || $('.out');
  const href = iso => 'mesas.html?dia=' + weekday(iso) + '&fecha=' + iso;
  const extra = config.noches || {};
  const info = iso => Object.assign({}, byDay.get(iso)?.dataset || {}, extra[iso] || {});
  const phone10 = n => { const d = String(n).slice(-10); return d.slice(0,3) + '-' + d.slice(3,6) + '-' + d.slice(6); };
  const updated = () => plan([...byDay.keys(), ...Object.keys(extra)], config.desde);
  // noches con tickets (evento aparte): salen en el calendario aunque no se reserven por la web.
  function shown() {
    const p = updated();
    const base = p.active.length ? p.active : p.dates;
    const first = config.desde && config.desde > p.current ? config.desde : p.current;
    const special = Object.keys(extra).filter(d => extra[d].tickets && d >= first);
    return [...new Set([...base, ...special])].sort();
  }

  function inCalendar(iso) {
    const link = byDay.get(iso) || document.createElement('a');
    if (!link.dataset.dia) {
      link.className='flyer';
      link.dataset.dia=iso;
      link.href=href(iso);
      const label=document.createElement('time');
      label.dateTime=iso;
      label.textContent=pretty(iso);
      const d=extra[iso];
      if (d) {
        const bits=[d.nombre,d.nota,d.tickets && 'tickets',d.mesas && 'mesas '+phone10(d.mesas)].filter(Boolean);
        if (bits.length) { const small=document.createElement('small'); small.textContent=bits.join(' · '); label.append(small); }
        if (d.cover) { const img=new Image(); img.width=176; img.height=220; img.alt=''; img.loading='lazy'; img.src='assets/thumbs/'+d.cover+'.webp'; link.append(img); }
        if (d.tickets) { link.href=d.tickets; link.target='_blank'; link.rel='noopener'; link.dataset.ext='1'; link.setAttribute('aria-label','Tickets para el '+pretty(iso)); }
        byDay.set(iso,link);
      }
      link.append(label,arrow.cloneNode(true));
    }
    return link;
  }
  // Pasar la fecha a otra sección sin guardar datos del grupo.
  const navLinks=all('a[href]').filter(a=>/^(index|mesas|el-lugar|carta)\.html/.test(a.getAttribute('href')) && !a.closest('#programa'));
  const routes=navLinks.map(a=>[a,a.getAttribute('href').split('?')[0]]);
  function carryNight(iso) {
    for (const [a,route] of routes) {
      if(!iso) { a.href=route; continue; }
      const [page,anchor]=route.split('#');
      a.href=(page==='mesas.html' ? href(iso) : page+'?fecha='+iso)+(anchor ? '#'+anchor : '');
    }
  }
  function markNight(iso) {
    carryNight(iso);
    programme.querySelector('[aria-current]')?.removeAttribute('aria-current');
    programme.querySelector('[data-dia="'+iso+'"]')?.setAttribute('aria-current','date');
  }
  all('a[href="#noches"]').forEach(a=>a.addEventListener('click',event=>{
    event.preventDefault();
    menu.close();
    calendar.showModal();
  }));
  if(location.hash==='#noches') calendar.showModal();
  calendar.addEventListener('close',()=>{
    if(location.hash==='#noches' && location.protocol!=='file:') history.replaceState(history.state,'',location.pathname+location.search);
  });
  function collection() {
    const press = $('#press');
    const sleeve = $('.sleeve');
    const film = document.body.classList.contains('foco');
    const paper = document.body.classList.contains('cartel');
    const disc = $('.disc');
    const track = $('.track');
    const month = $('.date time');
    const hint = $('.controls .share-result');
    const print = $('.print');
    const covers = ['c1','b2','d1','d2','b1e','d4'];
    const days = { jueves:'jueves', viernes:'viernes', sabado:'sábado' };
    let dates = [], selected = -1, start, outgoing;
    const src = (iso, i) => {
      const name = info(iso).cover || covers[i % covers.length];
      return 'assets/portadas/' + name + '.webp';
    };
    function show(index,direction=0) {
      const i = (index + dates.length) % dates.length;
      const iso = dates[i];
      const [year,mm,dd] = iso.split('-');
      const day = days[weekday(iso)] || pretty(iso).split(' ')[0];
      if (outgoing) outgoing.remove();
      if (print && !motion.matches && direction && i !== selected) {
        const old=print.cloneNode(true);
        outgoing=old;
        old.setAttribute('aria-hidden','true');
        sleeve.insertBefore(old,print.nextSibling);
        const timing = {duration:490,easing:'cubic-bezier(.22,.72,.22,1)'};
        const cut=old.animate([{clipPath:'inset(0)'},{clipPath:direction>0?'inset(0 100% 0 0)':'inset(0 0 0 100%)'}],timing);
        cut.onfinish=()=>old.remove();
        disc?.animate([{transform:'translateX(0)'},{transform:'translateX(-26%)',offset:.36},{transform:'translateX(0)'}],{duration:610,easing:'ease-in-out'});
        $('.date').animate([{opacity:.25,transform:'translateX('+direction*14+'px)'},{opacity:1,transform:'translateX(0)'}],timing);
      }
      selected=i;
      if (print) $('.art',print).src=src(iso,i);
      if (disc) $('.print-date',print).textContent=[dd,mm,year.slice(2)].join('.');
      if (paper) $('#reserve').firstChild.textContent='reservar '+day+' '+Number(dd)+' ';
      $('.date h2').textContent=film ? pretty(iso) : day+' '+Number(dd);
      month.dateTime=iso;
      month.textContent=new Intl.DateTimeFormat('es-DO',{month:'long',timeZone:'UTC'}).format(new Date(iso))+' '+year;
      $('#reserve').setAttribute('aria-label','Reservar mesa para el '+pretty(iso));
      const ev=$('.date .event');
      if (ev) {
        const d=info(iso);
        ev.replaceChildren();
        if (d.nombre) { const b=document.createElement('b'); b.textContent=d.nombre; ev.append(b,' · '); }
        ev.append(d.nota || '');
      }
      hint.textContent='';
      track.querySelector('[aria-current]')?.removeAttribute('aria-current');
      track.children[i].setAttribute('aria-current','date');
      markNight(iso);
      // noche con tickets: el botón rojo lleva a los tickets y aparece el teléfono de mesas.
      const sp=info(iso), res=$('#reserve');
      let tables=$('#tables');
      if (sp.tickets) {
        res.href=sp.tickets; res.target='_blank'; res.rel='noopener';
        res.firstChild.textContent='tickets ';
        res.setAttribute('aria-label','Comprar tickets para el '+pretty(iso));
      } else {
        res.removeAttribute('target'); res.removeAttribute('rel');
        if (!paper) res.firstChild.textContent='reservar mesa ';
      }
      if (sp.tickets && sp.mesas) {
        if (!tables) { tables=document.createElement('a'); tables.id='tables'; tables.className='action'; res.after(tables); }
        tables.href='tel:+'+sp.mesas;
        tables.textContent='mesas '+phone10(sp.mesas);
        tables.hidden=false;
      } else if (tables) tables.hidden=true;
      const send=$('#send'); if (send) send.style.display=sp.tickets ? 'none' : '';
      if (history.state?.night !== iso && location.protocol !== 'file:') {
        history.replaceState({...history.state,night:iso},'');
      }
      if (!navigator.connection?.saveData) {
        for (const offset of [1,-1]) {
          const n=(i+offset+dates.length)%dates.length;
          const next=new Image();
          next.fetchPriority='low';
          next.src=src(dates[n],n);
        }
      }
    }
    function render() {
      const prev = dates[selected] || history.state?.night || new URLSearchParams(location.search).get('fecha');
      dates = shown();
      programme.replaceChildren(...dates.map(inCalendar));
      track.replaceChildren(...dates.map((iso,i)=>{
        const button=document.createElement('button');
        button.setAttribute('aria-label','Ver '+pretty(iso));
        if (film || paper) {
          const photo = document.createElement('img');
          photo.src=src(iso,i).replace('/portadas/','/thumbs/');
          photo.alt='';
          photo.draggable=false;
          button.appendChild(photo);
          const name=days[weekday(iso)] || pretty(iso).split(' ')[0];
          const label=document.createElement('span');
          label.textContent=name;
          const number=document.createElement('b');
          number.textContent=iso.slice(8);
          button.prepend(label);
          button.append(number);
        }
        button.addEventListener('click',()=>show(i,Math.sign(i-selected)));
        return button;
      }));
      for (const b of all('.turn button')) b.disabled=dates.length<2;
      show(Math.max(0,dates.indexOf(prev)));
    }
    function step(delta) {show(selected+delta,delta)}
    $('.prev').addEventListener('click',()=>step(-1));
    $('.next').addEventListener('click',()=>step(1));
    document.addEventListener('keydown',event=>{
      if ($('dialog[open]') || event.altKey || event.ctrlKey || event.metaKey) return;
      if(event.key==='ArrowRight') step(1);
      if(event.key==='ArrowLeft') step(-1);
    });
    press.addEventListener('pointerdown',e=>{
      if(!e.isPrimary || e.button!==0 || e.target.closest('.metal'))return;
      start={x:e.clientX,y:e.clientY};
      if(!paper) press.setPointerCapture(e.pointerId);
      press.classList.add('dragging');
    });
    press.addEventListener('pointermove',e=>{
      if(!start || !e.isPrimary || motion.matches || !disc) return;
      const x=Math.min(80,Math.max(-80,e.clientX-start.x));
      sleeve.style.transform='translateX('+x*.23+'px)';
      disc.style.transform='translateX('+x*.07+'px)';
    });
    function release(e) {
      if(!start || !e.isPrimary) return;
      const dx=e.clientX-start.x, dy=e.clientY-start.y;
      start=null;
      press.classList.remove('dragging');
      if (disc) sleeve.style.transform=disc.style.transform='';
      if(e.type!=='pointerup')return;
      if(Math.abs(dx)>30 && Math.abs(dx)>Math.abs(dy)) {
        if(paper) {
          const cancelClick=event=>{event.preventDefault();event.stopPropagation();};
          press.addEventListener('click',cancelClick,{once:true,capture:true});
          setTimeout(()=>press.removeEventListener('click',cancelClick,true),200);
        }
        step(dx<0?1:-1);
      }
      else if(!paper && Math.abs(dx)<6 && Math.abs(dy)<6) step(1);
    }
    ['pointerup','pointercancel','lostpointercapture'].forEach(name=>press.addEventListener(name,release));
    if (paper) {
      const cancel = e => {if (!press.contains(e.target)) start = null;};
      document.addEventListener('pointerup',cancel);
    }
    sharing($('#send'),()=>dates[selected]);
    refresh.push(render);
    render();
  }
  if ($('#press')) {
    collection();
  } else {
    function renderCalendar() {
      const dates=shown();
      programme.replaceChildren(...dates.map(inCalendar));
      const iso=new URLSearchParams(location.search).get('fecha');
      markNight(dates.includes(iso) ? iso : '');
    }
    refresh.push(renderCalendar);
    renderCalendar();
  }
  function gallery() {
    const still=$('.venue .still');
    const img=$('img',still), source=$('source',still);
    const choices=all('.frames button');
    let selected=0, start;
    function show(i) {
      selected=(i+choices.length)%choices.length;
      const button=choices[selected];
      const base='assets/ph/'+button.dataset.image;
      source.srcset=base+'-s.webp';
      img.src=base+'.webp';
      img.alt=button.getAttribute('aria-label').split(', ').slice(1).join(', ');
      choices.forEach(el=>el.removeAttribute('aria-current'));
      button.setAttribute('aria-current','true');
      if(!motion.matches) img.animate([{opacity:.45},{opacity:1}],{duration:340,easing:'ease-out'});
    }
    choices.forEach((b,i)=>b.addEventListener('click',()=>show(i)));
    still.addEventListener('pointerdown',event=>{
      if(!event.isPrimary || event.button) return;
      start={x:event.clientX,y:event.clientY};
      still.setPointerCapture(event.pointerId);
    });
    still.addEventListener('pointercancel',()=>{start=null;});
    still.addEventListener('pointerup',event=>{
      if(!start || !event.isPrimary) return;
      const dx=event.clientX-start.x, dy=event.clientY-start.y;
      if(Math.abs(dx)>32 && Math.abs(dx)>Math.abs(dy)) show(selected+(dx<0?1:-1));
      else if(Math.hypot(dx,dy)<5) show(selected+1);
      start=null;
    });
  }
  if ($('.frames')) gallery();

  function booking() {
    const params = new URLSearchParams(location.search);
    const night = $('#night');
    const wa = $('#whatsapp');
    const phone = config.whatsapp || new URL(wa.href).pathname.slice(1);
    const share = $('#share');
    // aviso a la hoja de reservas: solo la noche y la mesa, sin datos de la persona. Si falla, no pasa nada.
    wa.addEventListener('click', () => {
      if (!config.hoja || !night.value || !wa.href) return;
      try {
        fetch(config.hoja, {method:'POST', mode:'no-cors', keepalive:true, headers:{'Content-Type':'text/plain;charset=utf-8'},
          body: JSON.stringify({noche: night.value, mesa: table})}).catch(() => {});
      } catch (e) {}
    });
    const result = $('.share-result');
    sharing(share, () => {
      if (updated().dates.includes(night.value)) return night.value;
      render();
      night.focus();
    });
    const pick = $('.map-pick');
    const minimum = (($('.map-head span:last-child') || {}).textContent || '').replace('consumo mínimo ', '');
    const label = wa.firstChild;
    let table = '';
    all('.map .t').forEach(g => {
      const choose = () => {
        if (g.classList.contains('off')) {
          pick.textContent = (g.dataset.mesa.startsWith('VIP') ? 'El ' + g.dataset.mesa : 'La mesa ' + g.dataset.mesa) + ' ya no está disponible esa noche. Elige otra.';
          return;
        }
        table = table === g.dataset.mesa ? '' : g.dataset.mesa;
        all('.map .t').forEach(o => o.setAttribute('aria-pressed', String(o.dataset.mesa === table)));
        message();
      };
      g.addEventListener('click', choose);
      g.addEventListener('keydown', e => {if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); choose();}});
    });
    function message() {
      const group = '';
      const when = night.value ? ' el ' + pretty(night.value) : '';
      const vip = table.startsWith('VIP');
      const text = (vip ? 'Quiero saber la disponibilidad del ' + table + ' en ARDE'
        : 'Quiero reservar ' + (table ? 'la mesa ' + table : 'una mesa') + ' en ARDE') + when + group + '.';
      label.textContent = vip ? 'consultar ' + table + ' por WhatsApp' : 'reservar por WhatsApp';
      pick.textContent = vip ? table + ' · hasta 10 personas · precio y disponibilidad por WhatsApp.'
        : table ? 'Mesa ' + table + ' · consumo mínimo ' + minimum + '.'
        : 'Toca una mesa del mapa, o reserva sin elegir.';
      if (night.value) {
        wa.href = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(text);
        wa.removeAttribute('aria-disabled');
      } else {
        wa.removeAttribute('href');
        wa.setAttribute('aria-disabled', 'true');
      }
    }
    // mesas ya tomadas por noche (config.ocupadas): se apagan en el mapa y no se pueden elegir.
    function occupied() {
      const off = (config.ocupadas || {})[night.value] || [];
      all('.map .t').forEach(g => {
        const is = off.includes(g.dataset.mesa);
        g.classList.toggle('off', is);
        if (is) g.setAttribute('aria-disabled', 'true'); else g.removeAttribute('aria-disabled');
        if (!g.dataset.label) g.dataset.label = g.getAttribute('aria-label');
        g.setAttribute('aria-label', is ? (g.dataset.mesa.startsWith('VIP') ? g.dataset.mesa : 'Mesa ' + g.dataset.mesa) + ', no disponible' : g.dataset.label);
      });
      if (off.includes(table)) {
        table = '';
        all('.map .t').forEach(o => o.setAttribute('aria-pressed', 'false'));
      }
    }
    function select() {
      occupied();
      result.textContent = '';
      share.hidden = !night.value || !(navigator.share || navigator.clipboard?.writeText);
      markNight(night.value);
      message();
    }
    function render() {
      const {dates, current} = updated();
      const preferred = night.value || params.get('fecha');
      const day = params.get('dia');
      const expired = $('.expired');
      const unavailable = preferred && !dates.includes(preferred);
      expired.hidden = !unavailable;
      night.replaceChildren(...dates.map(d => new Option(pretty(d), d)));
      if (unavailable) {
        const sp = extra[preferred] || {};
        expired.textContent = sp.mesas && preferred >= current
          ? 'Para el ' + pretty(preferred) + ' las mesas se reservan al ' + phone10(sp.mesas) + '.'
          : weekday(preferred) && preferred < current
          ? 'Esa fecha ya pasó. Elige otra noche.'
          : 'Esa fecha no está en el programa. Elige otra noche.';
        const prompt = new Option('elige una fecha', '');
        prompt.disabled = true;
        night.prepend(prompt);
        night.value = '';
      } else {
        night.value = preferred || dates.find(d => weekday(d) === day) || dates[0];
      }
      $('#choices').hidden = false;
      select();
    }
    programme.addEventListener('click',event=>{
      const link=event.target.closest('[data-dia]');
      if(!link || link.dataset.ext || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      if (updated().dates.includes(link.dataset.dia)) {
        night.value=link.dataset.dia;
        night.dispatchEvent(new Event('change'));
      } else render();
      calendar.close();
    });
    night.addEventListener('change', () => {
      if (night.value && location.protocol!=='file:') history.replaceState(history.state,'',href(night.value));
      $('.expired').hidden = true;
      select();
    });
    wa.addEventListener('click', event => {
      if (!updated().dates.includes(night.value)) {
        event.preventDefault();
        render();
        night.focus();
      }
    });
    refresh.push(render);
    render();
    // la hoja de reservas manda las mesas tomadas por noche. Tarda unos segundos en responder: mientras tanto se usa
    // la última lista que este navegador recibió (o la de config.js) y el mapa no deja elegir hasta que llegue.
    const map = $('.map');
    let first = true;
    const ready = () => { if (first) { first = false; map.classList.remove('wait'); message(); } };
    // lo de config.js se suma a lo que manda la hoja: una mesa apagada en cualquiera de los dos queda apagada.
    const fijas = config.ocupadas || {};
    const junta = extra => {
      const out = Object.assign({}, fijas, extra);
      Object.keys(fijas).forEach(k => { out[k] = Array.from(new Set([].concat(fijas[k], (extra || {})[k] || []))); });
      return out;
    };
    function sheet() {
      if (!config.hoja || !window.fetch) return ready();
      fetch(config.hoja + '?ocupadas=1').then(r => r.json()).then(d => {
        if (!d || !d.ocupadas) return;
        config.ocupadas = junta(d.ocupadas);
        try { localStorage.setItem('arde-ocupadas', JSON.stringify(d.ocupadas)); } catch (e) {}
        occupied();
        message();
      }).catch(() => {}).then(ready);
    }
    try { config.ocupadas = junta(JSON.parse(localStorage.getItem('arde-ocupadas') || '{}')); occupied(); } catch (e) {}
    if (config.hoja && window.fetch) {
      map.classList.add('wait');
      pick.textContent = 'Buscando las mesas disponibles…';
      setTimeout(ready, 9000);
    }
    sheet();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sheet(); });
  }
  if ($('#whatsapp')) booking();

  // Al volver de WhatsApp o pasar las 06:00 no se conserva una fecha vencida.
  if (refresh.length) {
    let previous = plan([], config.desde).current;
    const check = () => {
      const today = plan([], config.desde).current;
      if (today !== previous) {
        previous = today;
        refresh.forEach(fn => fn());
      }
    };
    setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    addEventListener('pageshow', check);
  }

  const map = $('[data-map]');
  if (map) $('button', map).addEventListener('click', () => {
    const frame = document.createElement('iframe');
    frame.src = map.dataset.map;
    frame.title = 'Mapa de Av. Tiradentes 26, Naco, Santo Domingo';
    frame.referrerPolicy = 'no-referrer';
    map.replaceChildren(frame);
    frame.focus({preventScroll:true});
    frame.scrollIntoView({block:'nearest'});
  });
  const recipes = $('#recipes');
  if (recipes) {
    const drinks = all('.drink');
    const open = () => drinks.every(d => d.open);
    const caption = () => {
      recipes.firstChild.textContent = open() ? 'cerrar todos ' : 'ver todos ';
      $('svg', recipes).style.transform = open() ? 'rotate(45deg)' : '';
    };
    recipes.hidden = false;
    recipes.addEventListener('click', () => {
      const show = !open();
      drinks.forEach(d => d.open = show);
      caption();
    });
    drinks.forEach(d => d.addEventListener('toggle', caption));
    caption();
  }
})();
