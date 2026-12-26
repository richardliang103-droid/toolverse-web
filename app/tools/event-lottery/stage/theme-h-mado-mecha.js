const {
  sin,
  cos,
  PI,
  min,
  max,
  floor
} = Math;
const TAU = 2 * PI;
const clamp = v => max(0, min(1, v));
const mix = (a, b, p) => a + (b - a) * p;
const ramp = (x, a, b) => {
  const v = clamp((x - a) / (b - a));
  return v * v * (3 - 2 * v);
};
const PAL = {
  bg: '#121F2B',
  gold: '#FFD466',
  goldHi: '#FFF5C4',
  goldMid: '#E3A42E',
  goldDark: '#8F5A12',
  red: '#D9383A',
  redHi: '#FF7873',
  redDark: '#851923',
  cyan: '#5CEBFF',
  cyanHi: '#E2FDFF',
  cyanDark: '#168EB8',
  cobalt: '#2B4C8C',
  cobaltHi: '#5A84D6',
  cobaltDark: '#172A54',
  white: '#EDF4FB',
  whiteDark: '#9EB3C8',
  steel: '#44586E',
  steelDark: '#243446',
  ink: '#0B131F'
};
let rSeed = 1337;
const rnd = () => (rSeed = Math.imul(1664525, rSeed) + 1013904223 >>> 0, rSeed / 4294967296);
const embers = Array.from({
  length: 140
}, () => [rnd(), rnd(), rnd(), rnd()]);
function beam(c, x, y, r, col) {
  if (r <= 0.5) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function flare(c, x, y, w, h, col) {
  if (w <= 0.5 || h <= 0.5) return;
  c.save();
  c.translate(x, y);
  c.scale(1, h / w);
  beam(c, 0, 0, w, col);
  c.restore();
}
function glint(c, x, y, s, col) {
  c.save();
  c.translate(x, y);
  c.fillStyle = col;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * PI / 4,
      r = i % 2 ? s * .14 : s;
    if (i) {
      c.lineTo(cos(a) * r, sin(a) * r);
    } else {
      c.moveTo(cos(a) * r, sin(a) * r);
    }
  }
  c.closePath();
  c.fill();
  c.restore();
}
function poly(c, pts, fill, strokeCol = PAL.ink, lw = 2.6) {
  c.beginPath();
  for (let i = 0; i < pts.length; i += 2) {
    if (i) {
      c.lineTo(pts[i], pts[i + 1]);
    } else {
      c.moveTo(pts[i], pts[i + 1]);
    }
  }
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (strokeCol && lw > 0) {
    c.strokeStyle = strokeCol;
    c.lineWidth = lw;
    c.lineJoin = 'round';
    c.stroke();
  }
}
function symPoly(c, pts, fill, strokeCol = PAL.ink, lw = 2.6) {
  poly(c, pts, fill, strokeCol, lw);
  const mir = [];
  for (let i = 0; i < pts.length; i += 2) mir.push(-pts[i], pts[i + 1]);
  poly(c, mir, fill, strokeCol, lw);
}
function disc(c, x, y, r, fill, strokeCol = null, lw = 1.5) {
  if (r <= 0.2) return;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (strokeCol && lw > 0) {
    c.strokeStyle = strokeCol;
    c.lineWidth = lw;
    c.stroke();
  }
}
function drawMagicCircle(c, radius, t, alpha, opts = {}) {
  if (alpha <= 0.01 || radius <= 2) return;
  const {
    color = PAL.gold,
    accent = PAL.cyan,
    nodes = 6,
    spinDir = 1,
    showRunes = true,
    bright = 1
  } = opts;
  c.save();
  c.globalAlpha *= clamp(alpha);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.save();
  c.globalCompositeOperation = 'lighter';
  beam(c, 0, 0, radius * 1.16, color + (bright > 1.2 ? '48' : '2c'));
  c.restore();
  c.save();
  c.rotate(t * 0.28 * spinDir);
  disc(c, 0, 0, radius, null, color, 2.6);
  disc(c, 0, 0, radius * 0.92, null, color + 'bb', 1.4);
  disc(c, 0, 0, radius * 0.77, null, color + 'cc', 2);
  if (showRunes) {
    const segs = 24;
    c.strokeStyle = color + 'd0';
    c.lineWidth = 1.5;
    for (let i = 0; i < segs; i++) {
      const a = i / segs * TAU;
      c.save();
      c.rotate(a);
      const r0 = radius * 0.805,
        r1 = radius * 0.885;
      c.beginPath();
      if (i % 3 === 0) {
        c.moveTo(-3, -r0);
        c.lineTo(0, -r1);
        c.lineTo(3, -r0);
        c.moveTo(-2, -(r0 + r1) * 0.5);
        c.lineTo(2, -(r0 + r1) * 0.5);
      } else if (i % 3 === 1) {
        c.moveTo(0, -r0);
        c.lineTo(0, -r1);
        c.moveTo(-3, -r0 - 2);
        c.lineTo(3, -r1 + 2);
      } else {
        c.moveTo(-3, -r1);
        c.lineTo(3, -r1);
        c.lineTo(0, -r0);
        c.closePath();
      }
      c.stroke();
      c.restore();
    }
  }
  for (let i = 0; i < nodes; i++) {
    const a = i / nodes * TAU;
    const nx = cos(a) * radius * 0.845,
      ny = sin(a) * radius * 0.845;
    disc(c, nx, ny, radius * 0.088, '#121F2Bdd', color, 1.8);
    disc(c, nx, ny, radius * 0.042, i % 2 ? accent + 'aa' : color + 'bb');
  }
  c.restore();
  c.save();
  c.rotate(-t * 0.42 * spinDir);
  const sr = radius * 0.75;
  for (let tri = 0; tri < 2; tri++) {
    c.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3 + tri * PI;
      const px = cos(a) * sr,
        py = sin(a) * sr;
      if (i) {
        c.lineTo(px, py);
      } else {
        c.moveTo(px, py);
      }
    }
    c.closePath();
    c.strokeStyle = tri === 0 ? color : '#fff1b8cc';
    c.lineWidth = tri === 0 ? 2.4 : 1.7;
    c.stroke();
  }
  disc(c, 0, 0, radius * 0.44, null, color + 'dd', 1.6);
  disc(c, 0, 0, radius * 0.36, null, accent + '99', 1.2);
  c.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * TAU;
    const rr = i % 2 ? radius * 0.2 : radius * 0.44;
    if (i) {
      c.lineTo(cos(a) * rr, sin(a) * rr);
    } else {
      c.moveTo(cos(a) * rr, sin(a) * rr);
    }
  }
  c.closePath();
  c.strokeStyle = color + 'aa';
  c.lineWidth = 1.2;
  c.stroke();
  c.restore();
  c.restore();
}
function drawFaceMode(c, t, assemble, eyePower, alpha) {
  if (alpha <= 0.01) return;
  const wingSlide = (1 - ramp(assemble, 0.05, 0.62)) * 92;
  const crownDrop = (1 - ramp(assemble, 0.15, 0.72)) * 58;
  const jawLift = (1 - ramp(assemble, 0.2, 0.78)) * 46;
  const spark = ramp(assemble, 0.58, 0.72) * (1 - ramp(assemble, 0.72, 0.95));
  c.save();
  c.globalAlpha *= clamp(alpha);
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * wingSlide, 0);
    poly(c, [s * 54, -44, s * 116, -86, s * 124, -40, s * 102, 8, s * 60, 14], PAL.red, PAL.ink, 3.2);
    poly(c, [s * 62, -40, s * 110, -76, s * 114, -52, s * 66, -24], PAL.redHi, null, 0);
    poly(c, [s * 64, -14, s * 116, -34, s * 102, 8, s * 60, 14], PAL.cobalt, PAL.ink, 2.4);
    poly(c, [s * 56, -46, s * 118, -90, s * 122, -78, s * 60, -36], PAL.gold, PAL.ink, 2.2);
    disc(c, s * 84, -22, 13, PAL.gold, PAL.ink, 2.4);
    disc(c, s * 84, -22, 8.5, PAL.cyan, PAL.ink, 1.5);
    disc(c, s * 82, -24, 3, PAL.cyanHi);
    poly(c, [s * 76, 12, s * 104, 14, s * 116, 66, s * 88, 74], PAL.cobalt, PAL.ink, 3);
    poly(c, [s * 82, 26, s * 106, 26, s * 112, 54, s * 90, 58], PAL.red, PAL.ink, 2.4);
    poly(c, [s * 86, 56, s * 114, 52, s * 116, 66, s * 88, 74], PAL.gold, PAL.ink, 2.2);
    c.restore();
  }
  poly(c, [-58, -54, -44, -84, 44, -84, 58, -54, 62, 18, 42, 64, 0, 82, -42, 64, -62, 18], PAL.red, PAL.ink, 3.4);
  poly(c, [22, -82, 44, -84, 58, -54, 62, 18, 42, 64, 0, 82, 18, 56, 38, 12], PAL.redDark, null, 0);
  symPoly(c, [46, -24, 64, -18, 60, 26, 42, 44, 34, 14], PAL.cobalt, PAL.ink, 2.6);
  symPoly(c, [48, -14, 58, -10, 55, 18, 44, 28], PAL.gold, PAL.ink, 1.8);
  poly(c, [-38, -28, 38, -28, 42, 18, 28, 52, 0, 68, -28, 52, -42, 18], PAL.white, PAL.ink, 3);
  poly(c, [0, -28, 38, -28, 42, 18, 28, 52, 0, 68, 8, 44, 14, 8], PAL.whiteDark, null, 0);
  poly(c, [-5, -10, 5, -10, 4, 26, 0, 32, -4, 26], PAL.white, PAL.ink, 2);
  c.strokeStyle = PAL.ink;
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(-22, 34);
  c.lineTo(-10, 42);
  c.lineTo(10, 42);
  c.lineTo(22, 34);
  c.moveTo(-14, 49);
  c.lineTo(14, 49);
  c.stroke();
  c.save();
  c.translate(0, jawLift);
  poly(c, [-20, 54, 20, 54, 14, 78, 0, 86, -14, 78], PAL.red, PAL.ink, 2.8);
  poly(c, [-10, 60, 10, 60, 7, 74, 0, 79, -7, 74], PAL.gold, PAL.ink, 1.8);
  c.restore();
  poly(c, [-42, -26, 42, -26, 36, -2, 10, 2, 0, -6, -10, 2, -36, -2], PAL.ink, PAL.ink, 2);
  const eCol = eyePower > 0.15 ? PAL.cyan : '#27465e';
  symPoly(c, [8, -10, 34, -18, 30, -5, 11, -2], eCol, PAL.ink, 1.5);
  if (eyePower > 0.1) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha *= eyePower;
    for (const s of [-1, 1]) {
      flare(c, s * 21, -10, 34 * eyePower, 10 * eyePower, PAL.cyan);
      glint(c, s * 22, -10, 12 * eyePower, PAL.cyanHi);
    }
    c.restore();
  }
  c.save();
  c.translate(0, -crownDrop);
  poly(c, [-48, -42, 0, -24, 48, -42, 42, -22, 0, -10, -42, -22], PAL.cobalt, PAL.ink, 2.8);
  symPoly(c, [0, -34, 18, -56, 62, -98, 52, -56, 22, -28, 0, -20], PAL.gold, PAL.ink, 3);
  symPoly(c, [8, -42, 54, -88, 48, -68, 14, -34], PAL.goldHi, null, 0);
  poly(c, [0, -110, 15, -62, 0, -36, -15, -62], PAL.gold, PAL.ink, 3);
  poly(c, [0, -100, 7, -64, 0, -44, -7, -64], PAL.red, PAL.ink, 2);
  poly(c, [0, -56, 12, -38, 0, -18, -12, -38], PAL.cyan, PAL.ink, 2.4);
  poly(c, [0, -52, 5, -38, 0, -28, -5, -38], PAL.cyanHi, null, 0);
  if (eyePower > 0.2) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    beam(c, 0, -38, 32 * eyePower, PAL.cyan + 'aa');
    c.restore();
  }
  c.restore();
  if (spark > 0.02) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha *= spark;
    for (const [sx, sy] of [[-58, -22], [58, -22], [-34, 54], [34, 54], [0, -56]]) {
      glint(c, sx, sy, 22 * spark, PAL.goldHi);
      beam(c, sx, sy, 28 * spark, PAL.gold + '99');
    }
    c.restore();
  }
  c.restore();
}
function drawFullMecha(c, t, unfold, charge, fire, alpha) {
  if (alpha <= 0.01) return;
  const leg = ramp(unfold, 0.08, 0.74);
  const arm = ramp(unfold, 0.18, 0.84);
  const wing = ramp(unfold, 0.25, 0.90);
  const breathe = sin(t * 2.8) * 2.2 * leg;
  const recoil = fire * 5;
  c.save();
  c.globalAlpha *= clamp(alpha);
  c.translate(0, -12 * (1 - leg) + breathe - recoil * 0.4);
  if (wing > 0.05) {
    c.save();
    c.scale(wing, 0.7 + 0.3 * wing);
    symPoly(c, [24, -66, 92, -104, 114, -46, 76, 12, 24, -8], PAL.cobaltDark, PAL.ink, 2.6);
    symPoly(c, [34, -64, 86, -94, 98, -56, 44, -28], PAL.cobalt, null, 0);
    c.restore();
  }
  c.save();
  c.translate(0, -56 * (1 - leg));
  c.scale(0.84 + 0.16 * leg, 0.25 + 0.75 * leg);
  for (const s of [-1, 1]) {
    poly(c, [s * 14, 18, s * 44, 18, s * 52, 74, s * 22, 74], PAL.white, PAL.ink, 2.8);
    poly(c, [s * 28, 20, s * 44, 18, s * 52, 74, s * 36, 74], PAL.whiteDark, null, 0);
    poly(c, [s * 20, 68, s * 56, 68, s * 76, 148, s * 26, 148], PAL.red, PAL.ink, 3);
    poly(c, [s * 42, 70, s * 56, 68, s * 76, 148, s * 58, 148], PAL.redDark, null, 0);
    poly(c, [s * 48, 80, s * 64, 92, s * 74, 138, s * 54, 134], PAL.cobalt, PAL.ink, 2.2);
    poly(c, [s * 38, 52, s * 52, 74, s * 38, 96, s * 24, 74], PAL.gold, PAL.ink, 2.4);
    poly(c, [s * 38, 62, s * 45, 74, s * 38, 86, s * 31, 74], PAL.cyan, PAL.ink, 1.4);
    poly(c, [s * 24, 136, s * 76, 136, s * 80, 150, s * 22, 150], PAL.gold, PAL.ink, 2.4);
    poly(c, [s * 20, 148, s * 82, 148, s * 98, 174, s * 26, 176, s * 14, 164], PAL.red, PAL.ink, 3);
    poly(c, [s * 42, 150, s * 78, 150, s * 92, 168, s * 52, 168], PAL.white, PAL.ink, 2);
    poly(c, [s * 18, 169, s * 98, 169, s * 96, 178, s * 22, 178], PAL.cobaltDark, PAL.ink, 2.2);
  }
  c.restore();
  poly(c, [-38, -2, 38, -2, 30, 26, 0, 36, -30, 26], PAL.cobalt, PAL.ink, 2.8);
  symPoly(c, [14, 2, 52, 6, 58, 42, 20, 36], PAL.red, PAL.ink, 2.6);
  symPoly(c, [18, 8, 46, 11, 50, 34, 24, 30], PAL.cobalt, PAL.ink, 1.8);
  symPoly(c, [24, 14, 42, 16, 44, 28, 28, 26], PAL.gold, PAL.ink, 1.4);
  poly(c, [-14, -4, 14, -4, 11, 34, 0, 44, -11, 34], PAL.gold, PAL.ink, 2.6);
  poly(c, [-7, 4, 7, 4, 5, 26, 0, 32, -5, 26], PAL.red, PAL.ink, 1.6);
  for (const s of [-1, 1]) {
    c.save();
    const pullIn = (1 - arm) * 34;
    const armRot = s * (-0.35 * (1 - arm) - 0.14 * charge - 0.08 * fire);
    c.translate(s * (46 - pullIn), -58);
    c.rotate(armRot);
    poly(c, [s * 2, 6, s * 28, 8, s * 32, 46, s * 4, 44], PAL.white, PAL.ink, 2.6);
    disc(c, s * 18, 46, 11, PAL.steel, PAL.ink, 2.4);
    poly(c, [s * 4, 46, s * 36, 44, s * 48, 96, s * 10, 98], PAL.cobalt, PAL.ink, 2.8);
    poly(c, [s * 18, 48, s * 44, 36, s * 56, 84, s * 24, 90], PAL.red, PAL.ink, 2.6);
    poly(c, [s * 24, 54, s * 40, 46, s * 47, 74, s * 29, 78], PAL.gold, PAL.ink, 1.8);
    poly(c, [s * 12, 96, s * 42, 94, s * 40, 116, s * 14, 116], PAL.steelDark, PAL.ink, 2.6);
    c.save();
    c.rotate(s * (-0.42 * (1 - wing)));
    poly(c, [-s * 6, -14, s * 24, -26, s * 78, -54, s * 72, -6, s * 42, 22, -s * 4, 12], PAL.red, PAL.ink, 3);
    poly(c, [s * 4, -14, s * 68, -46, s * 66, -30, s * 10, -4], PAL.redHi, null, 0);
    poly(c, [s * 14, -4, s * 66, -24, s * 58, 6, s * 18, 14], PAL.cobalt, PAL.ink, 2.2);
    poly(c, [-s * 4, -18, s * 80, -58, s * 82, -46, s * 2, -8], PAL.gold, PAL.ink, 2.2);
    disc(c, s * 24, -2, 11, PAL.gold, PAL.ink, 2);
    disc(c, s * 24, -2, 6.8, PAL.cyan, PAL.ink, 1.4);
    disc(c, s * 22, -4, 2.5, PAL.cyanHi);
    c.restore();
    c.restore();
  }
  poly(c, [-26, -28, 26, -28, 22, 0, -22, 0], PAL.white, PAL.ink, 2.6);
  poly(c, [-18, -22, 18, -22, 15, -14, -15, -14], PAL.cobalt, PAL.ink, 1.6);
  poly(c, [-15, -10, 15, -10, 13, -3, -13, -3], PAL.cobaltDark, PAL.ink, 1.6);
  poly(c, [-50, -76, 50, -76, 40, -24, 0, -14, -40, -24], PAL.red, PAL.ink, 3.2);
  poly(c, [6, -74, 50, -76, 40, -24, 0, -14], PAL.redDark, null, 0);
  symPoly(c, [14, -56, 48, -72, 44, -52, 18, -42], PAL.gold, PAL.ink, 2.2);
  symPoly(c, [16, -44, 42, -52, 36, -36, 16, -34], PAL.goldMid, PAL.ink, 1.8);
  poly(c, [-26, -84, 26, -84, 34, -68, -34, -68], PAL.cobalt, PAL.ink, 2.6);
  poly(c, [-22, -82, 22, -82, 24, -74, -24, -74], PAL.gold, PAL.ink, 1.8);
  const coreY = -48;
  disc(c, 0, coreY, 20, PAL.gold, PAL.ink, 2.6);
  disc(c, 0, coreY, 15, PAL.cyanDark, PAL.ink, 1.8);
  disc(c, 0, coreY, 12.5, PAL.cyan);
  disc(c, -2, coreY - 2, 6.5, PAL.cyanHi);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const glowR = 34 + 38 * charge + 56 * fire + 4 * sin(t * 7);
  beam(c, 0, coreY, glowR, PAL.cyan + (charge > 0.1 || fire > 0 ? 'd0' : '77'));
  if (charge > 0.05) glint(c, 0, coreY, 20 + 36 * charge, PAL.cyanHi);
  c.restore();
  c.save();
  c.translate(0, -104);
  poly(c, [-10, 14, 10, 14, 12, 26, -12, 26], PAL.steelDark, PAL.ink, 2);
  poly(c, [-22, -16, -16, -32, 16, -32, 22, -16, 20, 8, 12, 20, 0, 24, -12, 20, -20, 8], PAL.red, PAL.ink, 2.8);
  poly(c, [-13, -6, 13, -6, 12, 10, 0, 18, -12, 10], PAL.white, PAL.ink, 2);
  poly(c, [-5, 13, 5, 13, 3, 21, 0, 23, -3, 21], PAL.red, PAL.ink, 1.6);
  poly(c, [-14, -7, 14, -7, 12, 2, -12, 2], PAL.ink, PAL.ink, 1.2);
  symPoly(c, [3, -3, 12, -6, 10, 0, 4, 1], PAL.cyan, null, 0);
  symPoly(c, [0, -14, 8, -24, 34, -44, 26, -22, 8, -10], PAL.gold, PAL.ink, 2.4);
  poly(c, [0, -52, 8, -26, 0, -14, -8, -26], PAL.gold, PAL.ink, 2.4);
  poly(c, [0, -28, 5, -18, 0, -10, -5, -18], PAL.cyan, PAL.ink, 1.5);
  c.save();
  c.globalCompositeOperation = 'lighter';
  flare(c, 0, -3, 24, 5, PAL.cyan + '99');
  c.restore();
  c.restore();
  c.restore();
}
function drawSpeedLines(c, t, intensity, coreY, tier) {
  if (intensity <= 0.02) return;
  const count = tier === 0 ? 40 : tier === 1 ? 72 : 110;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count; i++) {
    const e = embers[i % embers.length];
    const ang = i * 2.399963 + e[0] * 0.35;
    const phase = (e[1] + t * (0.85 + intensity * 1.5) * (0.7 + e[2] * 0.6)) % 1;
    const rInner = mix(460, 105, phase);
    const len = (46 + e[3] * 130) * (0.45 + intensity);
    const wHalf = (0.7 + e[2] * 1.9) * (0.5 + intensity * 0.8);
    const dx = cos(ang), dy = sin(ang);
    const px = -dy * wHalf, py = dx * wHalf;
    c.globalAlpha = intensity * sin(PI * phase) * (0.35 + e[3] * 0.6);
    c.fillStyle = e[0] < 0.62 ? '#FFF5C4' : (e[0] < 0.86 ? '#5CEBFF' : '#FF7873');
    c.beginPath();
    c.moveTo(dx * rInner + px, coreY + dy * rInner * 0.72 + py);
    c.lineTo(dx * (rInner + len), coreY + dy * (rInner + len) * 0.72);
    c.lineTo(dx * rInner - px, coreY + dy * rInner * 0.72 - py);
    c.closePath();
    c.fill();
  }
  c.restore();
}
function drawImpactFrame(c, p, coreY, tier) {
  const windows = [[0.50, 0.528, 0.55], [0.885, 0.922, 1]];
  for (const [a, b, gain] of windows) {
    if (p < a || p > b) continue;
    const strength = sin(PI * ramp(p, a, b)) * gain;
    if (strength <= 0.03) continue;
    c.save();
    c.globalAlpha = 0.94 * strength;
    c.fillStyle = '#000';
    c.fillRect(-900, -700, 1800, 1400);
    c.globalAlpha = strength;
    c.fillStyle = '#fff';
    const shards = tier === 0 ? 26 : 44;
    for (let i = 0; i < shards; i++) {
      const e = embers[(i * 3) % embers.length];
      const ang = i * 2.399963 + e[0] * 0.5;
      const r0 = 34 + e[1] * 70;
      const r1 = r0 + 190 + e[2] * 340;
      const wHalf = 2 + e[3] * 7;
      const dx = cos(ang), dy = sin(ang);
      c.beginPath();
      c.moveTo(dx * r0 - dy * wHalf, coreY + dy * r0 * 0.74 + dx * wHalf);
      c.lineTo(dx * r1, coreY + dy * r1 * 0.74);
      c.lineTo(dx * r0 + dy * wHalf, coreY + dy * r0 * 0.74 - dx * wHalf);
      c.closePath();
      c.fill();
    }
    c.beginPath();
    c.ellipse(0, coreY, 52 * strength + 14, 40 * strength + 11, 0, 0, TAU);
    c.fill();
    c.globalAlpha = 0.9 * strength;
    c.strokeStyle = '#000';
    c.lineWidth = 7;
    c.beginPath();
    c.ellipse(0, coreY, 96 * strength + 26, 72 * strength + 20, 0, 0, TAU);
    c.stroke();
    c.restore();
  }
}
export function drawMadoMechaScene(c, t, m, leave, reduced, R, tier, names) {
  const p = m;
  const summonIn = ramp(p, 0.00, 0.16);
  const vortex = ramp(p, 0.04, 0.16) * (1 - ramp(p, 0.26, 0.38));
  const faceShow = ramp(p, 0.20, 0.28) * (1 - ramp(p, 0.50, 0.57));
  const faceAssemble = ramp(p, 0.21, 0.44);
  const faceEyes = ramp(p, 0.35, 0.46);
  const mechaShow = ramp(p, 0.50, 0.57);
  const mechaUnfold = ramp(p, 0.50, 0.77);
  const haloIn = ramp(p, 0.55, 0.78);
  const coreCharge = ramp(p, 0.74, 0.885);
  const beamFire = ramp(p, 0.885, 0.99);
  let shakeMag = 0;
  if (!reduced) {
    if (p >= 0.38 && p < 0.46) shakeMag = 5.2 * (1 - ramp(p, 0.38, 0.46));else if (p >= 0.72 && p < 0.80) shakeMag = 6.4 * (1 - ramp(p, 0.72, 0.80));else if (p >= 0.885 && p < 0.97) shakeMag = 8.5 * (1 - ramp(p, 0.885, 0.97));
  }
  c.save();
  if (shakeMag > 0.05) {
    const ang = t * 185 + 2 * sin(t * 73);
    c.translate(cos(ang) * shakeMag, sin(ang) * shakeMag);
  }
  const scale = R / 228 * (1 + 0.15 * leave);
  c.scale(scale, scale);
  const moteCount = tier === 0 ? 28 : tier === 1 ? 56 : 88;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < moteCount; i++) {
    const [u, v, d, q] = embers[i];
    const speed = 0.13 + d * 0.26 + vortex * 0.85 + beamFire * 0.7;
    const life = (v + t * speed) % 1;
    const spread = 240 - vortex * 95;
    const mx = (u - 0.5) * spread * 2 + sin(t * 2.1 + i) * 16;
    const my = 185 - life * 390;
    c.globalAlpha = sin(PI * life) * (0.28 + 0.45 * d);
    c.fillStyle = q < 0.65 ? PAL.gold : PAL.cyan;
    const sz = 1.6 + d * 2.8;
    c.fillRect(mx - sz / 2, my - sz / 2, sz, sz);
  }
  c.restore();
  const floorY = 178;
  const floorR = 170 + 68 * summonIn + 18 * beamFire;
  c.save();
  c.translate(0, floorY);
  c.scale(1, 0.32);
  drawMagicCircle(c, floorR, t * (1 + vortex * 2.4 + coreCharge * 1.1), 0.95, {
    color: PAL.gold,
    accent: PAL.cyan,
    spinDir: 1,
    bright: 1 + vortex * 0.5 + beamFire * 0.6
  });
  c.restore();
  if (vortex > 0.02) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = vortex;
    const pilW = 86 + 64 * sin(PI * vortex);
    const pg = c.createLinearGradient(0, floorY, 0, -220);
    pg.addColorStop(0, '#FFD466cc');
    pg.addColorStop(0.55, '#5CEBFF66');
    pg.addColorStop(1, '#FFD46600');
    c.fillStyle = pg;
    c.fillRect(-pilW / 2, -220, pilW, floorY + 220);
    for (let i = 0; i < 12; i++) {
      const sx = sin(i * 19.7 + t * 2.5) * pilW * 0.7;
      const sy = floorY - (t * 360 + i * 57) % 380;
      c.strokeStyle = i % 3 ? PAL.goldHi : PAL.cyan;
      c.lineWidth = 1.6 + i % 3;
      c.beginPath();
      c.moveTo(sx, sy);
      c.lineTo(sx, sy + 52);
      c.stroke();
    }
    c.restore();
    c.save();
    c.font = '700 15px "Noto Sans TC", sans-serif';
    c.textAlign = 'center';
    const runeN = tier === 0 ? 8 : 14;
    for (let i = 0; i < runeN; i++) {
      const a = t * 4.4 + i * (TAU / runeN);
      const hFrac = (i / runeN + t * 0.65) % 1;
      const rr = 148 * (1 - hFrac * 0.35);
      const nx = cos(a) * rr;
      const ny = floorY - 30 - hFrac * 270 + sin(a) * 26;
      const depth = 0.55 + 0.45 * sin(a);
      c.save();
      c.globalAlpha = vortex * sin(PI * hFrac) * depth;
      c.translate(nx, ny);
      c.scale(0.8 + 0.3 * depth, 0.8 + 0.3 * depth);
      c.fillStyle = '#121f2bcc';
      c.strokeStyle = PAL.gold + 'bb';
      c.lineWidth = 1.3;
      c.beginPath();
      c.roundRect(-36, -13, 72, 24, 5);
      c.fill();
      c.stroke();
      c.fillStyle = PAL.goldHi;
      c.fillText(names[(i * 5 + floor(t * 2)) % names.length] ?? "✦", 0, 4, 76);
      c.restore();
    }
    c.restore();
  }
  if (haloIn > 0.01) {
    c.save();
    c.translate(0, -48);
    const haloScale = 0.45 + 0.55 * haloIn + 0.06 * beamFire;
    c.scale(haloScale, haloScale);
    drawMagicCircle(c, 166, t * (0.9 + coreCharge * 1.4), haloIn * 0.92, {
      color: PAL.gold,
      accent: PAL.cyan,
      spinDir: -1,
      bright: 1 + coreCharge * 0.6 + beamFire * 0.8
    });
    c.restore();
  }
  if (faceShow > 0.01) {
    const morphOut = ramp(p, 0.47, 0.57);
    const fScale = mix(1.06, 0.42, morphOut) * (0.72 + 0.28 * ramp(p, 0.20, 0.30));
    const fY = mix(-20, -104, morphOut) + sin(t * 4) * 3 * (1 - morphOut);
    c.save();
    c.translate(0, fY);
    c.scale(fScale, fScale);
    drawFaceMode(c, t, faceAssemble, faceEyes, faceShow);
    c.restore();
  }
  if (p >= 0.48 && p < 0.62) {
    const tp = ramp(p, 0.48, 0.62);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = sin(PI * tp) * 0.9;
    disc(c, 0, -48, 22 + tp * 188, null, PAL.cyan, 4 * (1 - tp) + 1);
    disc(c, 0, -48, 12 + tp * 145, null, PAL.gold, 2.5 * (1 - tp) + 0.5);
    beam(c, 0, -48, 130 * sin(PI * tp), PAL.cyan + 'aa');
    c.restore();
  }
  if (mechaShow > 0.01) {
    drawFullMecha(c, t, mechaUnfold, coreCharge, beamFire, mechaShow);
  }
  if (p >= 0.71 && p < 0.85) {
    const lp = ramp(p, 0.71, 0.85);
    c.save();
    c.translate(0, floorY);
    c.scale(1, 0.32);
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = (1 - lp) * 0.85;
    disc(c, 0, 0, 90 + lp * 220, null, PAL.goldHi, 5 * (1 - lp) + 1);
    disc(c, 0, 0, 60 + lp * 170, null, PAL.cyan, 3 * (1 - lp) + 1);
    c.restore();
  }
  if (coreCharge > 0.02 || beamFire > 0.01) {
    const coreY = -48;
    if (coreCharge > 0.05 && beamFire < 0.5) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = coreCharge * (1 - beamFire * 1.8);
      for (let i = 0; i < 6; i++) {
        const a = t * 5.2 + i * (TAU / 6);
        const dist = (1 - (t * 1.8 + i * 0.17) % 1) * 125 + 16;
        c.strokeStyle = i % 2 ? PAL.cyan : PAL.gold;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(cos(a) * dist, coreY + sin(a) * dist);
        c.lineTo(cos(a) * (dist * 0.45), coreY + sin(a) * (dist * 0.45));
        c.stroke();
      }
      c.restore();
    }
    const projX = -105 - 30 * beamFire;
    const projY = coreY - 2;
    const projR = 64 * ramp(coreCharge, 0.25, 1) + 46 * beamFire;
    if (projR > 4) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      const beamAlpha = clamp(coreCharge * 0.55 + beamFire * 0.95);
      c.globalAlpha = beamAlpha;
      const bgGrad = c.createLinearGradient(0, coreY, -340, coreY);
      bgGrad.addColorStop(0, '#E2FDFFee');
      bgGrad.addColorStop(0.28, '#5CEBFFaa');
      bgGrad.addColorStop(0.68, '#FFD46677');
      bgGrad.addColorStop(1, '#FFD46600');
      c.fillStyle = bgGrad;
      c.beginPath();
      c.moveTo(0, coreY - 12);
      c.lineTo(-380, coreY - 150 - 130 * beamFire);
      c.lineTo(-380, coreY + 150 + 130 * beamFire);
      c.lineTo(0, coreY + 12);
      c.closePath();
      c.fill();
      c.restore();
      c.save();
      c.translate(projX, projY);
      c.scale(0.62, 1);
      drawMagicCircle(c, projR, t * 2.2, clamp(coreCharge * 1.1 + beamFire), {
        color: PAL.gold,
        accent: PAL.cyan,
        nodes: 6,
        spinDir: 1,
        showRunes: true,
        bright: 1.5
      });
      c.restore();
    }
    if (beamFire > 0.01) {
      const pulse = 1 - (1 - beamFire) ** 3;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = 1 - beamFire * 0.65;
      disc(c, 0, coreY, 18 + pulse * 330, null, PAL.goldHi, 5 - 3.5 * beamFire);
      disc(c, 0, coreY, 12 + pulse * 265, null, PAL.cyan, 3 - 2 * beamFire);
      flare(c, 0, coreY, 260 + beamFire * 460, 18 + beamFire * 26, PAL.cyan);
      flare(c, 0, coreY, 260 + beamFire * 260, 5, '#ffffff');
      beam(c, 0, coreY, 45 + beamFire * 240, PAL.goldHi + 'cc');
      glint(c, 0, coreY, 24 + beamFire * 110, '#ffffff');
      c.restore();
    }
  }
  if (!reduced) {
    const chargeLate = ramp(p, 0.79, 0.885);
    const burst = sin(PI * clamp(beamFire * 1.12));
    drawSpeedLines(c, t, clamp(chargeLate * 0.62 + burst), -48, tier);
    drawImpactFrame(c, p, -48, tier);
  }
  c.restore();
}
