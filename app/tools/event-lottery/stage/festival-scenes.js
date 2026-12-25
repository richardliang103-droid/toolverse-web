// Canvas painters adapted from the supplied offline scenes. Build sprites at resize,
// then draw with (seconds, progress, ready, msSinceReveal). Negative ms means sealed.
const {
    PI,
    sin,
    cos,
    min,
    max,
    round,
    floor,
    pow,
    abs,
    sqrt
  } = Math,
  TAU = 2 * PI,
  clamp = e => min(1, max(0, e)),
  lerp = (e, t, n) => e + (t - e) * n;
function smoothStep(e, t, n) {
  let a = clamp((n - e) / (t - e));
  return a * a * (3 - 2 * a);
}
function noise(e) {
  let t = sin(e * 12.381 + 19.21) * 49437.43;
  return t - floor(t);
}
function sprite(e, t, n) {
  let a = document.createElement("canvas");
  return a.width = e, a.height = t, n(a.getContext("2d"), e, t), a;
}
function gradient(e, t, n, a, l, ...i) {
  let u = e.createLinearGradient(t, n, a, l);
  return i.forEach((c, r) => u.addColorStop(r / (i.length - 1), c)), u;
}
function fillRect(e, t, n, a, l, i) {
  e.fillStyle = i;
  e.fillRect(t, n, a, l);
}
function dot(e, t, n, a, l, i = a) {
  e.fillStyle = l;
  e.beginPath();
  e.ellipse(t, n, a, i, 0, 0, TAU);
  e.fill();
}
function halo(e, t, n, a, l) {
  let i = e.createRadialGradient(t, n, 0, t, n, a);
  i.addColorStop(0, l);
  i.addColorStop(1, l.slice(0, 7) + "00");
  fillRect(e, t - a, n - a, a * 2, a * 2, i);
}
function strokePath(e, t, n) {
  e.lineWidth = n;
  e.strokeStyle = t;
  e.stroke();
}
function polygon(e, t, n, a, l = 1) {
  e.beginPath();
  for (let i = 0; i < t.length; i += 2) e.lineTo(t[i], t[i + 1]);
  e.closePath();
  e.fillStyle = n;
  e.fill();
  if (a) {
    strokePath(e, a, l);
  }
}
function sparkle(e, t, n, a, l) {
  polygon(e, [t - a, n, t - a * 0.13, n - a * 0.13, t, n - a * 1.35, t + a * 0.13, n - a * 0.13, t + a, n, t + a * 0.13, n + a * 0.13, t, n + a * 1.35, t - a * 0.13, n + a * 0.13], l);
}
function label(e, t, n, a, l, i, u = "system-ui", c = 800) {
  e.textAlign = "center";
  e.textBaseline = "middle";
  e.font = c + " " + l + "px " + u;
  e.fillStyle = i;
  e.fillText(t, n, a);
}
function constellation({
  w: width,
  h: height,
  c: ctx,
  paint: paint,
  img: image,
  wall: hasBackdrop,
  qty: quantity,
  name: singleWinner,
  semi: semi,
  low
}) {
  let r = low || width < 600 ? 1120 : 1872,
    s = width * 0.5,
    p = height * 0.49,
    y = min(width * 0.87, height * 0.82),
    g = width / height > 1.2;
  let b = ["#fdfcf1", "#ffe0a1", "#76dcfa", "#daa159", "#d5f8ff"].map((d, v) => sprite(44, 44, z => {
    let M = z.createRadialGradient(15, 10, 1, 22, 22, 20);
    ["#ffffff", d, v % 2 ? "#b27d39" : "#688e9c", "#162333", d].forEach((R, T) => M.addColorStop([0, 0.26, 0.5, 0.77, 1][T], R));
    dot(z, 22, 22, 20, M);
    dot(z, 14, 11, 5, "#ffffffc9", 2.5);
    dot(z, 20, 16, 1.8, "white");
  }));
  function A(d) {
    let v = d ? 320 : 132,
      z = d ? 110 : 132,
      M = sprite(v, z, C => {
        if (d) label(C, d, v / 2, z * 0.54, min(93, 294 / d.length), "white", "system-ui", 900);else if (image?.naturalWidth) {
          let x = min(v / image.naturalWidth, z / image.naturalHeight);
          C.drawImage(image, (v - x * image.naturalWidth) / 2, (z - x * image.naturalHeight) / 2, x * image.naturalWidth, x * image.naturalHeight);
        }
      }),
      R = M.getContext("2d").getImageData(0, 0, v, z).data,
      T = [];
    let bgRemove = false,
      br = 255,
      bg = 255,
      bb = 255;
    if (!d) {
      let pts = [[1, 1], [v - 2, 1], [1, z - 2], [v - 2, z - 2], [v >> 1, 1], [v >> 1, z - 2]],
        op = 0,
        sr = 0,
        sg = 0,
        sb = 0;
      for (let [px, py] of pts) {
        let idx = (py * v + px) * 4;
        if (R[idx + 3] >= 200) {
          op++;
          sr += R[idx];
          sg += R[idx + 1];
          sb += R[idx + 2];
        }
      }
      if (op >= 4) {
        br = sr / op;
        bg = sg / op;
        bb = sb / op;
        let bright = min(br, bg, bb) > 210,
          neutral = max(br, bg, bb) - min(br, bg, bb) < 28;
        if (bright && neutral) bgRemove = true;
      }
    }
    for (let C = 0; C < v * z; C++) {
      let x = C * 4;
      if (R[x + 3] < 76) continue;
      if (bgRemove) {
        let pr = R[x],
          pg = R[x + 1],
          pb = R[x + 2];
        let dist = abs(pr - br) + abs(pg - bg) + abs(pb - bb);
        let softShadow = min(pr, pg, pb) > 222 && max(pr, pg, pb) - min(pr, pg, pb) < 20;
        if (dist < 54 || softShadow) continue;
      }
      T.push([(C % v - v / 2) / v, (floor(C / v) - z / 2) / v, (R[x] + R[x + 1] + R[x + 2]) / 765]);
    }
    if (!d && T.length < v * z * 0.025) {
      T = [];
      for (let C = 0; C < v * z; C++) {
        let x = C * 4;
        if (R[x + 3] < 76) continue;
        if (min(R[x], R[x + 1], R[x + 2]) > 250) continue;
        T.push([(C % v - v / 2) / v, (floor(C / v) - z / 2) / v, (R[x] + R[x + 1] + R[x + 2]) / 765]);
      }
    }
    return T.length ? T : Array.from({
      length: r
    }, (C, x) => [0.34 * cos(x * 0.41), 0.34 * sin(x * 0.41), 0.8]);
  }
  let m = A(null),
    labelText = quantity === 1 && singleWinner ? singleWinner : "恭喜",
    S = A(labelText);
  let f = Array.from({
    length: r
  }, (d, v) => {
    let z = TAU * noise(22 + v),
      M = 0.36 + 0.62 * noise(v * 91);
    return {
      a: z,
      r: M,
      x: cos(z) * M,
      y: sin(z) * M,
      z: noise(v + 54),
      u: v % 52 / 51 - 0.5,
      v: floor(v / 52) / Math.ceil(r / 52) - 0.5,
      b: m[floor(v * 887 % r * m.length / r)],
      t: S[floor(v * 733 % r * S.length / r)]
    };
  });
  let o = sprite(width, height, d => {
    fillRect(d, 0, 0, width, height, gradient(d, 0, 0, 0, height, "#0e2333", "#061422", "#06151c", "#163746"));
    halo(d, s, p, y * 0.82, "#24667a80");
    for (let v = -4; v <= 4; v++) {
      d.save();
      d.translate(s + v * width * 0.11, -10);
      d.rotate(-v * 0.09);
      fillRect(d, -width * 0.045, 0, width * 0.09, height * 0.82, gradient(d, 0, 0, 0, height * 0.82, "#94edff10", "#a7dfeb00"));
      d.restore();
    }
    for (let v = 0; v < 15; v++) {
      d.beginPath();
      d.ellipse(s, 0.91 * height, y * (0.18 + v * 0.067), y * (0.03 + v * 0.012), 0, 0, TAU);
      strokePath(d, v % 5 ? "#80cddb16" : "#ccbda055", 1);
    }
    for (let v = 0; v < 420; v++) dot(d, noise(v + 342) * width, noise(v + 452) * height, noise(v) * 1.25, "#c2ecff64");
  });
  return (seconds, progress, ready, elapsed) => {
    ctx.globalAlpha = hasBackdrop ? 0.51 : 1;
    ctx.drawImage(o, 0, 0, width, height);
    ctx.globalAlpha = 1;
    let R = smoothStep(0.26, 0.495, progress),
      T = smoothStep(0.572, 0.688, progress) * (1 - smoothStep(0.754, 0.84, progress)),
      C = smoothStep(0.76, 0.98, progress);
    let x = elapsed >= 0 ? semi ? smoothStep(320, 760, elapsed) : smoothStep(0, 400, elapsed) : 0,
      _ = seconds * 0.38 + R * 1.2;
    halo(ctx, s, p, y * (0.34 + 0.33 * C), "#7bd0ff26");
    halo(ctx, s, height * 0.9, y * 0.17, "#85dbff3d");
    for (let O = 0; O < 3; O++) {
      ctx.save();
      ctx.translate(s, ready ? height * 0.35 : p);
      ctx.rotate((O - 1) * 0.53 + sin(seconds * 0.52) * 0.13);
      ctx.beginPath();
      let Y = y * (ready ? 0.34 : 0.5) + y * 0.058 * O;
      ctx.ellipse(0, 0, Y, Y * (0.62 + O * 0.14), 0, 0, TAU);
      strokePath(ctx, "#ddedf429", 1);
      sparkle(ctx, cos(_ + O * 3) * Y, sin(_ + O * 3) * Y * (0.62 + O * 0.14), y * 0.012, "#ffffdc");
      ctx.restore();
    }
    let V = sin(PI * smoothStep(0.76, 0.94, progress));
    if (V > 0.01) {
      ctx.globalAlpha = V;
      ctx.beginPath();
      ctx.arc(s, p, y * (0.04 + C * 0.78), 0, TAU);
      strokePath(ctx, "#ffe2aeaa", 1.5);
      halo(ctx, s, p, y * 0.45, "#ffd88169");
      ctx.globalAlpha = 1;
    }
    let nameScale = min(0.84 * width, 1.48 * height);
    for (let O = 0; O < r; O++) {
      let {
          a: Y,
          r: k,
          x: ge,
          y: oe,
          z: _e,
          u: Oe,
          v: E,
          b: h,
          t: ntg
        } = f[O],
        L = seconds * 1.8 + Oe * 7 + E * 5,
        U,
        G,
        B;
      if (ready) {
        if (O % 3) continue;
        let ae = Y + seconds * 0.17 * (0.55 + _e),
          ie = 0.37 + 0.3 * k;
        U = cos(ae) * ie * y * (g ? 1.36 : 1);
        G = sin(ae) * ie * y * 0.62 + sin(L) * y * 0.021 - height * 0.14;
        B = y * (2e-3 + _e * _e * 0.013);
      } else {
        let ae = smoothStep(5e-3, 0.172, progress - 0.07 * _e),
          ie = smoothStep(0.236, 0.485, progress - 0.037 * _e),
          ue = sin(L) * 0.13 + sin(Oe * 11 - seconds * 2) * 0.072,
          pe = Oe * width * (0.99 + E * 0.58),
          Ce = y * (E * 0.78 + ue) - height * (1 - ae),
          j = h[0] * y * (1 + 0.06 * sin(seconds * 2)),
          Ee = h[1] * y;
        U = lerp(pe, j, ie);
        G = lerp(Ce, Ee, ie);
        B = y * lerp((0.013 + E * 0.014) * ae, 8e-3 + h[2] * 8e-3, ie);
        if (progress < 0.39 && O % 6 === 0) {
          fillRect(ctx, s + U, 0, 0.68, p + G, "#c6eeff25");
        }
        if (C > 0) {
          let He = smoothStep(0.762, 0.965, progress - 0.032 * _e);
          U = lerp(U, ge * min(0.52 * width, 0.91 * height), He);
          G = lerp(G, oe * height * 0.49, He);
          B = lerp(B, y * (3e-3 + 0.014 * _e * _e), He);
        }
        if (x > 0) {
          U = lerp(U, ntg[0] * nameScale, x);
          G = lerp(G, ntg[1] * nameScale, x);
          B = lerp(B, nameScale * 95e-4, x);
        }
      }
      if (B < 0.15) continue;
      let Q = s + U,
        H = p + G,
        W = x > 0.25 || C > 0.1 || O % 7 === 1;
      ctx.globalAlpha = smoothStep(0, 0.055, min(Q / width, 1 - Q / width, H / height, 1 - H / height)) * (ready ? 0.64 : 0.98) * (1 - 0.87 * T) * (0.78 + 0.22 * sin(O + seconds * 3));
      ctx.drawImage(b[W ? O % 5 ? 1 : 0 : O % 3 === 0 ? 2 : 4], Q - B * 0.5, H - B * 0.5, B, B);
      if (O % 43 === 0 && sin(L * 1.83) > 0.66) {
        sparkle(ctx, Q, H, B * 1.8, "#fffbdc");
      }
    }
    if (ctx.globalAlpha = 1, T > 0) {
      paint(ctx, y * (1 + 0.06 * sin(seconds * 2)), s, p, sin(seconds * 2) * 0.14, T);
      let O = p + y * (smoothStep(0.53, 0.73, progress) - 0.5);
      ctx.globalAlpha = sin(T * PI) * 0.74;
      fillRect(ctx, s - y * 0.56, O, y * 1.12, 2, gradient(ctx, s - y * 0.56, 0, s + y * 0.56, 0, "#ffebbf\
00", "#ffeab3", "#ffebbf00"));
      ctx.globalAlpha = 1;
    }
    if (x > 0.5) {
      ctx.globalAlpha = smoothStep(0.5, 1, x) * 0.78;
      label(ctx, labelText, s, p + nameScale * 0.014, nameScale * min(93, 294 / labelText.length) / 320, "#ffedb5", "system-ui", 900);
      ctx.globalAlpha = 1;
    }
  };
}
function pixelRace({
  w: width,
  h: height,
  c: ctx,
  paint: paint,
  wall: hasBackdrop,
  seed: seed
}) {
  let i = max(195, round(width / height * 252)),
    u = 252,
    c = width / i,
    r = sprite(i, u, () => {}),
    s = r.getContext("2d");
  s.imageSmoothingEnabled = false;
  let winLane = seed ? floor(noise(seed * 137e-5 + 3.7) * 4) : 3;
  let losePos = [0.17, 0.29, 0.14],
    li = 0,
    finTargets = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) finTargets[k] = k === winLane ? 0.701 - 75 * min(1.12, i / 303) / i : losePos[li++];
  let p = sprite(i, u, S => {
    fillRect(S, 0, 0, i, u, gradient(S, 0, 0, 0, 126, "#101333", "#593664", "#ff6458", "#ffc060"));
    for (let o = 0; o < 95; o++) fillRect(S, floor(noise(o) * i), floor(noise(492 + o) * 70), o % 7 ? 1 : 2, 1, "#ffefe491");
    let f = i * 0.69;
    for (let o = -40; o < 41; o++) {
      let d = round(sqrt(1600 - o * o));
      if (o < 6 || o % 6 > o / 14) {
        fillRect(S, round(f) - d, 73 + o, 2 * d, 1, o < -8 ? "#ffe697" : o < 6 ? "#ffce74" : "#ff9c5a");
      }
    }
    for (let o = 0; o < 30; o++) {
      let d = floor(noise(o + 90) * i),
        v = floor(38 + noise(o + 110) * 52);
      fillRect(S, d, v, round(noise(o + 189) * 39), 1, "#ffccc951");
      fillRect(S, d + 6, v + 2, round(noise(o + 189) * 21), 2, "#ffb19f4c");
    }
    for (let o = 0; o < i; o += 2) {
      let d = round(90 + sin(o * 0.054) * 7 + sin(o * 0.138) * 2 + sin(o * 0.031) * 10);
      fillRect(S, o, d, 2, 130 - d, "#843b5e");
    }
  });
  let y = sprite(512, 132, S => {
    for (let f = 0; f < 2; f++) for (let o = 0; o < 512; o += 14) {
      let d = round(66 + f * 24 + noise(o + f * 7) * 33),
        v = f ? "#242045" : "#4d2c57";
      fillRect(S, o, d, 13, 132 - d, v);
      fillRect(S, o + 1, d - 2, 9, 2, v);
      fillRect(S, o + 4, d - 6, 1, 6, v);
      fillRect(S, o + 4, d - 7, 1, 1, "#ffaba8");
      fillRect(S, o, d, 2, 118 - d, "#d556692d");
      for (let z = 0; z < 3; z++) for (let M = 0; M < 9; M++) {
        if (noise(z + o * 5 + M * 18 + f) > 0.52) {
          fillRect(S, o + 2 + 4 * z, d + 3 + M * 4, 2, 1, (M + z) % 3 ? "#f88467" : "#fbc575");
        }
      }
    }
    for (let f = 0; f < 8; f++) {
      let o = 88 - f * 6;
      fillRect(S, 139, o, 14, 7, "#342050");
      fillRect(S, 137, o, 18, 2, "#281d49");
      fillRect(S, 140, o + 1, 10, 1, "#ffb468");
      fillRect(S, 142, o + 3, 2, 4, "\
#a9556c");
    }
    fillRect(S, 142, 40, 8, 6, "#31234a");
    fillRect(S, 145, 25, 2, 16, "#31234a");
    fillRect(S, 145, 24, 2, 2, "#ffcd89");
  });
  let g = sprite(294, 36, S => {
    fillRect(S, 0, 0, 294, 36, "#14172e");
    for (let f = 0; f < 4; f++) for (let o = 0; o < 58; o++) {
      let d = o * 5 + f % 2 * 2,
        v = 2 + f * 4;
      fillRect(S, d, v, 3, 2, ["#624677", "#cf6559", "#447ba3", "#eca458", "#262954"][floor(noise(o * 127 + f) * 5)]);
      fillRect(S, d + 1, v - 1, 1, 1, "#ffb884");
    }
    for (let f = 0; f < 294; f += 21) {
      fillRect(S, f, 16, 21, 1, "#fff3b4");
      fillRect(S, f, 31, 21, 5, f % 2 ? "#fb664e" : "#eee8d9");
    }
    for (let f = 0; f < 4; f++) {
      let o = f * 74;
      fillRect(S, o, 18, 72, 12, f % 2 ? "#fa594a" : "#382b66");
      label(S, f % 2 ? "TOOLVERSE" : "»  TURBO  »", o + 36, 24, 9, "#fff8d2", "monospace", 900);
    }
  });
  let b = sprite(260, 88, S => {
    for (let f of [33, 184, 202]) {
      let o = f === 202 ? 42 : f === 184 ? 64 : 58;
      for (let z = 0; z < o; z++) fillRect(S, f + floor(z * z * 25e-4), 88 - z, 3, 3, "#1a1937");
      let d = f + floor(o * o * 25e-4),
        v = 88 - o;
      for (let z = -4; z <= 4; z++) for (let M = 0; M < 22; M++) {
        let R = z * M * 0.34,
          T = M * M * 0.069 - M * (2.65 - abs(z) * 0.32);
        fillRect(S, round(d + R), round(v + T), 3, 2 + round(sin(M / 7) * 4), "#1a1937");
      }
    }
  });
  let A = [["#1cb8c9", "#9ffeff", "#18638c"], ["#aa6dff", "#f1cfff", "#6335a2"], ["#fdae2b", "#fff797", "#ce4b23"], ["#f22c3d", "#\
ffb197", "#93142f"]].map(([S, f, o], d) => sprite(83, 29, v => {
    let z = "#110f26",
      M = (...R) => fillRect(v, ...R);
    M(2, 7, 7, 12, z);
    M(0, 5, 14, 4, z);
    M(0, 5, 13, 2, f);
    M(3, 9, 3, 7, S);
    for (let R = 0; R < 10; R++) {
      let T = 24 - R,
        C = 2 + R;
      M(T, C, 21 + R * 2 + R, 2, z);
      M(T + 3, C, 17 + R * 3, 2, S);
      if (R > 1) {
        M(T + 7, C, 11 + R * 3, 1, "#215071");
        M(42 + R * 2, C, 4, 1, "#87dfed");
        M(36 + R, C, 1, 1, "#a1fffd");
      }
    }
    M(25, 2, 20, 2, f);
    M(39, 5, 2, 8, z);
    M(5, 12, 65, 11, z);
    M(1, 15, 79, 9, z);
    M(6, 11, 61, 4, S);
    M(4, 14, 70, 7, S);
    M(1, 18, 79, 3, o);
    M(5, 12, 63, 2, f);
    M(60, 13, 14, 2, f);
    M(2, 15, 7, 3, "#ffcc53");
    M(69, 15, 9, 3, "#fffbb4");
    M(76, 16, 3, 2, "wh\
ite");
    M(7, 20, 64, 2, S);
    M(30, 13, 15, 9, "#fff4cb");
    label(v, "0" + (d + 1), 37.5, 18, 9, z, "monospace");
    M(46, 15, 9, 2, o);
    M(47, 18, 8, 2, o);
    M(0, 22, 82, 2, z);
    M(27, 22, 27, 1, f);
    for (let R of [16, 63]) {
      M(R - 7, 16, 14, 10, z);
      M(R - 5, 14, 10, 14, z);
      M(R - 4, 17, 8, 8, "#505275");
      M(R - 2, 17, 4, 8, "#\
dfcdad");
      M(R - 4, 19, 8, 4, "#b5c6d5");
      M(R - 2, 19, 4, 4, z);
      M(R - 1, 20, 2, 2, S);
    }
  }));
  let m = (S, f, o) => {
    for (let d = -floor(f % S.width); d < i; d += S.width) s.drawImage(S, d, o);
  };
  return (seconds, progress, ready) => {
    let v = smoothStep(0.13, 0.3, progress),
      z = smoothStep(0.69, 0.912, progress),
      M = smoothStep(0.904, 0.939, progress),
      R = ready ? seconds * 6 : 1550 * pow(max(0, min(0.91, progress) - 0.13), 1.48) + max(0, progress - 0.91) * 42;
    let roadTop = 124,
      laneH = 25;
    s.drawImage(p, 0, 0);
    m(y, R * 0.104, 0);
    m(b, R * 0.38, 26);
    m(g, R * 0.64, 89);
    fillRect(s, 0, roadTop, i, u - roadTop, "#1a1a34");
    for (let _ = 0; _ < 4; _++) {
      let V = roadTop + 1 + _ * laneH;
      fillRect(s, 0, V, i, laneH - 1, _ % 2 ? "#292743" : "#30314f");
      for (let O = 0; O < 30; O++) fillRect(s, floor((noise(_ * 31 + O) * i + i * 12 - R * (0.91 + _ * 0.03)) % i), V + floor(noise(_ * 128 + O + 52) * (laneH - 2)), 17, 1, "#ae87bd21");
      for (let O = -floor(R % 47); O < i; O += 47) fillRect(s, O, V + laneH - 2, 24, 1, "#aca6ac");
    }
    let curbY = roadTop + 4 * laneH + 1;
    for (let _ = -floor(R % 22); _ < i; _ += 22) {
      fillRect(s, _, curbY, 11, 5, "#f44244");
      fillRect(s, _ + 11, curbY, 11, 5, "#f8e3cd");
    }
    fillRect(s, 0, curbY + 5, i, u - curbY - 5, "#15142c");
    let T = round(lerp(i * 1.5, i * 0.699, z));
    for (let _ = 0; _ < 20; _++) for (let V = 0; V < 3; V++) fillRect(s, T + V * 5, roadTop + _ * 5, 5, 5, (_ + V) % 2 ? "#1b1a33" : "#ff\
fade");
    for (let _ = 0; _ < 4; _++) {
      let V = [0.3, 0.42, 0.26, 0.48][_],
        O = sin(progress * 17 + 1.7 * _) * 0.145 + cos(progress * 28 + _ * 3.2) * 0.075,
        Y = lerp(0.045, min(0.56, max(0.04, V + O)), v);
      Y = lerp(Y, finTargets[_], z);
      if (ready) {
        Y = 0.08 + 0.53 * (1 + sin(_ + 1.18 * seconds)) * 0.5;
      }
      let k = min(0.98, i / 312),
        ge = round(Y * i + max(0, progress - 0.91) * 36),
        oe = roadTop - 4 + laneH * _ + round(sin(seconds * 33 + _) * v * 0.6),
        _e = round(83 * k),
        Oe = round(29 * k);
      if (fillRect(s, ge, oe + Oe - 3, _e, 4, "#100e24b5"), v > 0.1) {
        let E = round(9 + 13 * v + 11 * sin(seconds * 41 + _));
        fillRect(s, ge - E, oe + Oe - 11, E, 4, "#ed5041");
        fillRect(s, ge - round(E * 0.64), oe + Oe - 10, round(E * 0.64), 2, "#fff682");
        for (let h = 0; h < 9; h++) fillRect(s, ge - floor((seconds * 129 + 13 * h + _) % 78), oe + floor(5 + noise(h + 888) * 17), 6, 1, h % 3 ? "#f\
f9c51" : "#fffacc");
      }
      s.drawImage(A[_], ge, oe, _e, Oe);
      if (v > 0) {
        fillRect(s, ge + _e - 3, oe + round(Oe * 0.6), 18, 1, "#ffe19b89");
      }
    }
    let sbAlpha = 0,
      sbO = round(i * 0.5),
      sbY = 46;
    if (!ready) {
      let _ = round(i * 0.5),
        V = 48 - round(smoothStep(0.155, 0.221, progress) * 103);
      fillRect(s, _ - 53, V - 20, 106, 34, "#10142f");
      fillRect(s, _ - 51, V - 18, 102, 2, "#ead7b8");
      for (let O = 0; O < 3; O++) {
        let Y = progress > 0.13 ? "#5dff9e" : progress > 0.03 + O * 0.034 ? "#ff4144" : "#52293d";
        fillRect(s, _ - 37 + 29 * O, V - 12, 19, 19, Y);
        fillRect(s, _ - 35 + 29 * O, V - 10, 14, 3, "#fff5");
      }
      if (progress > 0.21) {
        sbAlpha = smoothStep(0.21, 0.28, progress);
        s.save();
        s.globalAlpha = sbAlpha;
        fillRect(s, sbO - 55, sbY - 24, 110, 55, "#111829");
        fillRect(s, sbO - 53, sbY - 22, 106, 51, "#ffcb59");
        fillRect(s, sbO - 51, sbY - 20, 102, 47, "#16162c");
        for (let k = 0; k < 5; k++) for (let ge = 0; ge < 2; ge++) for (let oe of [-50, 42]) fillRect(s, sbO + oe + 4 * ge, sbY - 17 + k * 4, 4, 4, (k + ge) % 2 ? "#e6e0cd" : "#211d35");
        label(s, z > 0.96 ? "PHOTO FINISH" : "GRAND PRIX", sbO, sbY + 20, 9, "#ffe175", "monospace");
        s.restore();
      }
      if (v > 0.08) {
        let O = round(i * 0.14),
          Y = i - 2 * O;
        fillRect(s, O, 82, Y, 4, "#131b36");
        fillRect(s, O, 83, round(Y * clamp((progress - 0.16) / 0.75)), 2, "#ffe57e");
        for (let k = 1; k < 4; k++) fillRect(s, O + round(Y * k / 4), 82, 1, 4, "#fc705b");
      }
      if (M > 0) {
        let winTop = roadTop + winLane * laneH;
        s.globalAlpha = M * 0.48;
        if (winLane > 0) fillRect(s, 0, roadTop, i, winTop - roadTop, "#151629");
        if (winLane < 3) fillRect(s, 0, winTop + laneH, i, curbY - (winTop + laneH), "#151629");
        s.globalAlpha = 1;
        fillRect(s, T + 2, roadTop, 1, curbY - roadTop, "#ffffff");
        let O = round(i * 0.699 - 40 * min(0.98, i / 312)),
          bY = winLane === 0 ? winTop + laneH + 4 : winTop - 22;
        fillRect(s, O - 21, bY, 42, 15, "#ffd861");
        label(s, "1ST", O, bY + 8, 12, "#28204a", "monospace");
        if (winLane === 0) {
          polygon(s, [O - 5, bY, O + 5, bY, O, bY - 6], "#ffd861");
        } else {
          polygon(s, [O - 5, bY + 15, O + 5, bY + 15, O, bY + 21], "#ffd861");
        }
        fillRect(s, 0, roadTop - 1, i, 1, "#ffdd68");
        fillRect(s, 0, curbY - 1, i, 1, "#ffdd68");
      }
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = ready ? 0.45 : hasBackdrop ? 0.84 : 1;
    let C = min(height, u * c * 1.14),
      x = (height - C) * 0.5;
    if (x > 0) {
      fillRect(ctx, 0, 0, width, height, gradient(ctx, 0, 0, 0, height, "#101333", "#101333", "#292743", "#171431"));
      for (let _ = 0; _ < 95; _++) fillRect(ctx, round(noise(_) * width), round(noise(_ + 44) * x), 2, 2, "#ffd1b49a");
      for (let _ = 0; _ < 5; _++) fillRect(ctx, 0, x + C + 5 + _ * 10, width, 2, "#c67a6b55");
    }
    ctx.drawImage(r, 0, x, width, C);
    ctx.restore();
    if (!ready && sbAlpha > 0) {
      let scaleY = C / u;
      paint(ctx, 35 * scaleY, width * 0.5, x + (sbY - 5) * scaleY, 0, sbAlpha);
    }
    if (ready) {
      fillRect(ctx, 0, 0, width, height, gradient(ctx, 0, 0, 0, height, "#10162d35", "#16183641", "#181529dd"));
    } else {
      fillRect(ctx, 0, 0, width, height * 0.2, gradient(ctx, 0, 0, 0, height * 0.2, "#070d25c7", "#12173800"));
      if (M > 0) {
        ctx.globalAlpha = 0.32 * sin(PI * smoothStep(0.895, 0.976, progress));
        fillRect(ctx, 0, 0, width, height, "#fff6c5");
        ctx.globalAlpha = 1;
      }
    }
  };
}
function redEnvelopes({
  w: width,
  h: height,
  c: ctx,
  paint: paint,
  wall: hasBackdrop,
  qty: quantity,
  semi: semi
}) {
  let u = width / 2,
    c = height * 0.498,
    r = min(height, width * 1.24),
    kai = "STKaiti,KaiTi,DFKai-SB,BiauKai,serif";
  let s = sprite(width, height, m => {
    fillRect(m, 0, 0, width, height, gradient(m, 0, 0, 0, height, "#390514", "#88101e", "#a41d16", "#4a0611"));
    halo(m, u, c, r * 0.72, "#f2742e88");
    for (let S of [1, -1]) {
      m.save();
      m.translate(S === 1 ? 0 : width, 0);
      m.scale(S, 1);
      for (let f = 0; f < 7; f++) {
        m.beginPath();
        m.moveTo(0, -5);
        m.lineTo(width * (0.48 - 0.038 * f), -5);
        m.bezierCurveTo(width * 0.34 - width * 0.034 * f, height * 0.22, width * 0.17 - width * 0.022 * f, height * 0.23, 0, height * (0.72 - f * 0.086));
        m.closePath();
        m.fillStyle = gradient(m, 0, 0, width * 0.32, 0, "#3d0011", "#ce2d21", "#620412", "#d94a27");
        m.fill();
        strokePath(m, "#ffb34499", 1);
      }
      for (let f = 0; f < 4; f++) {
        let o = height * (0.76 + f * 0.064);
        m.beginPath();
        m.moveTo(0, o);
        m.bezierCurveTo(0.083 * width, o - 0.15 * height, 0.2 * width, o + 0.17 * height, 0.52 * width, o + 0.126 * height);
        m.lineTo(0.52 * width, height);
        m.lineTo(0, height);
        m.closePath();
        m.fillStyle = ["#d74026", "#b9201a", "#8b1017", "#5b0611"][f];
        m.fill();
        strokePath(m, "#ffd58d90", 1.6);
      }
      m.restore();
    }
    for (let S = 0; S < 3; S++) {
      m.beginPath();
      m.arc(u, c, r * (0.37 + S * 0.014), 0, TAU);
      strokePath(m, "#fed47856", S === 1 ? 2 : 0.7);
    }
    for (let S = 0; S < 140; S++) {
      m.save();
      m.translate(u, c);
      m.rotate(S * PI / 70);
      fillRect(m, 0, r * 0.404, 1, S % 5 ? r * 7e-3 : r * 0.022, "#ffe29388");
      m.restore();
    }
  });
  let p = sprite(130, 212, m => {
    fillRect(m, 64, 0, 2, 210, "#e6a345");
    fillRect(m, 53, 42, 24, 134, "#fcc556");
    let S = gradient(m, 0, 40, 0, 157, "#8b0815", "#ee3620", "#ff7726", "#cf1712", "#7c0510");
    dot(m, 65, 100, 61, S, 55);
    for (let f = 0; f < 4; f++) {
      m.beginPath();
      m.ellipse(65, 100, 13 + 14 * f, 54, 0, 0, TAU);
      strokePath(m, "#faad4590", 2);
    }
    for (let f of [44, 148]) {
      fillRect(m, 43, f, 44, 9, "#821905");
      fillRect(m, 44, f + 2, 42, 4, "#ffd967");
    }
    for (let f = -6; f <= 6; f += 2) fillRect(m, 65 + f, 168, 1.6, 41 - abs(f), "#f8b138");
    dot(m, 65, 166, 7, "#ffd256");
  });
  let y = sprite(160, 160, m => {
    dot(m, 80, 80, 78, "#690a127d");
    dot(m, 80, 76, 73, gradient(m, 4, 0, 136, 135, "#a64e09", "#ffec87", "#d17613", "#fff098"));
    dot(m, 80, 76, 62, "#b1220e");
    dot(m, 80, 76, 58, gradient(m, 32, 10, 85, 140, "#ffef9f", "#d68317", "#fff5b1"));
    label(m, "福", 80, 81, 80, "#991512", kai, 900);
  });
  let g = sprite(300, 418, m => {
    m.beginPath();
    m.roundRect(8, 7, 284, 405, 16);
    m.fillStyle = gradient(m, 0, 0, 300, 420, "#ff7543", "#ea251b", "#7b0112");
    m.fill();
    strokePath(m, "#ffcb65", 4);
    fillRect(m, 18, 17, 264, 385, "#740e17");
    polygon(m, [11, 32, 151, 162, 290, 32, 290, 390, 11, 390], gradient(m, 0, 40, 300, 300, "#ed3d23", "#ff5b2a", "#d51e16", "#bb0916"), "#ffb336", 2);
    for (let S = 0; S < 10; S++) for (let f = -1; f < 6; f++) {
      m.beginPath();
      m.arc(32 + f * 46 + S % 2 * 23, 215 + S * 19, 23, PI, TAU);
      strokePath(m, "#ffe98f38", 2);
    }
    polygon(m, [10, 367, 150, 266, 290, 367, 290, 402, 10, 402], gradient(m, 10, 300, 290, 404, "#ea3e1b", "#c11b17", "#931017"), "\
#f9ac47", 2);
    m.beginPath();
    m.roundRect(19, 18, 262, 381, 10);
    strokePath(m, "#ffdc78b8", 2);
    label(m, "大 吉 大 利", 150, 349, 29, "#ffe18c", kai);
    label(m, "T O O L V E R S E", 150, 376, 12, "#ffd27e");
  });
  function b(m, S, f, o, d, v, z, M) {
    m.save();
    m.translate(S, f);
    m.rotate(d);
    m.scale(o * max(0.08, abs(cos(v))), o);
    m.transform(1, 0.09 * sin(v), 0, 1, 0, 0);
    m.translate(-150, -210);
    fillRect(m, 6, 17, 291, 406, "#40041765");
    m.drawImage(g, 0, 0);
    let R = cos(PI * z);
    m.save();
    m.translate(150, 10);
    m.scale(1, R || 1e-3);
    polygon(m, [-141, 1, 141, 1, 141, 71, 0, 178, -141, 71], gradient(m, 0, 0, 0, 173, "#ff633a", "#ec2718", "#a40c10"), "#ffe293", 3);
    polygon(m, [-127, 13, 127, 13, 127, 62, 0, 161, -127, 62], "#88151\
01a", "#ffe87d8a", 2);
    m.restore();
    if (z < 0.34) {
      let T = 1 - smoothStep(0, 0.34, z);
      m.drawImage(y, 150 - 58 * T, 151 - 58 * T - 70 * (1 - T), 116 * T, 116 * T);
    }
    if (M && z > 0) {
      halo(m, 150, 108, 148 * z, "#ffdc57db");
    }
    m.restore();
  }
  let A = sprite(184, 254, m => b(m, 92, 123, 0.582, 0, 0, 0, false));
  return (seconds, progress, ready, elapsed) => {
    ctx.globalAlpha = hasBackdrop ? 0.46 : 1;
    ctx.drawImage(s, 0, 0);
    ctx.globalAlpha = 1;
    for (let x = 0; x < 4; x++) {
      let _ = x % 2 ? 1 : -1,
        V = x < 2,
        O = r * (V ? 118e-5 : 76e-5);
      ctx.save();
      ctx.translate(u + width * (V ? 0.43 : 0.345) * _, -14 + (V ? 0 : r * 0.075));
      ctx.rotate(0.09 * sin(seconds * 1.6 + x));
      ctx.drawImage(p, -65 * O, 0, 130 * O, 212 * O);
      ctx.restore();
    }
    let d = smoothStep(0.345, 0.626, progress),
      v = smoothStep(0.65, 0.775, progress),
      z = smoothStep(0.724, 0.85, progress),
      M = quantity > 1 ? smoothStep(0.81, 0.96, progress) : 0,
      R = ready ? 0 : smoothStep(0.01, 0.37, progress);
    let centerFade = quantity > 1 ? 1 - smoothStep(0.78, 0.87, progress) : 1;
    for (let x = 0; x < 108; x++) {
      let _ = noise(112 + x) * TAU + seconds * 0.27,
        V = (noise(x + 14) + seconds * 0.042 + 0.5 * progress) % 1,
        O = r * (1e-3 + noise(x) * 55e-4);
      ctx.globalAlpha = 0.42 + 0.31 * sin(seconds * 2 + x);
      let Y = (noise(571 + x) * width + sin(_) * 45 + width) % width,
        k = V * height;
      if (x % 6 === 0) {
        sparkle(ctx, Y, k, O * 2.24, "#fff5b2");
      } else {
        ctx.save();
        ctx.translate(Y, k);
        ctx.rotate(_ * 4);
        fillRect(ctx, -O, -O * 0.46, O * 2, O, "#ffd776");
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    for (let x = 0; x < 46; x++) {
      let _ = x / 46,
        V = x * 2.4 + seconds * 0.28 + R * 5.4,
        O = 0.46 + 0.64 * noise(x + 702),
        Y = cos(V) * width * 0.55 * O,
        k = sin(V) * height * 0.57 * O,
        ge = 1 - smoothStep(0.15, 0.39, progress),
        oe = ready ? 0.52 : 1 - d * 0.78;
      if (ready) {
        if (Y = (noise(x + 423) - 0.5) * width, k = ((noise(x + 514) + seconds * 0.062) % 1 - 0.5) * height, abs(Y) < min(r * 0.37, width * 0.28)) continue;
      } else {
        Y = lerp(Y, (noise(x + 451) - 0.5) * width, ge);
        k = lerp(k, ((noise(x + 767) + progress * 3.25) % 1 - 0.5) * height * 1.46, ge);
      }
      let _e = r * (0.026 + _ * _ * 0.106) * (1 + d * 0.43);
      ctx.save();
      ctx.translate(u + Y * (1 + d * 0.37), c + k * (1 + d * 0.35));
      ctx.rotate(sin(x + seconds * 1.6) * 0.54 + (1 - ge) * 0.32);
      ctx.scale(0.23 + 0.77 * abs(cos(x + seconds * 1.74)), 1);
      ctx.globalAlpha = oe * (0.39 + 0.61 * _) * smoothStep(0, 0.07, min(0.5 - abs(Y * (1 + d * 0.37)) / width, 0.5 - abs(k * (1 + d * 0.35)) / height));
      ctx.drawImage(A, -_e / 2, -_e * 0.7, _e, _e * 1.4);
      ctx.restore();
    }
    if (ready || d === 0) return;
    let T = r * 152e-5 * d * (1 - 0.2 * v - 0.1 * z) * (1 - M * 0.61),
      C = c + r * (0.155 * z + 0.03 + 0.05 * v - 0.22 * M);
    ctx.save();
    ctx.translate(u, C);
    ctx.rotate(seconds * 0.2);
    ctx.globalAlpha = d * 0.17 * centerFade;
    for (let x = 0; x < 28; x++) {
      ctx.rotate(TAU / 28);
      let _ = r * (0.59 + 0.14 * sin(x * 45 + seconds));
      polygon(ctx, [0, 0, -0.042 * r, -_, 0.018 * r, -_], gradient(ctx, 0, 0, 0, -_, "#ffe775", "#ffde9300"));
    }
    ctx.restore();
    if (M > 0) {
      let x = min(12, quantity),
        _ = min(width / height <= 1 ? 2 : x === 6 ? 3 : x === 12 ? 4 : 3, x),
        V = Math.ceil(x / _),
        O = min(width * 0.88 / _, r * 0.54),
        Y = min(height * 0.58 / V, O * 1.24),
        cyOff = c + height * 0.03;
      let openBase = elapsed >= 0 ? semi ? elapsed - 340 : elapsed : -1;
      for (let k = 0; k < x; k++) {
        let ge = (k % _ - (_ - 1) * 0.5) * O,
          oe = (floor(k / _) - (V - 1) * 0.5) * Y;
        let openAmt = openBase >= 0 ? smoothStep(0, 360, openBase - k * 22) : 0;
        ctx.save();
        ctx.globalAlpha = M;
        b(ctx, u + ge * M, cyOff + oe * M, min(O / 345, Y / 470) * M, 0.03 * sin(k + seconds), 0, openAmt, true);
        ctx.restore();
      }
    }
    if (centerFade > 0.01) {
      ctx.save();
      ctx.globalAlpha = centerFade;
      b(ctx, u, C, T, 0.46 * (1 - d) + sin(seconds * 2) * 0.028, (1 - d) * PI * 2, v, true);
      if (z > 0) {
        let x = C - z * r * 0.39;
        halo(ctx, u, x, r * 0.36, "#ffd36587");
        paint(ctx, r * 0.43 * z, u, x, (1 - z) * 1.6, centerFade);
        for (let _ = 0; _ < 18; _++) {
          let V = _ * 2.1 + seconds * 0.3;
          sparkle(ctx, u + r * 0.215 * cos(V), x + r * 0.22 * sin(V), r * 0.011 * z, "#ffffb6");
        }
      }
      ctx.restore();
    }
  };
}
const festivalScenes = {
  J: constellation,
  I: pixelRace,
  M: redEnvelopes
};
export { festivalScenes };
