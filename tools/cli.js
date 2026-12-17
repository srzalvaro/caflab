#!/usr/bin/env node
// Herramienta del administrador. Guarda los datos reales (corredores, códigos, tests y entrenos)
// cifrados con la clave ADMIN_PASS en private/source.enc.json, y genera un archivo cifrado por corredor en data/.
// Uso: ADMIN_PASS=... node tools/cli.js <comando>   (ver README.md)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { seal, open, fileId, normalizeCode } from '../assets/seal.js';
import { parseTime, EFFORT } from '../assets/pace.js';

const ROOT = process.env.CAFLAB_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'private', 'source.enc.json');
const DATA = path.join(ROOT, 'data');
const WORK = path.join(ROOT, '.work');
const FAST = Number(process.env.CAFLAB_ITER) || 0;
const RUNNER_ITER = FAST || 250000;
const ADMIN_ITER = FAST || 600000;

const die = (m) => { console.error('Error: ' + m); process.exit(1); };
const pass = () => process.env.ADMIN_PASS || die('Falta la variable ADMIN_PASS.');
const norm = (s) => String(s).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

async function loadSource() {
  if (!fs.existsSync(SRC)) die('No existe private/source.enc.json. Ejecuta primero: init');
  try { return JSON.parse(await open(JSON.parse(fs.readFileSync(SRC, 'utf8')), pass())); }
  catch { die('La clave ADMIN_PASS no es correcta.'); }
}

async function saveSource(src) {
  fs.mkdirSync(path.dirname(SRC), { recursive: true });
  fs.writeFileSync(SRC, JSON.stringify(await seal(JSON.stringify(src), pass(), ADMIN_ITER)) + '\n');
}

const ALPHA = '23456789abcdefghjkmnpqrstuvwxyz'; // 31 caracteres sin ambiguos
function newCode() {
  let s = '';
  while (s.length < 12) { const b = crypto.randomBytes(1)[0]; if (b < 248) s += ALPHA[b % 31]; }
  return s.match(/.{4}/g).join('-');
}

function findRunner(src, who) {
  const w = norm(who);
  const r = src.runners.find((x) => x.id === who || norm(x.name) === w || normalizeCode(x.code) === normalizeCode(who));
  if (!r) die('No encuentro al corredor "' + who + '".');
  return r;
}

function upsertTest(src, runner, date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) die('Fecha no válida (usa AAAA-MM-DD): ' + date);
  const sec = parseTime(time);
  const t = src.tests.find((x) => x.runner === runner.id && x.date === date);
  if (t) t.sec = sec; else src.tests.push({ runner: runner.id, date, sec });
}

function validateWorkout(w) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(w.date || '')) die('Entreno sin fecha válida: ' + JSON.stringify(w).slice(0, 80));
  if (!w.title || !w.levels || !Object.keys(w.levels).length) die('Entreno incompleto: ' + w.date);
  for (const lv of Object.keys(w.levels)) {
    if (!['normal', 'sencillo'].includes(lv)) die('Nivel desconocido: ' + lv);
    const check = (secs, effort) => {
      if (!(secs > 0)) die('Duración no válida en ' + w.title);
      if (!Object.keys(EFFORT).includes(effort)) die('Esfuerzo desconocido: ' + effort);
    };
    const walk = (parts) => {
      for (const p of parts) {
        if (Array.isArray(p)) check(p[0], p[1]);                 // [segundos, esfuerzo]
        else if (p.m !== undefined) check(p.m, p.effort);          // { m: metros, effort }
        else { if (!(p.reps > 0)) die('Repeticiones no válidas en ' + w.title); walk(p.parts); }
      }
    };
    for (const b of w.levels[lv]) { walk(b.parts); if (b.rec) check(b.rec[0], b.rec[1]); }
  }
}

async function build(src) {
  fs.mkdirSync(DATA, { recursive: true });
  const keep = new Set();
  const workouts = [...src.workouts].sort((a, b) => a.date.localeCompare(b.date));
  const updated = new Date().toISOString().slice(0, 10);
  let written = 0;
  for (const r of src.runners) {
    const tests = src.tests.filter((t) => t.runner === r.id).sort((a, b) => a.date.localeCompare(b.date))
      .map(({ date, sec }) => ({ date, sec }));
    const payload = JSON.stringify({ v: 1, name: r.display || r.name.split(/\s+/)[0], tests, workouts });
    const code = normalizeCode(r.code);
    const file = path.join(DATA, (await fileId(code)) + '.json');
    keep.add(file);
    if (fs.existsSync(file)) { // no reescribir si no cambió nada
      try {
        const current = await open(JSON.parse(fs.readFileSync(file, 'utf8')), code);
        if (current === payload) continue;
      } catch { /* se reescribe */ }
    }
    fs.writeFileSync(file, JSON.stringify(await seal(payload, code, RUNNER_ITER)) + '\n');
    written++;
  }
  for (const f of fs.readdirSync(DATA)) {
    const p = path.join(DATA, f);
    if (f.endsWith('.json') && !keep.has(p)) fs.rmSync(p);
  }
  console.log(`Datos generados: ${src.runners.length} corredores (${written} archivos actualizados), ${workouts.length} entrenos. (${updated})`);
}

const [cmd, ...args] = process.argv.slice(2);
const commands = {
  async init() {
    if (fs.existsSync(SRC)) die('Ya existe private/source.enc.json.');
    await saveSource({ version: 1, base: '', runners: [], tests: [], workouts: [] });
    console.log('Creado private/source.enc.json (vacío y cifrado).');
  },
  async 'set-base'() {
    const src = await loadSource(); src.base = args[0].replace(/\/?$/, '/'); await saveSource(src); console.log('Base: ' + src.base);
  },
  async 'add-runner'() {
    const src = await loadSource();
    const name = args[0] || die('Uso: add-runner "Nombre Apellido"');
    if (src.runners.some((r) => norm(r.name) === norm(name))) die('Ya existe ese nombre.');
    const r = { id: 'r' + (Math.max(0, ...src.runners.map((x) => Number(x.id.slice(1)))) + 1), name, code: newCode() };
    src.runners.push(r); await saveSource(src); await build(src);
    console.log(`${r.name}\t${r.code}\t${src.base}#c=${r.code}`);
  },
  async 'new-code'() {
    const src = await loadSource(); const r = findRunner(src, args[0]);
    r.code = newCode(); await saveSource(src); await build(src);
    console.log(`${r.name}\t${r.code}\t${src.base}#c=${r.code}`);
  },
  async 'remove-runner'() {
    const src = await loadSource(); const r = findRunner(src, args[0]);
    src.runners = src.runners.filter((x) => x.id !== r.id); src.tests = src.tests.filter((t) => t.runner !== r.id);
    await saveSource(src); await build(src); console.log('Eliminado: ' + r.name);
  },
  async 'add-test'() {
    const [who, date, time] = args;
    if (!time) die('Uso: add-test <nombre|código> AAAA-MM-DD mm:ss');
    const src = await loadSource(); upsertTest(src, findRunner(src, who), date, time);
    await saveSource(src); await build(src);
  },
  async 'import-tests'() { // CSV con: nombre;fecha;tiempo
    const src = await loadSource(); let n = 0;
    for (const line of fs.readFileSync(args[0], 'utf8').split(/\r?\n/)) {
      const c = line.split(/[;,\t]/).map((s) => s.trim());
      if (c.length < 3 || /^nombre$/i.test(c[0])) continue;
      upsertTest(src, findRunner(src, c[0]), c[1], c[2]); n++;
    }
    await saveSource(src); await build(src); console.log(n + ' tests importados.');
  },
  async 'add-workouts'() { // JSON: un entreno o una lista
    const src = await loadSource();
    const j = JSON.parse(fs.readFileSync(args[0], 'utf8'));
    for (const w of Array.isArray(j) ? j : [j]) {
      validateWorkout(w);
      const i = src.workouts.findIndex((x) => x.date === w.date && x.title === w.title);
      if (i >= 0) src.workouts[i] = w; else src.workouts.push(w);
    }
    await saveSource(src); await build(src);
  },
  async 'remove-workout'() {
    const [date, title] = args;
    if (!date) die('Uso: remove-workout AAAA-MM-DD ["título"]');
    const src = await loadSource(); const n0 = src.workouts.length;
    src.workouts = src.workouts.filter((w) => !(w.date === date && (!title || w.title === title)));
    if (src.workouts.length === n0) die('No hay ningún entreno con esa fecha.');
    await saveSource(src); await build(src); console.log('Eliminados: ' + (n0 - src.workouts.length));
  },
  async links() {
    const src = await loadSource(); fs.mkdirSync(WORK, { recursive: true });
    const out = ['nombre;código;enlace', ...src.runners.map((r) => `${r.name};${r.code};${src.base}#c=${r.code}`)].join('\n') + '\n';
    fs.writeFileSync(path.join(WORK, 'enlaces.csv'), out); console.log('Escrito .work/enlaces.csv (no se sube a GitHub).');
  },
  async demo() { // Copia de la web con el código de UN corredor ya puesto, para enseñarla sin enlace (p. ej. como artefacto privado)
    const [who, out] = args;
    if (!out) die('Uso: demo <nombre|código> <carpeta de salida>');
    const src = await loadSource(); const r = findRunner(src, who);
    await build(src);
    const code = normalizeCode(r.code);
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(path.join(out, 'assets'), { recursive: true }); fs.mkdirSync(path.join(out, 'data'));
    fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(out, 'index.html'));
    for (const f of ['app.js', 'pace.js', 'seal.js', 'style.css']) fs.copyFileSync(path.join(ROOT, 'assets', f), path.join(out, 'assets', f));
    const id = await fileId(code);
    fs.copyFileSync(path.join(DATA, id + '.json'), path.join(out, 'data', id + '.json'));
    const p = path.join(out, 'assets', 'app.js');
    let js = fs.readFileSync(p, 'utf8');
    const a = 'const code = codeFromUrl() || store.get();';
    const b = "if (!codeFromUrl()) history.replaceState(null, '', '#c=' + encodeURIComponent(code));";
    if (!js.includes(a) || !js.includes(b)) die('app.js ha cambiado: actualiza el comando demo.');
    js = js.replace(a, `const code = codeFromUrl() || store.get() || '${code}';`).replace(b, '');
    fs.writeFileSync(p, js);
    console.log(`Demo de ${r.name} en ${out} (contiene su código: no la publiques en abierto).`);
  },
  async export() { console.log(JSON.stringify(await loadSource(), null, 1)); },
  async build() { await build(await loadSource()); },
};

if (!commands[cmd]) die('Comandos: ' + Object.keys(commands).join(', '));
await commands[cmd]();
