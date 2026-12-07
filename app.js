/* Viatges: cost d'un viatge en cotxe elèctric a partir del % de bateria del navegador */
'use strict';

const KEY = 'viatges-v1';
const DEFAULTS = { cap: 75, home: 0.125, loss: 10, sc: 0.45 };

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => {
  if (v === '' || v == null) return NaN;
  return parseFloat(String(v).replace(',', '.'));
};
const eur = new Intl.NumberFormat('ca-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fE = n => eur.format(Math.round(n * 100) / 100 + 0);
const fN = (n, d = 0) => new Intl.NumberFormat('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
const fIn = n => (n == null || n === '' || isNaN(n)) ? '' : String(n).replace('.', ',');

/* ---------- dades ---------- */

const newDraft = () => ({ id: null, dest: '', round: true, km: '', s: '', a: '', stops: [], extra: '', people: 1 });

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY)) || {};
    return {
      settings: { ...DEFAULTS, ...(d.settings || {}) },
      draft: { ...newDraft(), ...(d.draft || {}) },
      trips: Array.isArray(d.trips) ? d.trips : [],
    };
  } catch { return { settings: { ...DEFAULTS }, draft: newDraft(), trips: [] }; }
}
const db = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(db));

/* ---------- càlcul ---------- */

function calc(d, st = db.settings) {
  const s = num(d.s), a = num(d.a);
  if (isNaN(s) || isNaN(a)) return { ok: false, msg: 'Posa el % de bateria amb què surts i amb què arribes. Te’l dona el navegador del cotxe.' };
  const pct = [s, a];
  let scPct = 0, scEur100 = 0;
  for (const [i, p] of d.stops.entries()) {
    const pa = num(p.a), ps = num(p.s), pr = num(p.p);
    if (isNaN(pa) || isNaN(ps)) return { ok: false, msg: `Completa el Supercarregador ${i + 1}: amb quin % hi arribes i amb quin en surts.` };
    if (ps < pa) return { ok: false, err: true, msg: `Al Supercarregador ${i + 1} has de sortir amb més % del que hi arribes.` };
    pct.push(pa, ps);
    scPct += ps - pa;
    scEur100 += (ps - pa) * (isNaN(pr) ? st.sc : pr);
  }
  if (pct.some(v => v < 0 || v > 100)) return { ok: false, err: true, msg: 'Els percentatges han d’anar de 0 a 100.' };
  const cons = s - a + scPct;
  if (cons <= 0) return { ok: false, err: true, msg: 'Amb aquestes dades el viatge no gasta bateria. Revisa el % de sortida i d’arribada.' };

  const mult = d.round ? 2 : 1;
  const scUsed = Math.min(scPct, cons);
  const scale = scPct > 0 ? scUsed / scPct : 0;
  const scKWh = scUsed / 100 * st.cap * mult;
  const scCost = scEur100 / 100 * st.cap * scale * mult;
  const homeKWh = (cons - scUsed) / 100 * st.cap * mult;
  const homeCost = homeKWh * st.home * (1 + st.loss / 100);
  const extra = isNaN(num(d.extra)) ? 0 : num(d.extra);
  const energy = homeCost + scCost;
  const total = energy + extra;
  const people = Math.max(1, d.people | 0);
  const km = num(d.km);
  const kmTot = isNaN(km) ? null : km * mult;
  return {
    ok: true, cons: cons * mult, kWh: homeKWh + scKWh, homeKWh, homeCost, scKWh, scCost,
    energy, extra, total, people, per: total / people, kmTot,
    per100: kmTot ? energy / kmTot * 100 : null,
  };
}

/* ---------- icones ---------- */

const I = {
  trip: '<svg viewBox="0 0 28 28"><circle cx="7" cy="21" r="2.6"/><circle cx="21" cy="7" r="2.6"/><path d="M9.5 21H18a3.5 3.5 0 0 0 0-7h-8a3.5 3.5 0 0 1 0-7h8.5"/></svg>',
  history: '<svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="10"/><path d="M14 8.5V14l3.5 2.2"/></svg>',
  settings: '<svg viewBox="0 0 28 28"><path d="M4 8h20M4 14h20M4 20h20" stroke-width="1.6"/><circle cx="10" cy="8" r="2.6" fill="var(--bg)"/><circle cx="18" cy="14" r="2.6" fill="var(--bg)"/><circle cx="8" cy="20" r="2.6" fill="var(--bg)"/></svg>',
  bolt: '<svg viewBox="0 0 24 24"><path d="M13.2 2.5 5 13.6h6l-1.2 7.9L18 10.4h-6l1.2-7.9Z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3.5v11M8 7.2l4-3.9 4 3.9"/><path d="M8.5 10.5H7a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1.5"/></svg>',
  chev: '<svg viewBox="0 0 24 24" class="chev"><path d="M9.5 6 15.5 12l-6 6"/></svg>',
};

/* ---------- navegació ---------- */

let tab = 'trip';
const TABS = { trip: ['Viatge', I.trip], history: ['Historial', I.history], settings: ['Ajustos', I.settings] };

function renderTabbar() {
  $('#tabbar').innerHTML = Object.entries(TABS).map(([k, [t, ic]]) =>
    `<button class="tab${k === tab ? ' on' : ''}" data-tab="${k}">${ic}<span>${t}</span></button>`).join('');
}
$('#tabbar').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]');
  if (!b) return;
  go(b.dataset.tab);
});
function go(t) {
  tab = t;
  renderTabbar();
  render(true);
  window.scrollTo(0, 0);
}
function render(anim) {
  const v = $('#view');
  v.className = 'view' + (anim ? ' enter' : '');
  v.innerHTML = tab === 'trip' ? viewTrip() : tab === 'history' ? viewHistory() : viewSettings();
  if (tab === 'trip') updateResult();
}

let toastT;
function toast(t) {
  const el = $('#toast');
  el.textContent = t;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), 1800);
}

/* ---------- pantalla Viatge ---------- */

const pctInput = (field, val, ph = '%') =>
  `<input data-f="${field}" inputmode="numeric" maxlength="3" placeholder="${ph}" value="${esc(fIn(val))}" class="tnum">`;

function viewTrip() {
  const d = db.draft;
  const stops = d.stops.map((p, i) => `
      <div class="row stop-head"><span class="stop-badge">${I.bolt}</span><span class="lbl">Supercarregador${d.stops.length > 1 ? ' ' + (i + 1) : ''}</span><button class="link" data-act="del-stop" data-i="${i}">Treure</button></div>
      <div class="row in"><span class="lbl">Hi arribes amb</span>${pctInput(`stop.${i}.a`, p.a)}<span class="unit">%</span></div>
      <div class="row in"><span class="lbl">En surts amb</span>${pctInput(`stop.${i}.s`, p.s)}<span class="unit">%</span></div>
      <div class="row in"><span class="lbl">Preu</span><input data-f="stop.${i}.p" inputmode="decimal" placeholder="${fIn(db.settings.sc)}" value="${esc(fIn(p.p))}"><span class="unit">€/kWh</span></div>`).join('');

  return `
    <header class="top">
      <div>
        <div class="eyebrow">${d.id ? 'Viatge desat' : 'Nou viatge'}</div>
        <h1>Viatge</h1>
      </div>
      <button class="link strong" data-act="new">Nou</button>
    </header>

    <section class="hero" id="hero"></section>

    <div class="group-head"><span>Ruta</span></div>
    <div class="list">
      <div class="row"><input class="wide" data-f="dest" placeholder="Destinació" value="${esc(d.dest)}" autocomplete="off" enterkeyhint="done"></div>
      <div class="row"><div class="seg" role="tablist">
        <button data-act="round" data-v="0" class="${d.round ? '' : 'on'}">Només anada</button>
        <button data-act="round" data-v="1" class="${d.round ? 'on' : ''}">Anada i tornada</button>
      </div></div>
      <div class="row"><span class="lbl">Distància d’anada</span><input data-f="km" inputmode="decimal" placeholder="Opcional" value="${esc(fIn(d.km))}"><span class="unit">km</span></div>
    </div>

    <div class="group-head"><span>Bateria</span></div>
    <div class="list">
      <div class="row"><span class="lbl">Surts amb</span>${pctInput('s', d.s)}<span class="unit">%</span></div>
      ${stops}
      <div class="row"><span class="lbl">${d.stops.length ? 'Arribes al destí amb' : 'Arribes amb'}</span>${pctInput('a', d.a)}<span class="unit">%</span></div>
      <div class="row tap" data-act="add-stop"><span class="stop-badge">${I.plus}</span><span class="lbl" style="color:var(--link)">Afegir Supercarregador</span></div>
    </div>
    <p class="foot">${d.round ? 'Posa les dades de l’anada. La tornada es compta igual.' : 'Les dades que et dona el navegador en posar la destinació.'}</p>

    <div class="group-head"><span>Despeses i persones</span></div>
    <div class="list">
      <div class="row"><span class="lbl">Peatges i pàrquing</span><input data-f="extra" inputmode="decimal" placeholder="0" value="${esc(fIn(d.extra))}"><span class="unit">€</span></div>
      <div class="row"><span class="lbl">Persones</span>
        <div class="stepper">
          <button data-act="people" data-v="-1" ${d.people <= 1 ? 'disabled' : ''} aria-label="Menys">${I.minus}</button>
          <span class="div"></span><span class="n" id="people-n">${d.people}</span><span class="div"></span>
          <button data-act="people" data-v="1" ${d.people >= 9 ? 'disabled' : ''} aria-label="Més">${I.plus}</button>
        </div>
      </div>
    </div>

    <div id="detail"></div>

    <div class="actions">
      <button class="pill gray" data-act="save" id="btn-save">${d.id ? 'Desar canvis' : 'Desar'}</button>
      <button class="pill blue" data-act="share" id="btn-share">${I.share}Compartir</button>
    </div>
    ${d.id ? '<button class="pill red" style="width:100%" data-act="delete">Eliminar el viatge</button>' : ''}
  `;
}

function updateResult() {
  const d = db.draft, r = calc(d);
  const hero = $('#hero'), det = $('#detail');
  if (!hero) return;
  $('#btn-save').disabled = $('#btn-share').disabled = !r.ok;
  if (!r.ok) {
    hero.innerHTML = `<div class="k">Cost del viatge</div><div class="total empty tnum">— €</div><p class="hint${r.err ? ' err' : ''}">${esc(r.msg)}</p>`;
    det.innerHTML = '';
    return;
  }
  const hp = r.kWh ? r.homeKWh / r.kWh * 100 : 0;
  const sp = 100 - hp;
  hero.innerHTML = `
    <div class="k">Cost del viatge${d.dest ? ' a ' + esc(d.dest) : ''}</div>
    <div class="total tnum">${fE(r.total)}</div>
    ${r.people > 1 ? `<div class="per tnum">${fE(r.per)} per persona</div>` : ''}
    <div class="batt">
      <div class="batt-bar">${hp > 0 ? `<span class="home" style="width:${hp}%"></span>` : ''}${sp > 0.01 ? `<span class="sc" style="width:${sp}%"></span>` : ''}</div>
      <div class="batt-legend">
        ${r.homeKWh > 0 ? `<span><i class="home"></i>Casa ${fN(r.homeKWh)} kWh · ${fE(r.homeCost)}</span>` : ''}
        ${r.scKWh > 0 ? `<span><i class="sc"></i>Supercarregador ${fN(r.scKWh)} kWh · ${fE(r.scCost)}</span>` : ''}
      </div>
    </div>`;
  det.innerHTML = `
    <div class="group-head"><span>Detall</span></div>
    <div class="list">
      <div class="row"><span class="lbl">Bateria gastada</span><span class="val tnum">${fN(r.cons)} % · ${fN(r.kWh)} kWh</span></div>
      <div class="row"><span class="lbl">Electricitat</span><span class="val tnum">${fE(r.energy)}</span></div>
      ${r.extra ? `<div class="row"><span class="lbl">Peatges i pàrquing</span><span class="val tnum">${fE(r.extra)}</span></div>` : ''}
      ${r.kmTot ? `<div class="row"><span class="lbl">Distància total</span><span class="val tnum">${fN(r.kmTot)} km</span></div>
      <div class="row"><span class="lbl">Electricitat per 100 km</span><span class="val tnum">${fE(r.per100)}</span></div>` : ''}
      ${r.people > 1 ? `<div class="row title"><span class="lbl">Cadascú</span><span class="tnum">${fE(r.per)}</span></div>` : ''}
    </div>`;
}

function shareText(d, r) {
  const lines = [`Viatge${d.dest ? ' a ' + d.dest : ''}${d.round ? ' (anada i tornada)' : ''}`];
  if (r.kmTot) lines.push(`${fN(r.kmTot)} km`);
  lines.push('', `Electricitat: ${fE(r.energy)}`);
  if (r.extra) lines.push(`Peatges i pàrquing: ${fE(r.extra)}`);
  lines.push(`Total: ${fE(r.total)}`);
  if (r.people > 1) lines.push('', `Som ${r.people}: ${fE(r.per)} cadascú`);
  return lines.join('\n');
}

function setField(f, v) {
  const d = db.draft;
  if (f.startsWith('stop.')) {
    const [, i, k] = f.split('.');
    d.stops[+i][k] = v;
  } else d[f] = v;
  save();
}

/* ---------- pantalla Historial ---------- */

const MONTHS = ['gener', 'febrer', 'març', 'abril', 'maig', 'juny', 'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre'];
const fDate = iso => { const t = new Date(iso); return `${t.getDate()} ${MONTHS[t.getMonth()].slice(0, 3)}.`; };

function viewHistory() {
  const trips = [...db.trips].sort((a, b) => b.date.localeCompare(a.date));
  const head = `<header class="top"><div><div class="eyebrow">${trips.length ? trips.length + (trips.length === 1 ? ' viatge' : ' viatges') : 'Viatges desats'}</div><h1>Historial</h1></div></header>`;
  if (!trips.length) return head + `<div class="empty">${I.history}Encara no has desat cap viatge.<br>Quan en calculis un, toca Desar.</div>`;

  const year = new Date().getFullYear();
  const yearTrips = trips.filter(t => new Date(t.date).getFullYear() === year);
  const yTotal = yearTrips.reduce((s, t) => s + calc(t).energy, 0);
  const yKm = yearTrips.reduce((s, t) => s + (calc(t).kmTot || 0), 0);

  let html = head + `<div class="sum"><div><div class="k">Electricitat ${year}</div><div class="v tnum">${fE(yTotal)}</div></div><div><div class="k">Quilòmetres ${year}</div><div class="v tnum">${yKm ? fN(yKm) : '—'}</div></div></div>`;
  let cur = '';
  for (const t of trips) {
    const dt = new Date(t.date), key = `${MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
    if (key !== cur) {
      if (cur) html += '</div>';
      html += `<div class="group-head"><span>${key}</span></div><div class="list">`;
      cur = key;
    }
    const r = calc(t);
    html += `<div class="trip-row" data-act="open" data-id="${t.id}">
      <div class="lbl"><div class="t">${esc(t.dest || 'Sense destinació')}</div><div class="sub">${fDate(t.date)} · ${t.round ? 'anada i tornada' : 'només anada'}${r.ok && r.kmTot ? ' · ' + fN(r.kmTot) + ' km' : ''}</div></div>
      <div class="amt"><b>${r.ok ? fE(r.total) : '—'}</b>${r.ok && r.people > 1 ? `<span>${fE(r.per)} c/u</span>` : ''}</div>${I.chev}</div>`;
  }
  return html + '</div>';
}

/* ---------- pantalla Ajustos ---------- */

function viewSettings() {
  const s = db.settings;
  const homeEff = s.home * (1 + s.loss / 100);
  return `
    <header class="top"><div><div class="eyebrow">Cotxe i preus</div><h1>Ajustos</h1></div></header>
    <div class="group-head"><span>Cotxe</span></div>
    <div class="list">
      <div class="row"><span class="lbl">Bateria útil</span><input data-s="cap" inputmode="decimal" value="${fIn(s.cap)}"><span class="unit">kWh</span></div>
    </div>
    <p class="foot">Cada 1 % de bateria són ${fN(s.cap / 100, 2)} kWh.</p>

    <div class="group-head"><span>Preus</span></div>
    <div class="list">
      <div class="row"><span class="lbl">Llum de casa</span><input data-s="home" inputmode="decimal" value="${fIn(s.home)}"><span class="unit">€/kWh</span></div>
      <div class="row"><span class="lbl">Pèrdues en carregar</span><input data-s="loss" inputmode="decimal" value="${fIn(s.loss)}"><span class="unit">%</span></div>
      <div class="row"><span class="lbl">Supercarregador</span><input data-s="sc" inputmode="decimal" value="${fIn(s.sc)}"><span class="unit">€/kWh</span></div>
    </div>
    <p class="foot" id="eff">Preu de la factura amb impostos. Amb les pèrdues, cada kWh carregat a casa surt a ${fN(homeEff, 3)} €. El del Supercarregador es pot canviar a cada viatge.</p>

    ${db.trips.length ? '<div class="actions"><button class="pill red" style="width:100%" data-act="wipe">Esborrar l’historial</button></div>' : ''}
  `;
}

/* ---------- esdeveniments ---------- */

$('#view').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.f) {
    let v = t.value;
    if (t.inputMode === 'numeric') { v = v.replace(/\D/g, '').slice(0, 3); if (v !== t.value) t.value = v; }
    setField(t.dataset.f, v);
    updateResult();
  } else if (t.dataset.s) {
    const n = num(t.value);
    if (!isNaN(n) && n >= 0) {
      db.settings[t.dataset.s] = n;
      save();
      const s = db.settings;
      const eff = $('#eff');
      if (eff) eff.textContent = `Preu de la factura amb impostos. Amb les pèrdues, cada kWh carregat a casa surt a ${fN(s.home * (1 + s.loss / 100), 3)} €. El del Supercarregador es pot canviar a cada viatge.`;
    }
  }
});

$('#view').addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.target.blur();
});

$('#view').addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const d = db.draft;
  switch (b.dataset.act) {
    case 'round':
      d.round = b.dataset.v === '1'; save(); render(); break;
    case 'add-stop':
      d.stops.push({ a: '', s: '', p: '' }); save(); render();
      document.querySelector(`[data-f="stop.${d.stops.length - 1}.a"]`)?.focus();
      break;
    case 'del-stop':
      d.stops.splice(+b.dataset.i, 1); save(); render(); break;
    case 'people': {
      d.people = Math.min(9, Math.max(1, d.people + +b.dataset.v)); save();
      $('#people-n').textContent = d.people;
      b.parentElement.querySelectorAll('button')[0].disabled = d.people <= 1;
      b.parentElement.querySelectorAll('button')[1].disabled = d.people >= 9;
      updateResult();
      break;
    }
    case 'new':
      db.draft = newDraft(); save(); render(true); window.scrollTo(0, 0); break;
    case 'save': {
      if (!calc(d).ok) return;
      if (d.id) {
        const i = db.trips.findIndex(t => t.id === d.id);
        if (i >= 0) db.trips[i] = { ...db.trips[i], ...structuredClone(d), id: d.id };
      } else {
        d.id = Date.now().toString(36);
        db.trips.push({ ...structuredClone(d), date: new Date().toISOString() });
      }
      save(); render(); toast('Viatge desat');
      break;
    }
    case 'share': {
      const r = calc(d);
      if (!r.ok) return;
      const text = shareText(d, r);
      if (navigator.share) {
        try { await navigator.share({ text }); } catch { /* cancel·lat */ }
      } else {
        try { await navigator.clipboard.writeText(text); toast('Copiat'); } catch { toast('No s’ha pogut copiar'); }
      }
      break;
    }
    case 'delete':
      if (!confirm('Vols eliminar aquest viatge de l’historial?')) return;
      db.trips = db.trips.filter(t => t.id !== d.id);
      db.draft = newDraft(); save(); render(true); toast('Viatge eliminat');
      break;
    case 'open': {
      const t = db.trips.find(x => x.id === b.dataset.id);
      if (!t) return;
      db.draft = { ...newDraft(), ...structuredClone(t) };
      delete db.draft.date;
      save(); go('trip');
      break;
    }
    case 'wipe':
      if (!confirm('S’esborraran tots els viatges desats. Vols continuar?')) return;
      db.trips = []; save(); render(); toast('Historial esborrat');
      break;
  }
});

/* ---------- inici ---------- */

renderTabbar();
render(true);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
