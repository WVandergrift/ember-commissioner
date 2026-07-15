import assert from 'node:assert/strict';
import { generateHomeKey, parseHomeKey } from '../src/homeKey.ts';

let seed = 0;
const key = generateHomeKey(value => {
  value.fill(seed++);
  return value;
});

assert.equal(key.tagId, '00000000000000000000000000000000');
assert.equal(key.tagKey, 'AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE');
assert.equal(new URL(key.url).origin, 'https://emberhome.lighting');
assert.equal(parseHomeKey(key.url).url, key.url);
assert.equal(parseHomeKey(key.url.replace('emberhome.lighting', 'courier.systems')).tagId, key.tagId);
assert.throws(() => parseHomeKey(key.url.replace('emberhome.lighting', 'example.com')));
assert.throws(() => parseHomeKey(key.url.replace('&v=1', '&v=2')));
assert.throws(() => parseHomeKey(`${key.url}&k=${key.tagKey}`));

console.log('Home Key commissioner fixtures passed');
