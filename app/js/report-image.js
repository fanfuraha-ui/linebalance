// Draws the day report as a 1080 x 1350 PNG: the size WhatsApp shows full
// width on a phone without cropping. Plain canvas, no libraries.

const INK = '#1b1d1f';
const MUTED = '#5d6166';
const LINE = '#d9d6cc';
const PAPER = '#fbfaf6';
const SLOW = '#2a6fdb';
const IDLE = '#e8853a';
const CRIT = '#dc3c3d';

export function drawReportImage(r, { line, factory, style, t, L }) {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const font = (w, s) => `${w} ${s}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const text = (s, x, y, f, col = INK, align = 'left') => { g.font = f; g.fillStyle = col; g.textAlign = align; g.fillText(s, x, y); };
  const hm = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  // Header band with a stitched seam
  g.fillStyle = INK;
  g.fillRect(0, 0, W, 150);
  g.strokeStyle = '#f2b705';
  g.setLineDash([16, 10]);
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, 136); g.lineTo(W, 136); g.stroke();
  g.setLineDash([]);
  text(t('rep_title'), 56, 70, font(800, 46), '#fff');
  text(`${factory.name} · ${line.name} · ${style.code} · ${r.day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · ${hm(r.from)}–${hm(r.to)}`, 56, 112, font(500, 26), '#e9e6dc');

  // KPIs
  const k = [
    [t('rep_output'), String(r.output), `${t('rep_target')} ${r.target}`],
    [t('rep_eff'), `${Math.round(r.lineEff)}%`, `${r.operatorsPresent} ${t('rep_ops_people')}`],
    [t('rep_lost'), `${(r.lostTotal / 60).toFixed(1)} ${t('rep_hrs')}`, `${(r.idleTotal / 60).toFixed(1)} ${t('rep_hrs')} ${t('rep_idle')}`],
  ];
  k.forEach(([lab, val, sub], i) => {
    const x = 56 + i * 330;
    text(lab, x, 215, font(600, 24), MUTED);
    text(val, x, 285, font(800, 64), i === 2 ? CRIT : INK);
    text(sub, x, 322, font(500, 24), MUTED);
  });

  // Top 3 bottlenecks
  let y = 395;
  text(t('rep_top'), 56, y, font(800, 32));
  y += 18;
  r.topBottlenecks.forEach((b, i) => {
    y += 50;
    g.fillStyle = CRIT;
    g.beginPath(); g.arc(80, y - 12, 22, 0, Math.PI * 2); g.fill();
    text(String(i + 1), 80, y - 2, font(800, 26), '#fff', 'center');
    text(`${b.op.code} ${L(b.op.name)}`, 118, y - 4, font(700, 30));
    text(t('rep_was_limit', { h: b.hours, p: Math.round(b.piecesLost) }), 118, y + 28, font(500, 24), MUTED);
    y += 22;
  });

  // Where time was lost: top 6 operations, stacked slow + idle
  y += 64;
  text(t('rep_ops'), 56, y, font(800, 32));
  g.fillStyle = SLOW; g.fillRect(620, y - 22, 22, 22);
  text(t('rep_slow'), 650, y - 3, font(500, 22), MUTED);
  g.fillStyle = IDLE; g.fillRect(620, y + 8, 22, 22);
  text(t('rep_idle'), 650, y + 27, font(500, 22), MUTED);
  const ops = r.perOp.slice().sort((a, b) => b.lost - a.lost).slice(0, 6);
  const max = Math.max(1, ...ops.map((o) => o.lost));
  y += 22;
  const bx = 330;
  const bw = 560;
  ops.forEach((o) => {
    y += 46;
    text(`${o.op.code}`, 56, y, font(700, 24));
    g.font = font(500, 24);
    let name = L(o.op.name);
    while (g.measureText(name).width > 196 && name.length > 4) name = name.slice(0, -2);
    if (name !== L(o.op.name)) name = name.trimEnd() + '…';
    text(name, 120, y, font(500, 24), MUTED);
    const ws = (o.slow / max) * bw;
    const wi = (o.idle / max) * bw;
    g.fillStyle = SLOW; roundBar(g, bx, y - 24, Math.max(0, ws - 2), 28);
    g.fillStyle = IDLE; roundBar(g, bx + ws, y - 24, wi, 28);
    text(`${Math.round(o.lost)} min`, bx + ws + wi + 12, y, font(700, 24));
  });

  // Hourly output vs target
  y += 70;
  text(t('rep_hours'), 56, y, font(800, 32));
  const hy = y + 200;
  const hmax = Math.max(1, ...r.hours.map((h) => Math.max(h.output, h.target)));
  const colW = Math.min(90, (W - 112) / Math.max(1, r.hours.length));
  r.hours.forEach((h, i) => {
    const x = 56 + i * colW;
    const hh = (h.output / hmax) * 150;
    g.fillStyle = INK; roundBar(g, x + 8, hy - hh, colW - 16, hh, true);
    g.strokeStyle = CRIT; g.lineWidth = 3; g.setLineDash([8, 6]);
    const ty = hy - (h.target / hmax) * 150;
    g.beginPath(); g.moveTo(x + 2, ty); g.lineTo(x + colW - 2, ty); g.stroke(); g.setLineDash([]);
    text(String(h.output), x + colW / 2, hy - hh - 8, font(700, 22), INK, 'center');
    text(hm(h.from), x + colW / 2, hy + 30, font(500, 20), MUTED, 'center');
  });
  g.strokeStyle = LINE; g.lineWidth = 2;
  g.beginPath(); g.moveTo(56, hy); g.lineTo(W - 56, hy); g.stroke();

  text('LineBalance Lite · dashed red line = hourly target', 56, H - 22, font(500, 20), MUTED);
  return c;
}

function roundBar(g, x, y, w, h, topOnly = false) {
  if (w <= 0 || h <= 0) return;
  const r = Math.min(4, w / 2, h / 2);
  g.beginPath();
  if (topOnly) {
    g.moveTo(x, y + h); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h);
  } else {
    g.moveTo(x, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x, y + h);
  }
  g.closePath();
  g.fill();
}
