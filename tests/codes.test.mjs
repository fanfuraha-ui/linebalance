import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parseCode, couponCode, badgeCode } from '../app/js/codes.js';

// The vendored files are browser UMD scripts; load them as CommonJS in a sandbox.
const load = (rel) => {
  const module = { exports: {} };
  vm.runInNewContext(readFileSync(new URL(rel, import.meta.url), 'utf8'), { module, exports: module.exports, Uint8ClampedArray, Math, Array, Object, Number, String, Error, Infinity, NaN, Symbol, Map });
  return module.exports;
};

test('coupon and badge codes round-trip', () => {
  const c = parseCode(couponCode('PL-100', 'C12', 7, 'P05', 10));
  assert.deepEqual([c.type, c.styleCode, c.cut, c.bundleNo, c.opCode, c.qty], ['coupon', 'PL-100', 'C12', 7, 'P05', 10]);
  assert.equal(c.couponId, 'PL-100:C12-007:P05');
  assert.deepEqual(parseCode(badgeCode('OP07')), { type: 'badge', operatorCode: 'OP07' });
  assert.equal(parseCode(' lb1|o|op07 ').operatorCode, 'OP07'); // hand scanners may send lower case
});

test('rejects junk, wrong prefixes and absurd quantities', () => {
  for (const bad of ['', 'hello', 'LB2|O|OP1', 'LB1|C|PL-100|C12-007|P05|0', 'LB1|C|PL-100|C12-007|P05|9999', 'LB1|C|PL 100|C12-1|P05|10', 'LB1|C|PL-100|C12|P05|10']) {
    assert.equal(parseCode(bad), null, bad);
  }
});

test('printed QR decodes back to the same coupon (qrcode-generator -> jsQR)', () => {
  const qrcode = load('../app/vendor/qrcode.js');
  const jsQR = load('../app/vendor/jsQR.js');
  const text = couponCode('PL-100', 'C12', 42, 'P10', 20);
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const cell = 6;
  const margin = 4;
  const n = q.getModuleCount();
  const size = (n + margin * 2) * cell;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (!q.isDark(r, c)) continue;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const i = (((r + margin) * cell + y) * size + (c + margin) * cell + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 0;
    }
  }
  const out = jsQR(data, size, size);
  assert.ok(out, 'decoded');
  assert.equal(out.data, text);
  assert.equal(parseCode(out.data).couponId, 'PL-100:C12-042:P10');
});
