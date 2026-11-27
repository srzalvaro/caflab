// Cifrado compartido entre el navegador y las herramientas de Node (Web Crypto).
// AES-GCM 256 con clave derivada del código mediante PBKDF2-SHA256.

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (u8) => { let s = ''; for (const b of u8) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const normalizeCode = (c) => String(c || '').toLowerCase().replace(/[^a-z0-9]/g, '');

async function deriveKey(pass, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function seal(text, pass, iter = 250000) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pass, salt, iter);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)));
  return { v: 1, i: iter, s: b64(salt), n: b64(iv), c: b64(ct) };
}

export async function open(box, pass) {
  if (!box || box.v !== 1) throw new Error('formato');
  const key = await deriveKey(pass, unb64(box.s), box.i);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.n) }, key, unb64(box.c));
  return dec.decode(pt);
}

// Nombre del archivo de datos: hash del código, para que no se pueda adivinar ni listar.
export async function fileId(code) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('caflab:' + normalizeCode(code))));
  return Array.from(d.slice(0, 12), (x) => x.toString(16).padStart(2, '0')).join('');
}
