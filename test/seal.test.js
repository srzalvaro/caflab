import test from 'node:test';
import assert from 'node:assert/strict';
import { seal, open, fileId, normalizeCode } from '../assets/seal.js';

test('seal/open recupera el texto con la clave correcta', async () => {
  const box = await seal('hola ñandú', 'k7x2m9', 1000);
  assert.equal(await open(box, 'k7x2m9'), 'hola ñandú');
});

test('una clave incorrecta no abre el archivo', async () => {
  const box = await seal('secreto', 'correcta', 1000);
  await assert.rejects(open(box, 'incorrecta'));
});

test('cada cifrado usa sal y vector distintos', async () => {
  const a = await seal('x', 'k', 1000), b = await seal('x', 'k', 1000);
  assert.notEqual(a.s, b.s); assert.notEqual(a.n, b.n); assert.notEqual(a.c, b.c);
});

test('un archivo manipulado no se abre', async () => {
  const box = await seal('secreto', 'k', 1000);
  const bytes = Buffer.from(box.c, 'base64'); bytes[0] ^= 1;
  await assert.rejects(open({ ...box, c: bytes.toString('base64') }, 'k'));
});

test('el código se normaliza y el id de archivo es estable', async () => {
  assert.equal(normalizeCode(' K7X2-m9ab-CDEF '), 'k7x2m9abcdef');
  assert.equal(await fileId('K7X2-M9AB-CDEF'), await fileId('k7x2m9abcdef'));
  assert.match(await fileId('abc'), /^[0-9a-f]{24}$/);
  assert.notEqual(await fileId('abc'), await fileId('abd'));
});
