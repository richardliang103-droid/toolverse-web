import { festivalScenes } from "./festival-scenes.js";
import { drawMadoMechaScene } from "./theme-h-mado-mecha.js";
import { exitMs } from "../../../../lib/event-lottery-motion.js";
import { makePrizeEffect, effectFrame } from "./prize-effects.js";

import { prizeTexture, emerge } from "./prize-art.js";

// Presentation only: sampled name textures never participate in winner selection.
export function mountTheme(canvas, backdrop, theme, pool, startedAt, readyAt, waiting, count, semi, winnerName = "") {
    const mode = semi ? "semi" : "auto";
    const rmp = (x, a, b) => sm((x - a) / (b - a));
    const ctx = canvas.getContext('2d'), bg = backdrop.getContext('2d');
    if (!ctx || !bg || !ctx.roundRect)
        return null;
    let W = 0, H = 0, X = 0, Y = 0, R = 0, tier = 1, spin = 0, raf = 0, last = -100, slow = 0;
    const effect = makePrizeEffect(theme, pool);
    const stage = canvas.closest('.event-lottery-stage');
    const image = stage?.querySelector('.cinema-art img');
    const paint = prizeTexture(image);
    const buildScene = festivalScenes[theme];
    const mecha = theme === 'H';
    let scene;
    const points = [], names = [];
    const { sin, cos, PI, min, max, sqrt, abs, round, floor } = Math, TAU = 2 * PI, clamp = v => max(0, min(v, 1)), mix = (a, b, p) => a + (b - a) * p, sm = v => (v = clamp(v), v * v * (3 - 2 * v)), pad = v => String(v).padStart(3, '0');
    function sprite(w, h, fn) { let c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); return c; }
    function gradient(g, ...colors) { colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v)); return g; }
    function ellipse(c, x, y, a, b, fill, stroke, l = 1, ang = 0) { c.beginPath(); c.ellipse(x, y, a, b, ang, 0, TAU); if (fill) {
        c.fillStyle = fill;
        c.fill();
    } if (stroke) {
        c.strokeStyle = stroke;
        c.lineWidth = l;
        c.stroke();
    } }
    function stroke(c, col, w, ...coords) { c.beginPath(); for (let i = 0; i < coords.length; i += 2)
        c.lineTo(coords[i], coords[i + 1]); c.lineWidth = w; c.strokeStyle = col; c.stroke(); }
    function glow(c, x, y, r, color) { c.fillStyle = gradient(c.createRadialGradient(x, y, 0, x, y, r), color, color.slice(0, 7) + '00'); c.fillRect(x - r, y - r, 2 * r, 2 * r); }
    function glint(c, x, y, r, color) { glow(c, x, y, r * 1.8, color + '46'); c.fillStyle = '#fffcf3'; c.beginPath(); for (let i = 0; i < 8; i++) {
        let a = i * PI / 4, d = i % 2 ? r * .12 : r;
        c.lineTo(x + cos(a) * d, y + sin(a) * d);
    } c.fill(); }
    let seed = 701;
    function rand() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
    if (theme === 'A') {
        for (let j = -8; j <= 8; j++) {
            const lat = j * .18, n = round(18 * cos(lat));
            for (let i = 0; i < n; i++) {
                let k = names.length;
                names.push({ name: pool.length ? pool[pool.length <= 200 ? k % pool.length : floor(k * pool.length / 200)] : "幸運星", num: pad(k + 1) });
                points.push({ lat, lon: (i + .28 * (j % 2)) * TAU / n, k });
            }
        }
    }
    const stars = Array.from({ length: 860 }, () => [rand(), rand(), rand(), rand()]);
    function decor() {
        seed = 2028;
        let c = bg;
        c.clearRect(0, 0, W, H);
        c.save();
        let gold = ['B', 'F'].includes(theme), sky = ['A', 'E'].includes(theme), tone = { A: '#72eaff', B: '#ffcd7a', C: '#86caff', D: '#ffda4d', E: '#9ad8ff', F: '#ffd27d', G: '#7effcc' }[theme];
        if (theme === 'D') {
            glow(c, X, Y, 1.78 * R, '#7b3b9888');
            glow(c, W * .16, H * .49, H * .56, '#5c286d66');
            c.fillStyle = '#ffffff10';
            for (let i = 0; i < 5; i++) {
                let y = round(Y + R * (.9 + i * .15));
                c.fillRect(round(X - R * (1.35 - i * .14)), y, round(R * 2 * (1.35 - i * .14)), 2);
            }
            for (let [u, v, p, q] of stars.slice(0, 170)) {
                let x = round(W * u / 3) * 3, y = round(H * v / 3) * 3;
                if (q < .06) {
                    c.fillStyle = q < .03 ? '#ffda4d99' : '#96f6ef88';
                    c.fillRect(x - 3, y, 9, 3);
                    c.fillRect(x, y - 3, 3, 9);
                }
                else {
                    c.fillStyle = p > .65 ? '#fff0c288' : '#d9b8ff3d';
                    c.fillRect(x, y, 3, 3);
                }
            }
            c.restore();
            return;
        }
        if (theme === 'G') {
            glow(c, X, Y, 1.95 * R, '#056b598a');
            glow(c, W * .16, H * .49, H * .58, '#06544666');
            for (let i of [-1, 1]) {
                c.save();
                c.translate(X + R * i * 1.12, -.08 * H);
                c.rotate(i * .42);
                c.fillStyle = gradient(c.createLinearGradient(0, 0, 0, H), '#65ffca34', '#138d7512', '#00000000');
                c.beginPath();
                c.moveTo(-6, 0);
                c.lineTo(-.4 * R, H);
                c.lineTo(.4 * R, H);
                c.lineTo(6, 0);
                c.fill();
                c.restore();
            }
            for (let i = 0; i < 4; i++)
                ellipse(c, X, Y + R * .95, R * (1.15 + i * .26), R * (.12 + i * .038), null, '#6effcb' + (i ? '16' : '3c'), 1);
            for (let [u, v, p, q] of stars.slice(0, 220)) {
                let x = W * u, y = H * v;
                c.globalAlpha = .22 + p * .58;
                if (q < .018)
                    glint(c, x, y, 2 + p * 4, tone);
                else {
                    c.fillStyle = q < .3 ? tone : '#e6fff7';
                    c.fillRect(x, y, 1 + p * 1.4, 1 + p * 1.4);
                }
            }
            c.restore();
            return;
        }
        if (theme === 'H') {
            glow(c, X, Y + R * .2, R * 2.2, '#173c6d88');
            glow(c, W * .18, H * .52, H * .56, '#1b385c50');
            const floor = Y + R * .78;
            const floorGradient = c.createLinearGradient(0, floor - 40, 0, H);
            floorGradient.addColorStop(0, '#00000000');
            floorGradient.addColorStop(.45, '#1b304455');
            floorGradient.addColorStop(1, '#050b13cc');
            c.fillStyle = floorGradient;
            c.fillRect(0, floor - 40, W, H - floor + 40);
            c.strokeStyle = '#5cebff1c'; c.lineWidth = 1;
            for (let i = 0; i < 8; i++) {
                const y = floor + i * R * .12;
                c.beginPath(); c.moveTo(W * .08 + i * 7, y); c.lineTo(W * .92 - i * 7, y); c.stroke();
            }
            for (let [u, v, p, q] of stars.slice(0, 240)) {
                c.globalAlpha = .18 + p * .42;
                c.fillStyle = q < .35 ? '#ffd466' : q < .7 ? '#5cebff' : '#edf4fb';
                c.fillRect(W * u, H * v, .7 + p * 1.4, .7 + p * 1.4);
            }
            c.restore();
            return;
        }
        glow(c, X, Y, R * 2.22, theme === 'E' ? '#1b2e88aa' : sky ? '#143d70' : theme === 'F' ? '#5c432480' : gold ? '#693f2088' : '#3164a7');
        glow(c, W * .15, H * .49, H * .61, theme === 'E' ? '#1b357c70' : sky ? '#10457875' : gold ? '#94603438' : '#6451b670');
        if (sky) {
            for (let i = 0; i < 78; i++) {
                let a = rand() * TAU, d = R * (.72 + rand() * 1.08);
                glow(c, X + d * cos(a), Y + d * sin(a) * .74 - .32 * d * cos(a), R * (.17 + rand() * .55), theme === 'E' ? (i % 3 === 0 ? '#6a3de814' : i % 2 ? '#2277e514' : '#3c54f014') : (i % 2 ? '#258ed710' : '#465bf512'));
            }
        }
        else {
            for (let i of [-1, 1]) {
                c.save();
                c.translate(X + R * i * 1.04, -.1 * H);
                c.rotate(i * .48);
                let g = gradient(c.createLinearGradient(0, 0, 0, H), tone + '57', tone + '15', tone + '00');
                c.fillStyle = g;
                c.beginPath();
                c.moveTo(-8, 0);
                c.lineTo(-.45 * R, H);
                c.lineTo(.45 * R, H);
                c.lineTo(8, 0);
                c.fill();
                c.restore();
            }
            for (let i = 0; i < 6; i++)
                ellipse(c, X, Y + R * .92, R * (1.12 + i * .245), R * (.13 + i * .041), null, tone + (i ? '19' : '50'), 1);
            for (let i = 0; i < 50; i++) {
                let u = i / 50 * TAU;
                ellipse(c, X + cos(u) * R * 1.2, Y + R * (.92 + .15 * sin(u)), 1.5, 1, tone + 'a8');
            }
        }
        for (let [a, b, p, q] of stars) {
            if (!sky && q > .45)
                continue;
            c.globalAlpha = .26 + p * .69;
            let x = W * a, y = H * b;
            if (q < .015)
                glint(c, x, y, 2 + p * 5, tone);
            else {
                c.fillStyle = q < .18 ? tone : theme === 'E' && q < .3 ? '#c8b6ff' : '#ffffff';
                c.fillRect(x, y, p * p * 1.6 + .35, p * p * 1.6 + .35);
            }
        }
        c.restore();
    }
    const tiles = names.map(({ name, num }, k) => sprite(204, 100, c => { let v = k % 7; let a = v === 0 ? '#eca660' : v < 4 ? '#58efff' : '#83b5ff', b = v === 0 ? '#58361d' : v < 4 ? '#064460' : '#152c62'; c.beginPath(); c.roundRect(2, 2, 200, 96, 10); c.fillStyle = gradient(c.createLinearGradient(0, 0, 180, 100), a + '98', b + 'f5', b + 'ec'); c.fill(); c.strokeStyle = a; c.lineWidth = 2; c.stroke(); stroke(c, '#ffffff', 4, 5, 23, 5, 7, 35, 7); c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 44px sans-serif'; c.fillText(name, 102, 64, 186); c.font = '14px monospace'; c.fillStyle = a; c.fillText('•  ' + num + '  •', 102, 88); }));
    function xyz(x, y, z, tilt, bank) { let j = y * cos(tilt) - z * sin(tilt); return [x * cos(bank) - j * sin(bank), j * cos(bank) + x * sin(bank), z * cos(tilt) + y * sin(tilt)]; }
    function orbit(c, t, r, ang, half, boost = 0) { c.save(); c.rotate(ang); c.beginPath(); c.ellipse(0, 0, r, r * .325, 0, PI * half, PI * (half + 1)); c.strokeStyle = half ? '#599fe055' : boost > .1 ? '#aef8ffbd' : '#82e8ff75'; c.lineWidth = .85 + boost * .9; c.stroke(); let a = (t % TAU + TAU) % TAU; if (floor(a / PI) === half)
        glint(c, r * cos(a), .325 * r * sin(a), r * (.027 + .014 * boost), '#77f8ff'); c.restore(); }
    function scanRing(c, r, lat, tilt, bank, front, amp, t) { if (amp <= .01)
        return; let cl = cos(lat), sl = sin(lat); c.save(); c.beginPath(); let open = false; for (let i = 0; i <= 44; i++) {
        let h = i / 44 * TAU, [x, y, z] = xyz(sin(h) * cl, sl, cos(h) * cl, tilt, bank), vis = front ? z >= -.02 : z <= .02;
        if (vis) {
            let s = 3.9 / (3.9 - z) * r * 1.035;
            if (open) c.lineTo(x * s, y * s);
            else c.moveTo(x * s, y * s);
            open = true;
        }
        else
            open = false;
    } c.strokeStyle = front ? `rgba(156,252,255,${(.78 * amp).toFixed(3)})` : `rgba(92,214,255,${(.24 * amp).toFixed(3)})`; c.lineWidth = front ? 2.3 : 1.1; c.stroke(); if (front) {
        let h = t * 2.6, [x, y, z] = xyz(sin(h) * cl, sl, cos(h) * cl, tilt, bank);
        if (z > 0) {
            let s = 3.9 / (3.9 - z) * r * 1.035;
            glint(c, x * s, y * s, r * .042 * amp, '#9efcff');
        }
    } c.restore(); }
    function globe(c, t, p, lock) {
        let a = spin + t * .145 + p * TAU * 1.7, tilt = .105 * sin(t * .5) + .1, bank = -.19 + .12 * sin(t * .29) + .32 * p;
        let r = R * (.96 + .05 * sin(p * PI) - .47 * lock), o1 = t * .33 + p * 3.4 + lock * 3.1, o2 = 2 - t * .45 - p * 4.1 - lock * 3.6, r1 = R * mix(1.44, .53, lock), r2 = R * mix(1.2, .43, lock), scanAmp = p > 0 ? sin(PI * clamp((p - .05) / .9)) * (1 - lock * .7) : 0, scanLat = 1.14 * sin(p * PI * 3.15 - .45);
        c.save();
        orbit(c, o1, r1, -.41, 1, lock);
        orbit(c, o2, r2, .34, 1, lock);
        glow(c, 0, 0, r * 1.22, '#189dc080');
        ellipse(c, 0, 0, r * 1.03, r * 1.03, gradient(c.createRadialGradient(0, 0, r * .1, 0, 0, r * 1.04), '#02193244', '#03193388', '#327dda50'), '#73d9ff60');
        scanRing(c, r, scanLat, tilt, bank, false, scanAmp, t);
        let arr = points.map(({ lat, lon, k }) => { let h = lon + a, cl = cos(lat), sl = sin(lat), ch = cos(h), sh = sin(h); let n = xyz(sh * cl, sl, ch * cl, tilt, bank), u = xyz(ch, 0, -sh, tilt, bank), v = xyz(-sh * sl, cl, -ch * sl, tilt, bank); return { n, u, v, k, lat }; }).sort((l, m) => l.n[2] - m.n[2]);
        for (let { n: [x, y, z], u, v, k, lat } of arr) {
            if (z < .05 && (tier === 0 || z > -.23))
                continue;
            let hit = z > 0 && scanAmp > .01 ? max(0, 1 - abs(lat - scanLat) / .26) * scanAmp : 0, s = 3.9 / (3.9 - z), boost = 1 + .16 * hit, w = r * s * .316 * boost, h = r * s * .156 * boost, fac = s / 3.9;
            c.save();
            c.globalAlpha *= z < 0 ? .105 : min(1, .33 + .67 * z + .35 * hit);
            c.transform(u[0] + x * u[2] * fac, u[1] + y * u[2] * fac, v[0] + x * v[2] * fac, v[1] + y * v[2] * fac, x * r * s, y * r * s);
            c.drawImage(tiles[k], -w / 2, -h / 2, w, h);
            if (hit > .22) {
                c.fillStyle = `rgba(182,253,255,${(hit * .44).toFixed(3)})`;
                c.beginPath();
                c.roundRect(-w / 2, -h / 2, w, h, 5);
                c.fill();
            }
            c.restore();
        }
        // A: open the center of the sampled name sphere for the actual prize.
        if (lock < 1) {
            glow(c, 0, 0, r*.76, '#042543ef');
            paint(c,r*.84,0,-r*.02,.32*sin(t*1.5),1-lock);
        }
        scanRing(c, r, scanLat, tilt, bank, true, scanAmp, t);
        orbit(c, o1, r1, -.41, 0, lock);
        orbit(c, o2, r2, .34, 0, lock);
        c.restore();
    }
    const foil = theme !== 'B' ? null : sprite(440, 660, c => {
        c.translate(220, 330);
        let g = gradient(c.createLinearGradient(-200, -320, 201, 305), '#89531d', '#fff3b3', '#a05f22', '#ffde85', '#fdf7ce', '#a76925');
        c.beginPath();
        c.roundRect(-217, -327, 434, 654, 28);
        c.fillStyle = gradient(c.createLinearGradient(0, -320, -190, 310), '#44372b', '#131318', '#26211f', '#100f14');
        c.fill();
        c.strokeStyle = g;
        c.lineWidth = 6;
        c.stroke();
        c.lineWidth = 2;
        for (let d of [14, 22, 36]) {
            c.beginPath();
            c.roundRect(-217 + d, -327 + d, 434 - 2 * d, 14 + 327 * 2 - 14 - 2 * d, 24);
            c.stroke();
        }
        c.save();
        c.globalAlpha = .48;
        c.lineWidth = 1;
        for (let j = 0; j < 56; j++) {
            c.beginPath();
            for (let i = 0; i <= 160; i++) {
                let a = i / 160 * TAU, r = 108 + j + 16 * sin(a * 8 + j * .13);
                c.lineTo(cos(a) * r, sin(a) * r * 1.45);
            }
            c.stroke();
        }
        c.restore();
        for (let d of [1, -1]) {
            c.save();
            c.scale(d, d);
            for (let i = 0; i < 5; i++) {
                let a = 15 * i;
                stroke(c, g, 2, -176, -210 + a, -102, -286 + a, 102, -286 + a, 176, -210 + a);
            }
            c.restore();
        }
        for (let i = 0; i < 48; i++) {
            c.rotate(TAU / 48);
            stroke(c, g, i % 4 === 0 ? 3 : 1, 0, 86, 0, i % 4 === 0 ? 143 : 124);
        }
        ellipse(c, 0, 0, 84, 84, '#1b1817', g, 3);
        ellipse(c, 0, 0, 70, 70, null, g, 1.5);
        c.beginPath();
        for (let i = 0; i < 16; i++) {
            let a = i * PI / 8, r = i % 2 ? 17 : i % 4 ? 46 : 74;
            c.lineTo(cos(a) * r, sin(a) * r);
        }
        c.fillStyle = g;
        c.fill();
        ellipse(c, 0, 0, 12, 12, '#281c0a');
        for (let d of [-1, 1]) {
            c.save();
            c.scale(d, d);
            c.fillStyle = '#ffdf9b';
            c.font = 'bold 16px monospace';
            c.textAlign = 'center';
            c.fillText('T O O L V E R S E', 0, 273);
            c.restore();
        }
    });
    function deck(c, t, p) {
        // Bound the complete fan, including tilted corners and 10% camera zoom.
        const room = min(W - X, X - (X > W * .6 ? W * .36 : 0));
        const unit = min(R, room / 2.27, H * .305);
        let a = spin + .18 * sin(.95 * t), gather = rmp(p, 0, .11), cutEnv = rmp(p, .08, .16) * (1 - rmp(p, .43, .51)), cutPhase = clamp((p - .08) / .4), cutWave = sin(cutPhase * TAU * 2), fanEnv = rmp(p, .47, .6) * (1 - rmp(p, .85, .97)), sweep = mix(-5.3, 5.3, rmp(p, .56, .84)), fold = rmp(p, .85, .99), arr = [];
        for (let i = -4; i <= 4; i++) {
            let par = i % 2 ? 1 : -1, ix = i * .248, iy = i * i * .019 - .09 + .035 * sin(t * 1.5 + i), iz = -abs(i) * .21, irot = i * .155 + a * .13;
            let hit = fanEnv > 0 ? fanEnv * max(0, 1 - abs(i - sweep) / 1.35) : 0;
            let sx = par * .74 * cutWave * cutEnv + i * .315 * fanEnv, sy = (-.11 * abs(cutWave) + i * .011) * cutEnv + (i * i * .026 - .15 - .085 * hit) * fanEnv, sz = (par * .34 * cos(cutPhase * TAU * 2) - abs(i) * .03) * cutEnv + (-abs(i) * .13 + .22 + .16 * hit) * fanEnv, srot = (par * .14 * cutWave + i * .025) * cutEnv + i * .195 * fanEnv;
            let x = mix(ix, sx * (1 - fold), gather), y = mix(iy, sy * (1 - fold), gather), z = mix(iz, mix(sz, .32, fold), gather), rot = mix(irot, srot * (1 - fold), gather), az = .22 * sin(i * .7 + t * .5) * (1 - gather) + .52 * cutWave * par * cutEnv + .28 * hit;
            arr.push({ x, y, z, i, rot, az, hit });
        }
        arr.sort((l, m) => l.z - m.z);
        for (let { x, y, z, i, rot, az, hit } of arr) {
            let s = 3 / (3 - z), w = unit * .86 * s * (1 + .045 * hit), h = 1.5 * w;
            c.save();
            c.translate(x * unit * s, y * unit * s);
            c.rotate(rot);
            c.transform(max(.04, abs(cos(az))), .08 * sin(az), .028 * sin(az), 1, 0, 0);
            if (hit > .12)
                glow(c, 0, 0, w * .88, `#ffcf6b${round(hit * 120).toString(16).padStart(2, '0')}`);
            c.drawImage(foil, -w / 2, -h / 2, w, h);
            let pos = (.5 + .68 * sin(t * .9 + i * 1.33)) * w - w / 2;
            c.beginPath();
            c.roundRect(-.49 * w, -.49 * h, w * .98, h * .98, .05 * w);
            c.clip();
            c.fillStyle = gradient(c.createLinearGradient(pos - .36 * w, -.1 * w, pos + .36 * w, .1 * w), '#ffde8400', hit > .05 ? '#fff6d67a' : '#fff4cf2d', '#ffde8400');
            c.fill();
            if (hit > .15) {
                c.fillStyle = `rgba(255,241,190,${(hit * .32).toFixed(3)})`;
                c.fillRect(-w / 2, -h / 2, w, h);
            }
            c.restore();
        }
    }
    const hues = [4, 38, 205, 165, 329, 254];
    function ballTexture(h) { return sprite(180, 180, c => { let f = (l) => `hsl(${h},83%,${l}%)`; ellipse(c, 90, 90, 88, 88, gradient(c.createRadialGradient(58, 40, 0, 87, 90, 91), '#fffcf4', f(70), f(54), f(32), f(21), f(47)), '#fff7', 1); ellipse(c, 88, 87, 54, 54, gradient(c.createLinearGradient(30, 28, 145, 155), '#ffffff', '#fffdf7', '#c5bdba')); ellipse(c, 52, 29, 26, 9, '#ffffff8a', null, 0, -.56); ellipse(c, 147, 132, 24, 4, '#ffffff6a', null, 0, -.84); }); }
    const balls = theme !== 'C' ? [] : hues.map(ballTexture);
    function ball(c, x, y, r, k, rotation, label) { c.save(); c.translate(x, y); c.rotate(rotation); c.drawImage(balls[k % 6], -r, -r, 2 * r, 2 * r); c.fillStyle = '#14203a'; c.textAlign = 'center'; c.font = `900 ${r * (label ? .47 : .7)}px Arial`; if (!label || !paint(c, r*1.1)) c.fillText(label || String(k + 1), -r * .02, r * (label ? .13 : .2)); c.restore(); }
    function machine(c, t, p) {
        let q = sin(PI * p), v = t * 1.05 + p * 11 + spin, metal = gradient(c.createLinearGradient(-200, 0, 200, 0), '#252945', '#9da8bf', '#fff', '#77809a', '#29334f', '#8590a5', '#dee8ee', '#303b5a'), brass = gradient(c.createLinearGradient(-220, 0, 220, 0), '#833c17', '#ffd66b', '#fff6bf', '#ac4e18', '#ffe1a2', '#ae5d1a');
        c.save();
        c.scale(R / 250, R / 250);
        c.translate(-21 + (q > .1 ? 1.35 * q * sin(t * 148) : 0), -42 + (q > .1 ? 1.05 * q * cos(t * 176) : 0));
        c.lineCap = 'round';
        ellipse(c, 0, 282, 243, 31, '#0c122bbb');
        for (let [a, b, h, color] of [[224, 247, 32, metal], [217, 233, 29, '#1b3155'], [206, 212, 32, brass], [199, 188, 35, metal]]) {
            c.fillStyle = color;
            c.fillRect(-a, b, a * 2, h);
            ellipse(c, 0, b + h, a, 23, color);
            ellipse(c, 0, b, a, 23, '#434d68', '#fff6', 2);
        }
        for (let i = -9; i <= 9; i++)
            ellipse(c, 208 * sin(i * .146), 243 + 24 * cos(i * .146), 4, 4, i % 2 ? '#ffe490' : '#fff8e1');
        c.fillStyle = '#142349';
        c.beginPath();
        c.roundRect(-88, 230, 176, 40, 12);
        c.fill();
        c.fillStyle = '#fff5c9';
        c.textAlign = 'center';
        c.font = 'bold 19px monospace';
        // Reserve a 12px inset on both sides, including wide fallback fonts.
        c.fillText('T O O L V E R S E', 0, 256, 152);
        const pipe = new Path2D('M 192 -65 C 296 -70 300 -22 300 45 L 300 124 Q 300 180 210 180');
        for (let [color, w] of [['#bad3ef', 60], ['#405679', 56], ['#90b2db', 45], ['#273354', 34]]) {
            c.strokeStyle = color;
            c.lineWidth = w;
            c.stroke(pipe);
        }
        for (let y of [34, 100]) {
            stroke(c, '#fac76e', 14, 271, y, 329, y);
            stroke(c, '#fff6cc', 4, 276, y, 310, y);
        }
        ellipse(c, 0, 0, 224, 224, gradient(c.createRadialGradient(-60, -50, 20, 0, 0, 225), '#bce8ff18', '#3063a45c', '#bddfff70'), metal, 9);
        ellipse(c, 0, 0, 214, 214, null, '#defaffb0', 2);
        for (let i of [-1, 1]) {
            ellipse(c, i * 220, 0, 23, 40, brass);
            ellipse(c, i * 224, 0, 11, 27, metal);
        }
        if (q > .04) {
            c.save();
            c.beginPath();
            c.arc(0, 0, 210, 0, TAU);
            c.clip();
            for (let j = 0; j < 6; j++) {
                let spread = (j - 2.5) * 34, ph = (t * 3.4 + j * .21) % 1, y0 = 202 - ph * 125, y1 = y0 - 88 - 40 * q;
                c.strokeStyle = `rgba(224,250,255,${(q * (.15 + .22 * sin(PI * ph))).toFixed(3)})`;
                c.lineWidth = 3 + 2 * q;
                c.beginPath();
                c.moveTo(spread * .32, y0);
                c.quadraticCurveTo(spread * 1.18 + 12 * sin(t * 7 + j), (y0 + y1) / 2, spread * .88, y1);
                c.stroke();
            }
            c.restore();
        }
        c.save();
        c.rotate(v * .68);
        for (let i = 0; i < 4; i++) {
            c.rotate(PI / 2);
            stroke(c, '#bbd4e576', 14, 0, 0, 0, 176, 26, 190);
        }
        c.restore();
        ellipse(c, 0, 0, 23, 23, metal);
        let cluster = [];
        for (let i = 0; i < 38; i++) {
            let a = v * (1 + i % 4 * .15) + i * 2.4, u = (i * 1.781 + spin) + p * TAU * (2 + i % 3), z = .72 * sin(u) * cos(a * .63), r = 32 + 6 * z, x = sin(u) * sqrt(1 - z * z) * 172, y = cos(a) * sqrt(max(0, 178 ** 2 - x * x)), b = abs(sin(a * 1.4));
            y = mix(sqrt(max(0, 177 ** 2 - x * x)) * (.92 - b * (.66 + randFixed(i) * .77)), y, q);
            cluster.push({ x, y, z, r, i, a });
        }
        cluster.sort((a, b) => a.z - b.z);
        for (let { x, y, r, i, a } of cluster)
            ball(c, x, y, r, i, a * .73);
        ellipse(c, 0, 0, 220, 220, gradient(c.createRadialGradient(0, 0, 94, 0, 0, 221), '#fff0', '#e4f9ff09', '#e4f9ff38'));
        ellipse(c, -85, -127, 100, 29, '#e8fdff47', null, 0, -.53);
        ellipse(c, 132, -87, 13, 55, '#fff4', null, 0, -.5);
        for (let [start, end, w] of [[3.53, 4.73, 7], [-.2, .75, 4], [2.54, 3.3, 3]]) {
            c.beginPath();
            c.arc(0, 0, 202, start, end);
            c.strokeStyle = '#f5ffff9c';
            c.lineWidth = w;
            c.stroke();
        }
        glint(c, -153, -150, 18, '#daffff');
        c.restore();
    }
    const randFixed = i => (i * 73 % 41) / 41;
    function sealed(c, t, part, leave) {
        c.save();
        let u = part, fade = 1 - sm(leave);
        c.globalAlpha = fade;
        let r = R, angle = t * 1.5;
        glow(c, 0, 0, r * 1.04, '#fff3b835');
        if (theme === 'C') {
            let hold = sm(u / .14), rush = clamp((u - .14) / .42), h = u < .14 ? .055 * hold : .055 + .945 * (rush * rush * (2.2 - 1.2 * rush));
            let ft = clamp((u - .53) / .47), f = 1 - (1 - ft) ** 3, spring = ft === 0 ? 0 : ft < .66 ? sm(ft / .66) * 1.13 : 1 + .13 * cos((ft - .66) / .34 * PI * 1.5) * (1 - (ft - .66) / .34);
            let a = clamp(h / .44), b = clamp((h - .66) / .34), k = 1 - a, j = 1 - b;
            let x = h < .44 ? 192 * k ** 3 + 3 * 296 * k * k * a + 3 * 300 * k * a * a + 300 * a ** 3 : h < .66 ? 300 : 300 * j * j + 600 * j * b + 210 * b * b;
            let y = h < .44 ? -65 * k ** 3 - 210 * k * k * a - 66 * k * a * a + 45 * a ** 3 : h < .66 ? mix(45, 124, (h - .44) / .22) : 124 * j * j + 360 * j * b + 180 * b * b;
            let rattle = u < .14 ? (1 - u / .14) * 1.6 * sin(t * 130) : 0;
            let puff = clamp((u - .50) / .28);
            if (puff > 0 && puff < 1) {
                let nx = 189 * r / 250, ny = 138 * r / 250;
                c.save();
                c.globalAlpha *= 1 - puff;
                ellipse(c, nx - puff * r * .08, ny + puff * r * .04, r * (.06 + .24 * puff), r * (.09 + .3 * puff), null, '#e5fbff', 3 * (1 - puff) + .6);
                for (let m = 0; m < 5; m++) {
                    let pa = 2.2 + m * .36;
                    glow(c, nx + cos(pa) * r * .28 * puff, ny + sin(pa) * r * .22 * puff, r * .09 * (1 - puff * .4), '#dffbff88');
                }
                c.restore();
            }
            let rad = r * mix(.102, .57 * max(.8, spring), f) * (1 + .024 * sin(angle));
            ball(c, mix((x - 21) * r / 250 + rattle, 0, f), mix((y - 42) * r / 250 - rattle, 0, f), rad, 1, h * TAU * 1.65 * (1 - f) + .13 * sin(angle), '?');
        }
        else if (theme === 'B') {
            let w = min(r * (.65 + .44 * sm(part)), W * .75), charge = mode === 'auto' && leave === 0 ? rmp(u, .74, .99) : 0, jx = charge * 2.1 * sin(t * 175), jy = charge * 1.4 * cos(t * 205);
            for (let i = 0; i < (tier === 0 ? 10 : 20); i++) {
                let [sx, sy, sd, sb] = stars[i + 40], life = (sy + t * (.22 + sd * .24)) % 1, ex = ((sx - .5) * 1.45 + .11 * sin(t * 2.4 + i)) * w, ey = (.72 - life * 1.58) * w, ea = sin(PI * life) * sm(u * 1.4);
                c.save();
                c.globalAlpha *= ea * .88;
                c.translate(ex, ey);
                c.rotate(t * (2 + sd * 3) + sb * 6);
                c.fillStyle = i % 3 ? '#ffd97d' : '#fff4c6';
                c.fillRect(-2.5 - sd * 2, -1.2, 5 + sd * 4, 2.4 + sd * 1.5);
                c.restore();
            }
            c.translate(jx, jy);
            c.rotate(.05 * sin(angle) + leave * .2 + charge * .018 * sin(t * 140));
            c.scale(max(.015, abs(cos(leave * PI * .5))), 1);
            if (charge > 0)
                glow(c, 0, 0, w * 1.15, `#ffcf68${round(charge * 115).toString(16).padStart(2, '0')}`);
            c.drawImage(foil, -w / 2, -w * .75, w, w * 1.5);
            // B: foil and artwork flip around the same axis.
            ellipse(c,0,0,w*.39,w*.41,'#18151b','#efc47c',1);
            paint(c,w*.74);
            glint(c, w * .45 * sin(angle), -w * .73, w * (.065 + .03 * charge), '#ffd578');
        }
        else {
            let pulse = clamp(u * 1.55);
            if (pulse < 1) {
                let pr = 1 - (1 - pulse) ** 3;
                c.save();
                c.globalAlpha *= (1 - pulse) * .82;
                ellipse(c, 0, 0, r * (.32 + 1.28 * pr), r * (.32 + 1.28 * pr), null, '#8efaff', 3 - 2 * pulse);
                ellipse(c, 0, 0, r * (.24 + .96 * pr), r * (.24 + .96 * pr), null, '#c6ffff', 1.2);
                c.restore();
            }
            c.scale(.3 + sm(u) * .7, .3 + sm(u) * .7);
            for (let j = 0; j < 3; j++) {
                c.save();
                c.rotate(t * .6 + j * PI / 3);
                ellipse(c, 0, 0, r * .85, r * .33, null, '#82e8ff99', 1.5);
                glint(c, r * .85, 0, r * .036, '#80f7ff');
                c.restore();
            }
            for (let j = 0; j < 4; j++) {
                let a = j * PI / 2 + t * .25;
                stroke(c, '#9efcffaa', 2, cos(a) * r * .47, sin(a) * r * .47, cos(a) * r * .56, sin(a) * r * .56);
            }
            glow(c, 0, 0, r * .61, '#4cf5ffae');
            ellipse(c, 0, 0, r * .51, r * .51, '#092c4b', '#9cfaff', 2);
            c.fillStyle = '#c6ffff';
            c.textAlign = 'center';
            c.font = `bold ${r * .4}px sans-serif`;
            if (!paint(c,r*.81)) c.fillText('?', 0, r * .14);
        }
        c.restore();
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let stillDrawn = false;
    function resize() {
        stillDrawn = false;
        W = canvas.clientWidth;
        H = canvas.clientHeight;
        if (!W || !H)
            return;
        X = W / 2;
        Y = H * (startedAt ? .49 : .385);
        // Reserve the outer orbit/pipe and the full door swing on narrow displays.
        const span = { A:.307, B:.43, C:.347, D:.426, E:.57, F:.424, G:W/H < 1.28 ? .41 : .274 }[theme];
        R = min(W * (span ?? .38), H * (theme === 'C' ? .372 : theme === 'G' ? .455 : .38));
        const ratio = min(tier ? 1.4 : 1, devicePixelRatio || 1, sqrt((tier ? 1450000 : 650000) / W / H));
        for (const c of [ctx, bg]) {
            c.canvas.width = round(W * ratio);
            c.canvas.height = round(H * ratio);
            c.setTransform(ratio, 0, 0, ratio, 0, 0);
        }
        if (buildScene) {
            scene = buildScene({w: W, h: H, c: ctx, paint, img: image, qty: count, name: winnerName,
                wall: stage?.classList.contains('event-lottery-stage-has-image'), semi, seed: startedAt, low: !tier});
        } else {
            if (mecha) {
                X = W * (W/H < 1.25 ? .5 : .67);
                Y = H * (W/H < 1.25 ? .56 : .49);
                R = W/H < 1.25 ? min(W * .36, H * .24) : min(W * .21, H * .36);
            }
            decor();
        }
    }
    function frame(now) {
        raf = requestAnimationFrame(frame);
        if (!W || !H || document.hidden || now - last < (tier ? 30 : 45))
            return;
        if (last > 0 && now - last > 55 && now - last < 250 && tier && ++slow > 10) {
            tier = 0;
            resize();
        }
        last = now;
        const c = ctx, t = reduced.matches ? 0 : now / 1000;
        if (reduced.matches && stillDrawn && (!readyAt || waiting || Date.now() < readyAt)) return;
        stillDrawn = reduced.matches;
        // The prize pedestal needs no machine or name grid behind it.
        if (!startedAt && !scene) return;
        const clock = Date.now();
        const m = readyAt ? clamp((clock - startedAt) / max(1, readyAt - startedAt)) : 0;
        const p = reduced.matches ? 0 : sm(m / .86), u = reduced.matches ? 0 : clamp((m - .635) / .365), z = sm(u);
        c.clearRect(0, 0, W, H);
        c.save();
        const elapsed = readyAt && !waiting && clock >= readyAt ? clock - readyAt : null;
        const view = effect || scene || mecha ? effectFrame(theme, m, elapsed, semi, reduced.matches) : null;
        const leave = view ? view.leave : elapsed === null ? 0 : reduced.matches ? 1 : clamp(elapsed / exitMs(theme, semi));
        canvas.style.opacity = backdrop.style.opacity = String(1 - leave);
        stage?.style.setProperty('--stage-flash', String(view?.flash ?? 0));
        stage?.style.setProperty('--stage-enter', String(theme === 'J' ? rmp(leave, .35, 1) : leave));
        if (scene) {
            if (leave < 1) scene(t, view.progress, !startedAt, elapsed ?? -1);
            c.restore();
            return;
        }
        c.translate(X, Y);
        if (mecha) {
            if (leave < 1) {
                drawMadoMechaScene(c, t, view.progress, leave, reduced.matches, R, tier, pool);
                const portrait = W/H < 1.25;
                paint(c, R * (portrait ? .64 : 1.12), portrait ? 0 : W * -.42, portrait ? H * -.335 : 0,
                    .16 * sin(t * 2), 1 - .6 * rmp(view.progress, .85, .97));
            }
            c.restore();
            return;
        }
        if (effect || leave >= 1) {
            if (effect && view.opacity > 0) {
                effect(c, R, t, view, !tier, W/H, count, startedAt);
                emerge(c, paint, theme, R * view.scale, view.progress, t);
            }
            c.restore();
            return;
        }
        let active = reduced.matches ? 0 : sin(PI * m);
        {
            let n = [28, 70, 150][tier];
            for (let i = 0; i < n; i++) {
                let [x, y, d, b] = stars[i], h = x * TAU + t * .06, w = ((y + t * .025 + active * .21) % 1), r = R * (.64 + w * 1.46);
                c.globalAlpha = clamp(.47 + sin(t * 1.85 + b * 56) * .37);
                let col = theme === 'B' ? '#ffdd90' : theme === 'A' ? '#8adbff' : '#fff6cd';
                stroke(c, col, d * 2 + .42, cos(h) * r, sin(h) * r, cos(h) * (r + 1 + active * d * R * .18), sin(h) * (r + 1 + active * d * R * .18));
            }
            c.globalAlpha = 1;
        }
        c.save();
        c.globalAlpha = 1 - (theme === 'C' ? sm((u - .68) / .32) : z) * .82;
        let zoom = 1 + .1 * active + (theme === 'C' ? .045 * z : 0);
        c.scale(zoom, zoom);
        if (theme === 'A')
            globe(c, t, p, z);
        else if (theme === 'B')
            deck(c, t, p);
        else
            machine(c, t, p);
        c.restore();
        if (u > 0)
            sealed(c, t, u, leave);
        c.restore();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    if (buildScene) image?.addEventListener('load', resize);
    resize();
    if (startedAt || buildScene) frame(performance.now());
    return () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        image?.removeEventListener('load', resize);
        canvas.style.opacity = backdrop.style.opacity = '';
        stage?.style.removeProperty('--stage-flash');
        stage?.style.removeProperty('--stage-enter');
    };
}
