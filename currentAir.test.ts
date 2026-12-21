import test from 'node:test';
import assert from 'node:assert/strict';
import axios from 'axios';
import { currentAir, validAqi } from './src/utils/currentAir';

test('missing readings cannot be classified as good', () => {
  for (const value of [undefined, null, '-', '', -1, NaN, Infinity]) {
    assert.equal(validAqi(value), false);
  }
});

test('preserves measured zero without another lookup', async t => {
  const get = t.mock.method(axios, 'get', async () => ({ data: { status: 'ok', data: { aqi: 0 } } }));
  assert.equal((await currentAir(1, 2)).aqi, 0);
  assert.equal(get.mock.callCount(), 1);
});

test('station error uses an estimate for the selected coordinates', async t => {
  t.mock.method(axios, 'get', async (url: string, config: any) => {
    if (url.startsWith('/api')) return { data: { status: 'nope', data: 'can not connect' } };
    assert.equal(config.params.latitude, 29.58);
    assert.equal(config.params.longitude, 80.22);
    return { data: { current: { us_aqi: 112, pm10: 0 } } };
  });
  const reading = await currentAir(29.58, 80.22);
  assert.equal(reading.aqi, 112);
  assert.equal(reading.isLocalEstimate, true);
  assert.equal(reading.iaqi.pm10.v, 0);
});

test('no valid source leaves AQI unavailable', async t => {
  t.mock.method(axios, 'get', async () => ({ data: { current: { us_aqi: null } } }));
  await assert.rejects(currentAir(1, 2), /No current AQI/);
});
