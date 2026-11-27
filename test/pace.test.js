import test from 'node:test';
import assert from 'node:assert/strict';
import { paceAt, fmt, parseTime, dist, dur, ZONES } from '../assets/pace.js';

test('test de 524 s da 4:22/km y las mismas zonas que el Excel', () => {
  assert.equal(fmt(paceAt(524, 100)), '4:22');
  assert.equal(fmt(paceAt(524, 105)), '4:10');
  assert.equal(fmt(paceAt(524, 60)), '7:17');
  assert.equal(ZONES.length, 6);
  assert.equal(ZONES[5].hi, null);
});

test('parseTime acepta mm:ss y segundos', () => {
  assert.equal(parseTime('8:44'), 524);
  assert.equal(parseTime('524'), 524);
  assert.equal(parseTime('09:05'), 545);
  assert.throws(() => parseTime('8:75'));
  assert.throws(() => parseTime('abc'));
});

test('distancia aproximada y formato de duraciones', () => {
  assert.equal(dist(521, 100, 180), 690);
  assert.equal(dist(521, 105, 180), 730);
  assert.equal(dur(180), "3'");
  assert.equal(dur(90), "1'30''");
  assert.equal(dur(45), "45''");
});
