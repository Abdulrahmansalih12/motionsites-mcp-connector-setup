(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const M = window.MEDIA || {};

  /* ================= Inhalte: hier anpassen ================= */
  const SERVICES = [ // group: nur eine Leistung pro Gruppe
    { id: 'schnitt', name: 'Haarschnitt', info: 'Waschen, Schere, Föhnen', min: 35, eur: 38, group: 'haar', on: true },
    { id: 'fade', name: 'Skin Fade', info: 'Auf null auslaufend, Deckhaar mit Schere', min: 45, eur: 44, group: 'haar' },
    { id: 'bart', name: 'Bart trimmen', info: 'Form, Länge und saubere Kontur', min: 20, eur: 22, group: 'bart', on: true },
    { id: 'rasur', name: 'Heißtuch-Rasur', info: 'Mit offenem Messer', min: 30, eur: 34, group: 'bart' },
    { id: 'grau', name: 'Grau kaschieren', info: 'Dezente Tönung, hält etwa vier Wochen', min: 20, eur: 26 },
    { id: 'massage', name: 'Kopfmassage', info: 'Mit Haarwasser', min: 10, eur: 14 },
    { id: 'brauen', name: 'Augenbrauen', info: 'Mit Schere und Pinzette', min: 5, eur: 8 }
  ];
  const COMBO = 6; // Euro Nachlass für Haar + Bart
  const BARBERS = [
    { id: 'emil', name: 'Emil', info: 'Rasur mit dem Messer, klassische Schnitte' },
    { id: 'samir', name: 'Samir', info: 'Fades und scharfe Konturen' },
    { id: 'jonas', name: 'Jonas', info: 'Längeres Haar, Locken, Bärte' }
  ];
  const HOURS = [null, null, [9, 19], [9, 19], [9, 20], [9, 20], [9, 16]]; // So..Sa
  const HOLIDAYS = ['1-1', '5-1', '10-3', '12-25', '12-26'];
  /* ========================================================== */

  const DAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const euro = (n) => n + ' €';
  const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const openOn = (d) => (HOLIDAYS.includes(d.getMonth() + 1 + '-' + d.getDate()) ? null : HOURS[d.getDay()]);

  /* ---------- Navigation ---------- */
  const nav = $('.nav'), sheet = $('.sheet'), mbtn = $('.menu-btn');
  const setMenu = (o) => { nav.classList.toggle('open', o); mbtn.setAttribute('aria-expanded', o); mbtn.textContent = o ? 'Zu' : 'Menü'; };
  mbtn.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  new IntersectionObserver(([e]) => nav.classList.toggle('solid', e.isIntersecting), { rootMargin: '0px 0px -88% 0px' }).observe(sheet);
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const el = document.getElementById(a.hash.slice(1)); if (!el) return;
    e.preventDefault(); setMenu(false);
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    if (el.id !== 'top') { el.tabIndex = -1; el.style.outline = '0'; el.focus({ preventScroll: true }); }
  });

  /* ---------- Leistungen + Kamm ---------- */
  const picked = new Set(SERVICES.filter((s) => s.on).map((s) => s.id));
  const list = $('.menu-list');
  list.innerHTML = SERVICES.map((s) => `<label class="svc"><input type="checkbox" value="${s.id}"><b>${s.name}</b><span class="eur">${euro(s.eur)}</span><small>${s.info}</small><small>${s.min} Min.</small></label>`).join('');
  const TEETH = 24, comb = $('.comb'), step = 1200 / TEETH;
  comb.innerHTML = `<rect width="1200" height="26"/><rect class="spine-on" width="1200" height="26"/>` +
    Array.from({ length: TEETH }, (_, i) => `<rect class="t" style="--i:${i}" x="${(i * step + step * 0.2).toFixed(1)}" y="26" width="${step * 0.6}" height="94"/>`).join('');
  const teeth = $$('.t', comb), spine = $('.spine-on', comb);

  function totals() {
    const s = SERVICES.filter((x) => picked.has(x.id));
    const groups = new Set(s.map((x) => x.group)), combo = groups.has('haar') && groups.has('bart');
    return { s, combo, min: s.reduce((a, x) => a + x.min, 0), eur: s.reduce((a, x) => a + x.eur, 0) - (combo ? COMBO : 0) };
  }
  let shown = 0, countRaf = 0;
  function countTo(v) {
    const el = $('.sum strong'), from = shown, t0 = performance.now(); cancelAnimationFrame(countRaf);
    if (reduced) { shown = v; el.textContent = euro(v); return; }
    (function f(t) { const k = Math.min(1, Math.max(0, (t - t0) / 450)); shown = Math.round(from + (v - from) * (1 - (1 - k) ** 3)); el.textContent = euro(shown); if (k < 1) countRaf = requestAnimationFrame(f); })(t0);
  }
  function toggle(id, on) {
    const s = SERVICES.find((x) => x.id === id);
    if (on && s.group) SERVICES.forEach((x) => x.group === s.group && picked.delete(x.id));
    on ? picked.add(id) : picked.delete(id);
    renderServices(); renderBooking();
  }
  function renderServices() {
    $$('input', list).forEach((i) => (i.checked = picked.has(i.value)));
    const t = totals(), alt = [];
    t.s.forEach((x, k) => { for (let i = 0; i < x.min / 5; i++) alt.push(k % 2); });
    teeth.forEach((el, i) => { el.classList.toggle('on', i < alt.length); el.classList.toggle('alt', !!alt[i]); });
    spine.style.transform = `scaleX(${alt.length / TEETH})`;
    $('.sum-time').textContent = t.min ? `${t.min} Minuten im Stuhl` : 'Noch nichts ausgewählt';
    $('.sum-note').textContent = t.combo ? `inkl. ${COMBO} € Nachlass für Haar und Bart` : '';
    countTo(t.eur);
  }
  list.addEventListener('change', (e) => toggle(e.target.value, e.target.checked));
  $$('[data-pick]').forEach((b) => b.addEventListener('click', () => { toggle(b.dataset.pick, true); b.textContent = 'Rasur ist ausgewählt'; }));

  /* ---------- Rasur-Film: nahtlose Schleife, läuft nur im Bild ---------- */
  if (!reduced) {
    const vids = $$('.shave-film video'); let c = 0, vis = false, raf = 0;
    const play = (v) => { const r = v.play(); r && r.catch(() => {}); };
    const loop = () => {
      if (!vis) return;
      const v = vids[c], n = vids[1 - c];
      if (v.currentTime > 0.03) v.classList.add('on');
      if (v.currentTime >= 4) { n.currentTime = 0; play(n); n.style.zIndex = 2; v.style.zIndex = 1; n.classList.add('on'); c = 1 - c; setTimeout(() => { if (vids[c] !== v) { v.classList.remove('on'); v.pause(); } }, 320); }
      raf = requestAnimationFrame(loop);
    };
    new IntersectionObserver(([e]) => {
      vis = e.isIntersecting; cancelAnimationFrame(raf);
      if (vis) { vids.forEach((v) => { if (!v.src) v.src = M['assets/razor.mp4'] || 'assets/razor.mp4'; }); play(vids[c]); loop(); } else vids.forEach((v) => v.pause());
    }, { rootMargin: '120px' }).observe($('.shave-film'));
  }

  /* ---------- Vorher/Nachher ----------
     Gezeichnete Beispiele. Für echte Fotos: before/after als Bildpfade eintragen. */
  const CUTS = [
    { name: 'Skin Fade', info: 'Seiten auf null, oben Struktur', before: { hair: 'wild', beard: 26 }, after: { hair: 'fade', beard: 0 }, seed: 7 },
    { name: 'Slick Back', info: 'Lang genug zum Zurücklegen', before: { hair: 'long', beard: 14 }, after: { hair: 'slick', beard: 0 }, seed: 21 },
    { name: 'Schnitt mit Vollbart', info: 'Kurzes Haar, Bart in Form', before: { hair: 'wild', beard: 52 }, after: { hair: 'crop', beard: 24 }, seed: 40 }
  ];
  const sl = $('.sliders');
  CUTS.forEach((cut) => {
    const el = document.createElement('div'); el.className = 'ba';
    el.innerHTML = `<div class="ba-box"><span class="tag l">Vorher</span><span class="tag r">Nachher</span>
      <span class="grip"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6"/></svg></span>
      <input type="range" min="0" max="100" value="50" aria-label="${cut.name}: Vorher und Nachher vergleichen"></div><h3>${cut.name}</h3><p>${cut.info}</p>`;
    const box = $('.ba-box', el);
    [['nach', cut.after], ['vor', cut.before]].forEach(([cls, d]) => {
      let m;
      if (typeof d === 'string') { m = new Image(); m.src = d; m.alt = ''; m.loading = 'lazy'; }
      else { m = document.createElement('canvas'); m.width = 800; m.height = 1000; }
      m.className = cls; box.prepend(m);
      if (typeof d !== 'string') el.addEventListener('draw', () => drawHead(m, d, cut.seed));
    });
    $('input', el).addEventListener('input', (e) => el.style.setProperty('--p', e.target.value + '%'));
    sl.append(el);
    new IntersectionObserver((es, o) => { if (es.some((e) => e.isIntersecting)) { o.disconnect(); el.dispatchEvent(new Event('draw')); } }, { rootMargin: '600px' }).observe(el);
  });

  function drawHead(cv, look, seed) {
    const c = cv.getContext('2d'); c.scale(2, 2); c.lineCap = 'round'; c.lineJoin = 'round';
    let r = seed * 7919; const rnd = () => { r = (r + 0x6d2b79f5) | 0; let t = Math.imul(r ^ (r >>> 15), 1 | r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const head = new Path2D('M262 152C270 172 279 186 280 203C280 212 277 218 280 227C288 243 302 260 303 268C303 276 291 277 285 279C284 285 290 290 290 296C290 301 285 303 283 305C288 309 289 315 286 320C281 327 283 333 285 341C286 356 274 366 258 367C242 367 228 361 217 354C214 380 218 408 238 430C262 446 300 452 330 470L340 500L40 500L48 474C78 456 112 446 122 424C130 398 126 360 116 330C92 300 80 262 82 222C86 150 130 104 186 102C228 102 254 124 262 152Z');
    const g = c.createLinearGradient(90, 0, 310, 0); g.addColorStop(0, '#1a2822'); g.addColorStop(0.62, '#4d4a38'); g.addColorStop(1, '#a98452');
    c.fillStyle = g; c.fill(head);
    // Umhang
    c.fillStyle = '#0f1815'; c.beginPath(); c.moveTo(104, 440); c.bezierCurveTo(150, 420, 210, 424, 246, 432); c.bezierCurveTo(300, 446, 340, 462, 364, 500); c.lineTo(20, 500); c.bezierCurveTo(40, 470, 70, 452, 104, 440); c.fill();
    c.strokeStyle = 'rgba(201,155,82,.55)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(104, 440); c.bezierCurveTo(150, 420, 210, 424, 246, 432); c.stroke();
    c.strokeStyle = '#e0b56f'; c.lineWidth = 1.6; c.save(); c.beginPath(); c.rect(212, 140, 120, 290); c.clip(); c.stroke(head); c.restore();
    // Auge, Braue, Ohr
    c.strokeStyle = '#1a130c'; c.lineWidth = 2; c.beginPath(); c.moveTo(273, 212); c.quadraticCurveTo(262, 209, 253, 215); c.moveTo(271, 217); c.quadraticCurveTo(262, 220, 255, 216); c.stroke();
    c.lineWidth = 4; c.beginPath(); c.moveTo(277, 197); c.quadraticCurveTo(262, 189, 247, 197); c.stroke();
    const ear = () => { c.fillStyle = '#6a5c40'; c.strokeStyle = '#c79a58'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(178, 226); c.bezierCurveTo(166, 200, 192, 192, 200, 212); c.bezierCurveTo(204, 232, 194, 240, 192, 254); c.bezierCurveTo(188, 266, 176, 262, 178, 248); c.closePath(); c.fill(); c.stroke(); c.beginPath(); c.moveTo(184, 222); c.bezierCurveTo(182, 208, 194, 208, 193, 222); c.bezierCurveTo(192, 232, 186, 234, 187, 244); c.stroke(); };
    const tones = ['#0c0906', '#1c130b', '#2c1d10', '#443019', '#6d4d27', '#a87a3f'];
    const strand = (x, y, a, len, bend, w) => {
      const q = rnd(); c.strokeStyle = tones[Math.min(5, Math.floor(q * q * 6.4))]; c.lineWidth = w;
      const mx = x + Math.cos(a) * len * 0.55, my = y + Math.sin(a) * len * 0.55, b = a + bend;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, mx + Math.cos(b) * len * 0.5, my + Math.sin(b) * len * 0.5); c.stroke();
    };
    // Kopfhaut in Polarkoordinaten um (180,205): u = 0 Stirn .. 1 Nacken, v = 1 Schädelkante .. 0 Ohr
    const skull = (u) => { const a = -0.62 - u * 3.28; const rx = 98, ry = 103; return [178 + Math.cos(a) * rx, 205 + Math.sin(a) * ry * (Math.sin(a) > 0 ? 1.16 : 1), a]; };
    const hair = look.hair, pts = [];
    for (let i = 0; i < 5200; i++) {
      const u = rnd(), v = Math.sqrt(rnd()), [sx, sy, a] = skull(u);
      const x = 184 + (sx - 184) * (0.16 + 0.84 * v), y = 218 + (sy - 218) * (0.16 + 0.84 * v);
      if (x > 232 && y > 178 + (x - 232) * -0.7) continue;    // Gesicht frei
      if (y > 222 && x > 172) continue;                      // unter dem Ohr
      pts.push({ x, y, a, u, v });
    }
    pts.sort((p, q) => q.y - p.y); // unten zuerst, Deckhaar liegt oben
    let earDone = hair === 'long' || hair === 'wild';
    if (earDone) ear();
    for (const { x, y, a, u, v } of pts) {
      const h = Math.min(1, Math.max(0, (218 - y) / 105)); // 0 Ohrhöhe .. 1 Scheitel
      const j = (rnd() - 0.5);
      if (hair === 'wild') strand(x, y, a + j * 1.5 + 0.35, 26 + rnd() * 34, j * 2.4, 1);
      else if (hair === 'long') strand(x, y, h > 0.45 ? a * 0.35 + 1.9 + j * 0.7 : 1.75 + j * 0.45, 44 + rnd() * 52, (x > 190 ? -0.5 : 0.35) + j * 0.7, 1);
      else if (hair === 'fade') { if (h < 0.12) { if (rnd() < 0.12) strand(x, y, 1.7, 2, 0, 0.6); } else if (h < 0.58) { if (rnd() < (h - 0.05) * 1.7) strand(x, y, 1.9 + j * 0.3, 3 + h * 9, 0, 0.8); } else strand(x, y, a + 0.75 + j * 0.7, 13 + rnd() * 13 + (u < 0.3 ? 7 : 0), 0.5 + j, 1); }
      else if (hair === 'slick') { if (h < 0.42) { if (rnd() < 0.35 + h * 1.5) strand(x, y, 2.5 + j * 0.2, 6 + h * 14, 0.1, 0.8); } else strand(x, y + 1, a - Math.PI / 2 + 0.16 + j * 0.12, 34 + rnd() * 20, -0.34, 1); }
      else { if (rnd() < 0.3 + h) strand(x, y, h > 0.6 ? a + 1.1 + j * 0.5 : 2 + j * 0.3, h > 0.6 ? 11 + rnd() * 5 : 4 + h * 9, j * 0.3, 0.9); }
    }
    if (!earDone) ear();
    // Bart
    if (look.beard) for (let i = 0; i < 2600; i++) {
      const t = rnd(), s = rnd(), x = 196 + t * 88, top = 236 + t * 66 - (t > 0.8 ? (t - 0.8) * 70 : 0), bot = 338 + Math.sin(t * Math.PI * 0.8) * 26, y = top + (bot - top) * s;
      if (x > 268 && y < 309 && y > 282) continue;
      if (!c.isPointInPath(head, x * 2, y * 2)) continue;
      const tidy = look.beard < 30 && look.hair === 'crop', j = rnd() - 0.5;
      strand(x, y, 1.45 - t * 0.35 + j * (tidy ? 0.3 : 1.1), look.beard * (0.35 + s * 0.65) * (0.7 + rnd() * 0.5), j * (tidy ? 0.2 : 1.2), 0.9);
    }
  }

  /* ---------- Termin (Demo) ---------- */
  const form = $('.booking'), done = $('.done');
  const state = { barber: 'egal', day: null, time: null };
  $('.barbers').insertAdjacentHTML('beforeend', [...BARBERS, { id: 'egal', name: 'Wer frei ist', info: 'Zeigt alle freien Zeiten' }].map((b) => `<label class="barber"><input type="radio" name="barber" value="${b.id}"${b.id === 'egal' ? ' checked' : ''}><b>${b.name}</b><small>${b.info}</small></label>`).join(''));
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  const key = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  const label = (d) => `${DAYS[d.getDay()]}, ${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`;
  const hash = (s) => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  const booked = new Set();
  const busy = (b, d, m) => booked.has(b + key(d) + m) || hash(b + key(d) + m) < 0.34; // erfundene Belegung, bleibt pro Tag gleich
  function freeWith(d, start, min) {
    const o = openOn(d), now = new Date();
    if (!o || start + min > o[1] * 60) return null;
    if (key(d) === key(now) && start < now.getHours() * 60 + now.getMinutes() + 30) return null;
    const who = state.barber === 'egal' ? BARBERS.map((b) => b.id) : [state.barber];
    return who.find((b) => { for (let m = start; m < start + min; m += 30) if (busy(b, d, m)) return false; return true; }) || null;
  }
  function slots(d) { const o = openOn(d), out = []; if (o) for (let m = o[0] * 60; m < o[1] * 60; m += 30) out.push({ m, by: freeWith(d, m, Math.max(5, totals().min)) }); return out; }
  function renderBooking() {
    const t = totals();
    $('.book-sel').textContent = t.min ? `${t.s.map((x) => x.name).join(', ')}. ${t.min} Minuten, ${euro(t.eur)}.` : 'Wählen Sie zuerst oben mindestens eine Leistung aus.';
    const avail = days.map((d) => slots(d).some((s) => s.by));
    if (state.day === null || !avail[state.day]) { state.day = avail.indexOf(true); state.time = null; }
    const row = $('.day-row'), keep = row.scrollLeft;
    row.innerHTML = days.map((d, i) => `<label class="chip"><input type="radio" name="tag" value="${i}" aria-label="${label(d)}${avail[i] ? '' : openOn(d) ? ', ausgebucht' : ', geschlossen'}"${avail[i] ? '' : ' disabled'}${i === state.day ? ' checked' : ''}><small>${i === 0 ? 'Heute' : DAYS[d.getDay()].slice(0, 2)}</small>${d.getDate()}.${d.getMonth() + 1}.</label>`).join('');
    row.scrollLeft = keep;
    const s = state.day < 0 ? [] : slots(days[state.day]).filter((x) => x.by);
    if (!s.some((x) => x.m === state.time)) state.time = null;
    $('.time-row').innerHTML = s.length ? s.map((x) => `<label class="chip"><input type="radio" name="zeit" value="${x.m}"${x.m === state.time ? ' checked' : ''}>${hm(x.m)}</label>`).join('') : '<p>In den nächsten zwei Wochen ist hier nichts frei. Wählen Sie einen anderen Barber.</p>';
  }
  form.addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (name === 'barber') state.barber = value; else if (name === 'tag') { state.day = +value; state.time = null; } else if (name === 'zeit') { state.time = +value; return; } else return;
    renderBooking();
    if (name === 'tag') $(`.day-row input[value="${value}"]`).focus({ preventScroll: true });
  });
  const err = $('.err');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = form.elements.name, k = form.elements.kontakt, t = totals();
    [n, k].forEach((i) => i.removeAttribute('aria-invalid'));
    const fail = (msg, el) => { err.textContent = msg; if (el) { if (el.type !== 'radio' && el.tagName === 'INPUT') el.setAttribute('aria-invalid', 'true'); el.focus(); } };
    if (!t.min) return fail('Wählen Sie oben mindestens eine Leistung aus.');
    if (state.time === null) return fail('Wählen Sie eine Uhrzeit aus.', $('.time-row input'));
    if (!n.value.trim()) return fail('Tragen Sie Ihren Namen ein.', n);
    if (!/^(\S+@\S+\.\S+|[+\d][\d\s/()-]{5,})$/.test(k.value.trim())) return fail('Tragen Sie eine Telefonnummer oder E-Mail-Adresse ein.', k);
    err.textContent = '';
    const d = days[state.day], by = freeWith(d, state.time, t.min);
    for (let m = state.time; m < state.time + t.min; m += 30) booked.add(by + key(d) + m);
    done.innerHTML = `<h3></h3><p></p><button class="btn ghost" type="button">Weiteren Termin buchen</button><p class="demo">Demo: Dieser Termin wurde nicht wirklich gebucht.</p>`;
    $('h3', done).textContent = `${label(d)}, ${hm(state.time)} Uhr bei ${BARBERS.find((b) => b.id === by).name}`;
    $('p', done).textContent = `Bis dann, ${n.value.trim()}. ${t.s.map((x) => x.name).join(', ')}: ${t.min} Minuten, ${euro(t.eur)}, bezahlt wird im Laden.`;
    form.hidden = true; done.hidden = false; done.focus({ preventScroll: true });
    $('#termin').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
    $('button', done).onclick = () => { done.hidden = true; form.hidden = false; state.time = null; renderBooking(); };
  });

  /* ---------- Öffnungszeiten ---------- */
  function renderHours() {
    // Immer Berliner Zeit, egal wo die Besucher sind
    const b = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Berlin' })), o = openOn(b), h = b.getHours() + b.getMinutes() / 60;
    $('.hours tbody').innerHTML = [1, 2, 3, 4, 5, 6, 0].map((i) => `<tr${i === b.getDay() ? ' class="heute"' : ''}><th scope="row">${DAYS[i]}</th><td>${HOURS[i] ? `${HOURS[i][0]} bis ${HOURS[i][1]} Uhr` : 'Geschlossen'}</td></tr>`).join('');
    const now = $('.now'), isOpen = o && h >= o[0] && h < o[1];
    now.classList.toggle('zu', !isOpen);
    if (isOpen) return void (now.textContent = `Gerade geöffnet, heute bis ${o[1]} Uhr.`);
    if (o && h < o[0]) return void (now.textContent = `Gerade geschlossen. Wir öffnen heute um ${o[0]} Uhr.`);
    const n = new Date(b); do n.setDate(n.getDate() + 1); while (!openOn(n));
    now.textContent = `Gerade geschlossen. Wir öffnen wieder am ${DAYS[n.getDay()]} um ${openOn(n)[0]} Uhr.`;
  }
  renderServices(); renderBooking(); renderHours(); setInterval(renderHours, 60000);
})();
