// What is inside the QR codes. Plain text, so any phone camera app can read
// it too, and short, so the codes stay small and scan fast on a dusty floor.
//
//   Bundle coupon   LB1|C|<style>|<cut>-<bundle>|<operation>|<qty>
//                   LB1|C|PL-100|C12-007|P05|10
//   Operator badge  LB1|O|<operator code>          LB1|O|OP07
//
// A bundle ticket is a strip of coupons, one per operation. The operator tears
// off their coupon when they finish the bundle and the supervisor scans it, so
// one coupon = one operation done on one bundle. That makes duplicates easy to
// catch: the same coupon can only count once.

export function couponCode(styleCode, cut, bundleNo, opCode, qty) {
  return `LB1|C|${styleCode}|${cut}-${String(bundleNo).padStart(3, '0')}|${opCode}|${qty}`;
}

export function badgeCode(operatorCode) {
  return `LB1|O|${operatorCode}`;
}

export function bundleKey(styleCode, cut, bundleNo) {
  return `${styleCode}:${cut}-${String(bundleNo).padStart(3, '0')}`;
}

/** Parse a scanned string. Returns {type:'coupon'|'badge', ...} or null. */
export function parseCode(raw) {
  const s = String(raw || '').trim().toUpperCase();
  const p = s.split('|');
  if (p[0] !== 'LB1') return null;
  if (p[1] === 'O' && p.length === 3 && /^[A-Z0-9-]{1,12}$/.test(p[2])) return { type: 'badge', operatorCode: p[2] };
  if (p[1] === 'C' && p.length === 6) {
    const m = /^([A-Z0-9]{1,6})-(\d{1,4})$/.exec(p[3]);
    const qty = Number(p[5]);
    if (!m || !/^[A-Z0-9-]{1,12}$/.test(p[2]) || !/^[A-Z0-9]{1,6}$/.test(p[4]) || !Number.isInteger(qty) || qty < 1 || qty > 500) return null;
    const bundleNo = Number(m[2]);
    return {
      type: 'coupon', styleCode: p[2], cut: m[1], bundleNo, opCode: p[4], qty,
      bundleId: bundleKey(p[2], m[1], bundleNo),
      couponId: `${bundleKey(p[2], m[1], bundleNo)}:${p[4]}`,
    };
  }
  return null;
}
