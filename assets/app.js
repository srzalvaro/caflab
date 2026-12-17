import { open, fileId, normalizeCode } from './seal.js';
import { ZONES, EFFORT, paceAt, fmt, dist, dur, fmtDate } from './pace.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

let DATA = null;   // datos descifrados del corredor
let SEL = 0;       // entreno elegido (índice en DATA.workouts)
let LEVEL = 'normal';

const store = {
  get() { try { return localStorage.getItem('caflab_code'); } catch { return null; } },
  set(c) { try { localStorage.setItem('caflab_code', c); } catch { /* sin almacenamiento */ } },
  del() { try { localStorage.removeItem('caflab_code'); } catch { /* sin almacenamiento */ } },
};

function codeFromUrl() {
  const m = /[#&]c=([^&]+)/.exec(location.hash);
  return m ? decodeURIComponent(m[1]) : null;
}

const todayLocal = () => new Date().toLocaleDateString('sv-SE');

async function load(code) {
  const id = await fileId(code);
  const res = await fetch('data/' + id + '.json', { cache: 'no-store' });
  if (!res.ok) throw new Error('código');
  const box = await res.json();
  return JSON.parse(await open(box, normalizeCode(code)));
}

function showLogin(msg) {
  $('view').hidden = true;
  $('login').hidden = false;
  const err = $('login-error');
  err.hidden = !msg;
  err.textContent = msg || '';
}

function pickDefault() {
  const t = todayLocal();
  const ws = DATA.workouts;
  const i = ws.findIndex((w) => w.date >= t);
  return i >= 0 ? i : Math.max(0, ws.length - 1);
}

async function enter(code, remember) {
  try {
    DATA = await load(code);
  } catch {
    return false;
  }
  DATA.workouts.sort((a, b) => a.date.localeCompare(b.date));
  DATA.tests.sort((a, b) => a.date.localeCompare(b.date));
  SEL = pickDefault();
  if (remember) {
    store.set(code);
    if (!codeFromUrl()) history.replaceState(null, '', '#c=' + encodeURIComponent(code));
  }
  $('login').hidden = true;
  $('view').hidden = false;
  render();
  return true;
}

function render() {
  const tests = DATA.tests;
  const last = tests[tests.length - 1];
  $('hello').textContent = 'Hola, ' + DATA.name;
  if (last) {
    $('hero-sub').textContent = 'Último test: ' + fmt(last.sec) + ' en 2 km, el ' + fmtDate(last.date, { day: 'numeric', month: 'short', year: 'numeric' });
    $('thr').textContent = fmt(paceAt(last.sec, 100));
    const unit = el('small', null, ' /km');
    $('thr').appendChild(unit);
  } else {
    $('hero-sub').textContent = 'Todavía no tienes ningún test registrado.';
    $('thr').textContent = '–';
  }
  const used = renderWorkout(last ? last.sec : null);
  renderZones(last ? last.sec : null, used);
  renderChart();
}

function renderWorkout(t) {
  const ws = DATA.workouts;
  const w = ws[SEL];
  const head = $('wo-head'); head.textContent = '';
  const blocks = $('blocks'); blocks.textContent = '';
  const others = $('others'); others.textContent = '';
  const used = {};
  if (!w) {
    head.appendChild(el('p', 'muted', 'Todavía no hay entrenos publicados.'));
    $('seg').hidden = true; $('wo-tip').hidden = true;
    return used;
  }
  head.appendChild(el('div', 'wo-title', w.title));
  head.appendChild(el('div', 'small muted', fmtDate(w.date, { weekday: 'long', day: 'numeric', month: 'long' })));

  const levels = Object.keys(w.levels);
  if (!w.levels[LEVEL]) LEVEL = levels[0];
  const both = levels.length > 1;
  $('seg').hidden = !both;
  ['normal', 'sencillo'].forEach((l) => $('lv-' + l).setAttribute('aria-pressed', String(l === LEVEL)));

  // Una fila: duración + esfuerzo a la izquierda, ritmo y metros a la derecha.
  // Un tramo por tiempo (secs) o por distancia (meters).
  const partRow = ({ secs, meters, effort, suffix }) => {
    const e = EFFORT[effort];
    used[e.zone] = true;
    const row = el('div', 'part');
    const left = el('div');
    const what = meters ? meters.toLocaleString('es-ES') + ' m' : dur(secs);
    left.appendChild(el('b', null, what + ' ' + effort.toLowerCase() + (suffix || '')));
    left.appendChild(el('div', 'small muted', e.zone + ' · ' + e.lo + '–' + e.hi + ' % del test'));
    const right = el('div', 'right');
    if (t) {
      right.appendChild(el('b', null, fmt(paceAt(t, e.hi)) + ' – ' + fmt(paceAt(t, e.lo)) + ' /km'));
      right.appendChild(el('div', 'small muted', meters
        ? 'tiempo ' + fmt(paceAt(t, e.hi) * meters / 1000) + ' – ' + fmt(paceAt(t, e.lo) * meters / 1000)
        : '≈ ' + dist(t, e.lo, secs) + '–' + dist(t, e.hi, secs) + ' m'));
    }
    row.appendChild(left); row.appendChild(right);
    return row;
  };
  // Un tramo es [segundos, esfuerzo], { m: metros, effort } o un grupo anidado { reps, parts }.
  const addParts = (container, parts) => {
    for (const p of parts) {
      if (Array.isArray(p)) { container.appendChild(partRow({ secs: p[0], effort: p[1] })); continue; }
      if (p.m !== undefined) { container.appendChild(partRow({ meters: p.m, effort: p.effort })); continue; }
      const inner = el('div', 'inner');
      inner.appendChild(el('div', 'ireps', p.reps + ' ×'));
      const list = el('div', 'parts');
      addParts(list, p.parts);
      inner.appendChild(list); container.appendChild(inner);
    }
  };
  for (const b of w.levels[LEVEL]) {
    const card = el('div', 'block');
    card.appendChild(el('div', 'reps', b.reps + ' ×'));
    const list = el('div', 'parts');
    addParts(list, b.parts);
    if (b.rec) list.appendChild(partRow({ secs: b.rec[0], effort: b.rec[1], suffix: ' ' + (b.rec[2] || 'entre bloques') }));
    card.appendChild(list); blocks.appendChild(card);
  }
  const tip = $('wo-tip');
  tip.hidden = false;
  tip.textContent = (w.note ? w.note + ' ' : '') + 'Los esfuerzos del entrenador (muy fuerte, fuerte, controlado, suave) se traducen a % de tu test. Esa equivalencia es provisional hasta que la confirme él.';

  if (ws.length > 1) {
    const t0 = todayLocal();
    const groups = [['Próximos', (x) => x.date >= t0], ['Anteriores', (x) => x.date < t0]];
    for (const [title, test] of groups) {
      const items = ws.map((x, i) => [x, i]).filter(([x]) => test(x));
      if (title === 'Anteriores') items.reverse();
      if (!items.length) continue;
      others.appendChild(el('h3', null, title));
      for (const [x, i] of items) {
        const b = el('button', 'pick'); b.type = 'button';
        b.setAttribute('aria-pressed', String(i === SEL));
        b.appendChild(el('span', null, x.title));
        b.appendChild(el('span', 'muted', fmtDate(x.date)));
        b.addEventListener('click', () => { SEL = i; render(); });
        others.appendChild(b);
      }
    }
  }
  return used;
}

function renderZones(t, used) {
  const box = $('zones'); box.textContent = '';
  for (const z of ZONES) {
    const row = el('div', 'zrow' + (used[z.id] ? ' on' : ''));
    row.appendChild(el('div', null, z.id + ' · ' + z.name));
    row.appendChild(el('div', null, z.hi ? z.lo + '–' + z.hi + ' %' : 'más de ' + z.lo + ' %'));
    const p = !t ? '–' : z.hi ? fmt(paceAt(t, z.hi)) + ' – ' + fmt(paceAt(t, z.lo)) : '< ' + fmt(paceAt(t, z.lo));
    row.appendChild(el('div', 'r', p));
    box.appendChild(row);
  }
}

function renderChart() {
  const tests = DATA.tests;
  const box = $('chart'); box.textContent = '';
  const prog = $('prog');
  if (tests.length < 2) {
    prog.textContent = tests.length ? 'Con tu próximo test verás aquí tu evolución.' : '';
    return;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const W = 358, H = 170, L = 46, R = 46, T = 26, B = 30;
  const paces = tests.map((x) => paceAt(x.sec, 100));
  const mn = Math.min(...paces) - 6, mx = Math.max(...paces) + 6;
  const X = (i) => L + i * (W - L - R) / (paces.length - 1);
  const Y = (v) => T + (v - mn) / (mx - mn) * (H - T - B); // más rápido = más arriba
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const add = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    svg.appendChild(e); return e;
  };
  for (const f of [0, 0.5, 1]) {
    const v = mn + f * (mx - mn), y = Y(v);
    add('line', { class: 'grid', x1: L, x2: W - R, y1: y, y2: y });
    add('text', { x: L - 6, y: y + 4, 'text-anchor': 'end' }, fmt(v));
  }
  add('polyline', { class: 'line', points: paces.map((p, i) => X(i) + ',' + Y(p)).join(' ') });
  paces.forEach((p, i) => {
    const lastPt = i === paces.length - 1;
    add('circle', { class: 'dot' + (lastPt ? ' last' : ''), cx: X(i), cy: Y(p), r: lastPt ? 6 : 4 });
    add('text', { class: 'lab', x: X(i), y: Y(p) - 11, 'text-anchor': 'middle' }, fmt(p));
    add('text', { x: X(i), y: H - 8, 'text-anchor': 'middle' }, fmtDate(tests[i].date, { day: 'numeric', month: 'short' }));
  });
  box.appendChild(svg);
  const gain = Math.round(paces[0] - paces[paces.length - 1]);
  prog.textContent = gain > 0
    ? 'Desde tu primer test has bajado ' + gain + ' segundos por km en el ritmo medio del test. Más arriba es más rápido.'
    : 'Más arriba en la gráfica es más rápido.';
}

$('lv-normal').addEventListener('click', () => { LEVEL = 'normal'; render(); });
$('lv-sencillo').addEventListener('click', () => { LEVEL = 'sencillo'; render(); });
$('forget').addEventListener('click', () => { store.del(); history.replaceState(null, '', location.pathname); DATA = null; showLogin(); });
$('login-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const code = normalizeCode($('code').value);
  if (code.length < 8) return showLogin('El código es más largo. Cópialo tal como te lo mandaron.');
  const ok = await enter(code, true);
  if (!ok) showLogin('No encuentro ese código. Revísalo o pídele uno nuevo al entrenador.');
});
window.addEventListener('hashchange', () => { const c = codeFromUrl(); if (c) enter(c, true); });

(async () => {
  const code = codeFromUrl() || store.get();
  if (code && await enter(code, true)) return;
  showLogin(code ? 'No encuentro ese código. Revísalo o pídele uno nuevo al entrenador.' : '');
})();
