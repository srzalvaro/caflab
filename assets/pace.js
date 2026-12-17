// Cálculo de ritmos a partir del test de 2 km (misma fórmula que el Excel del entrenador).

export const ZONES = [
  { id: 'Z1', lo: 60, hi: 70, name: 'Recuperación' },
  { id: 'Z2', lo: 70, hi: 80, name: 'Rodaje aeróbico suave' },
  { id: 'Z3', lo: 80, hi: 87, name: 'Rodaje aeróbico medio' },
  { id: 'Z4', lo: 87, hi: 95, name: 'Umbral / tempo' },
  { id: 'Z5', lo: 95, hi: 105, name: 'Intervalos / VO2max' },
  { id: 'Z6', lo: 105, hi: null, name: 'Series cortas' },
];

// Cada esfuerzo del entrenador se traduce a un tramo de % del test.
// Equivalencias propuestas: pendientes de confirmar con el entrenador.
export const EFFORT = {
  'Fuerte': { zone: 'Z5', lo: 100, hi: 105 },
  'Muy fuerte': { zone: 'Z5', lo: 100, hi: 105 },
  'Controlado': { zone: 'Z3', lo: 80, hi: 87 },
  'Suave trote': { zone: 'Z1', lo: 60, hi: 70 },
  'Recuperación': { zone: 'Z1', lo: 60, hi: 70 },
};

/** Ritmo en s/km al pct % de la velocidad del test (t = segundos de los 2 km). */
export const paceAt = (t, pct) => t / 2 / (pct / 100);

export function fmt(sec) {
  const r = Math.round(sec);
  return Math.floor(r / 60) + ':' + String(r % 60).padStart(2, '0');
}

/** Metros que se recorren en `secs` segundos al pct % del test, redondeado a 10 m. */
export const dist = (t, pct, secs) => Math.round(((2000 / t) * pct / 100 * secs) / 10) * 10;

/** "8:44" o "524" -> 524 */
export function parseTime(s) {
  const str = String(s).trim();
  const m = /^(\d{1,2}):([0-5]?\d)$/.exec(str);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  if (/^\d{3}$/.test(str)) return Number(str);
  throw new Error('Tiempo no válido: ' + s);
}

/** 90 -> 1'30'', 180 -> 3', 45 -> 45'' */
export const dur = (s) => s >= 60
  ? Math.floor(s / 60) + "'" + (s % 60 ? String(s % 60).padStart(2, '0') + "''" : '')
  : s + "''";

export function fmtDate(iso, opts = { weekday: 'short', day: 'numeric', month: 'short' }) {
  return new Date(iso + 'T12:00:00').toLocaleDateString('es-ES', opts);
}
