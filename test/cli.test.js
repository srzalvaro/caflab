import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { open, fileId } from '../assets/seal.js';

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../tools/cli.js');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'caflab-'));
const env = { ...process.env, CAFLAB_ROOT: root, ADMIN_PASS: 'clave-admin', CAFLAB_ITER: '1000' };
const run = (...a) => execFileSync('node', [CLI, ...a], { env, encoding: 'utf8' });

const workout = {
  date: '2026-12-01', title: 'Martes 1 · Activación',
  levels: {
    normal: [{ reps: 3, parts: [[240, 'Fuerte'], [90, 'Suave trote']] }],
    sencillo: [{ reps: 3, parts: [[180, 'Fuerte'], [90, 'Suave trote']] }],
  },
};

test('flujo completo: corredores, tests, entrenos y archivos cifrados', async () => {
  run('init');
  run('set-base', 'https://ejemplo.github.io/caflab');
  const a = run('add-runner', 'Ana Pérez').trim().split('\t');
  const b = run('add-runner', 'Luis Gómez').trim().split('\t');
  assert.match(a[1], /^[2-9a-hj-km-np-z]{4}(-[2-9a-hj-km-np-z]{4}){2}$/);
  assert.equal(a[2], `https://ejemplo.github.io/caflab/#c=${a[1]}`);
  assert.notEqual(a[1], b[1]);

  const csv = path.join(root, 'tests.csv');
  fs.writeFileSync(csv, 'nombre;fecha;tiempo\nAna Pérez;2026-02-14;9:10\nana perez;2026-10-17;8:41\nLuis Gómez;2026-10-17;8:05\n');
  run('import-tests', csv);
  const wf = path.join(root, 'w.json');
  fs.writeFileSync(wf, JSON.stringify(workout));
  run('add-workouts', wf);

  const files = fs.readdirSync(path.join(root, 'data'));
  assert.equal(files.length, 2);

  const boxA = JSON.parse(fs.readFileSync(path.join(root, 'data', (await fileId(a[1])) + '.json'), 'utf8'));
  const dataA = JSON.parse(await open(boxA, a[1].replace(/-/g, '')));
  assert.equal(dataA.name, 'Ana');
  assert.deepEqual(dataA.tests.map((t) => t.sec), [550, 521]);
  assert.equal(dataA.workouts.length, 1);
  // el archivo de Ana no se abre con el código de Luis
  await assert.rejects(open(boxA, b[1].replace(/-/g, '')));
  // y no hay nombres ni tiempos en claro en ningún archivo publicado
  for (const f of files) {
    const txt = fs.readFileSync(path.join(root, 'data', f), 'utf8');
    assert.ok(!/Ana|Luis|Fuerte|521/.test(txt));
  }
  const src = fs.readFileSync(path.join(root, 'private', 'source.enc.json'), 'utf8');
  assert.ok(!/Ana|Luis|Fuerte/.test(src));
});

test('un código nuevo invalida el anterior y no cambia archivos sin cambios', async () => {
  const before = fs.readdirSync(path.join(root, 'data')).sort();
  const sizeBefore = before.map((f) => fs.statSync(path.join(root, 'data', f)).mtimeMs);
  run('build');
  const sizeAfter = before.map((f) => fs.statSync(path.join(root, 'data', f)).mtimeMs);
  assert.deepEqual(sizeAfter, sizeBefore);
  const n = run('new-code', 'Luis Gómez').trim().split('\t');
  const after = fs.readdirSync(path.join(root, 'data')).sort();
  assert.equal(after.length, 2);
  assert.ok(after.includes((await fileId(n[1])) + '.json'));

  run('remove-workout', '2026-12-01');
  const boxL = JSON.parse(fs.readFileSync(path.join(root, 'data', (await fileId(n[1])) + '.json'), 'utf8'));
  assert.equal(JSON.parse(await open(boxL, n[1].replace(/-/g, ''))).workouts.length, 0);
  assert.throws(() => execFileSync('node', [CLI, 'remove-workout', '2026-12-01'], { env, stdio: 'pipe' }));
});

test('acepta tramos por distancia y rechaza uno sin esfuerzo válido', () => {
  const ok = path.join(root, 'dist.json');
  fs.writeFileSync(ok, JSON.stringify({
    date: '2026-12-15', title: 'Martes 15 · 4 × 1000',
    levels: { normal: [{ reps: 4, parts: [{ m: 1000, effort: 'Muy fuerte' }], rec: [90, 'Recuperación', 'entre repeticiones'] }] },
  }));
  run('add-workouts', ok);
  const bad = path.join(root, 'dist-bad.json');
  fs.writeFileSync(bad, JSON.stringify({
    date: '2026-12-15', title: 'x', levels: { normal: [{ reps: 1, parts: [{ m: 1000, effort: 'Rapidísimo' }] }] },
  }));
  assert.throws(() => execFileSync('node', [CLI, 'add-workouts', bad], { env, stdio: 'pipe' }));
});

test('rechaza una clave de administrador incorrecta y entrenos inválidos', () => {
  assert.throws(() => execFileSync('node', [CLI, 'build'], { env: { ...env, ADMIN_PASS: 'mala' }, stdio: 'pipe' }));
  const bad = path.join(root, 'bad.json');
  fs.writeFileSync(bad, JSON.stringify({ ...workout, levels: { normal: [{ reps: 1, parts: [[60, 'Volando']] }] } }));
  assert.throws(() => execFileSync('node', [CLI, 'add-workouts', bad], { env, stdio: 'pipe' }));
});
