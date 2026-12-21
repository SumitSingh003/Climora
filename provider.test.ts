import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { publicGet } from './provider';

test('coalesces requests and spaces search and reverse calls', async t => {
  const starts: number[] = [];
  t.mock.method(axios, 'get', async () => {
    starts.push(Date.now());
    return { data: [] };
  });
  const host = 'https://nominatim.openstreetmap.org/';
  await Promise.all(['search', 'search', 'reverse'].map(path => publicGet(host + path)));
  await publicGet(host + 'search');
  assert.equal(starts.length, 2);
  assert.ok(starts[1] - starts[0] >= 1000);
});

test('a 429 pauses other URLs on the same host only', async t => {
  const get = t.mock.method(axios, 'get', async (url: string) => {
    if (url.includes('air-quality')) return { data: {} };
    throw { response: { status: 429, headers: { 'retry-after': '30' } } };
  });
  for (const query of ['a', 'b']) {
    await assert.rejects(publicGet('https://api.open-meteo.com/?' + query),
      (err: any) => err.seconds > 0 && err.seconds <= 30);
  }
  await publicGet('https://air-quality-api.open-meteo.com/');
  assert.equal(get.mock.callCount(), 2);
});
