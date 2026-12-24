import { makePrizeEffect, effectFrame } from "./prize-effects.js";

// Presentation only: sampled name textures never participate in winner selection.
export function mountTheme(canvas, backdrop, theme, pool, startedAt, readyAt, waiting, count) {
    const ctx = canvas.getContext('2d'), bg = backdrop.getContext('2d');
    if (!ctx || !bg || !ctx.roundRect)
        return null;
    let W = 0, H = 0, X = 0, Y = 0, R = 0, tier = 1, spin = 0, raf = 0, last = -100, slow = 0;
    const effect = makePrizeEffect(theme, pool);
    const stage = canvas.closest('.event-lottery-stage');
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
        if (effect) {
            const hue = {D:'#714494',E:'#23309d',F:'#466071',G:'#006052'}[theme];
            glow(c,X,Y,R*1.65,hue+'85');
            for (const [u,v,j] of stars.slice(0,130)) {
                c.fillStyle = j>.7 ? '#fff7cf99' : '#dbeafe4a';
                c.fillRect(W*u,H*v,1+j,1+j);
            }
            return;
        }
        c.save();
        let gold = theme === 'B', sky = theme === 'A', tone = gold ? '#ffcd7a' : sky ? '#72eaff' : '#86caff';
        glow(c, X, Y, R * 2.22, sky ? '#143d70' : gold ? '#693f2088' : '#3164a7');
        glow(c, W * .15, H * .49, H * .61, sky ? '#10457875' : gold ? '#94603433' : '#6451b670');
        if (sky) {
            for (let i = 0; i < 74; i++) {
                let a = rand() * TAU, d = R * (.86 + rand() * .9);
                glow(c, X + d * cos(a), Y + d * sin(a) * .74 - .34 * d * cos(a), R * (.17 + rand() * .53), i % 2 ? '#258ed710' : '#465bf512');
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
            if (q < .013)
                glint(c, x, y, 2 + p * 5, tone);
            else {
                c.fillStyle = q < .18 ? tone : '#ffffff';
                c.fillRect(x, y, p * p * 1.6 + .35, p * p * 1.6 + .35);
            }
        }
        c.restore();
    }
    const tiles = names.map(({ name, num }, k) => sprite(204, 100, c => { let v = k % 7; let a = v === 0 ? '#eca660' : v < 4 ? '#58efff' : '#83b5ff', b = v === 0 ? '#58361d' : v < 4 ? '#064460' : '#152c62'; c.beginPath(); c.roundRect(2, 2, 200, 96, 10); c.fillStyle = gradient(c.createLinearGradient(0, 0, 180, 100), a + '98', b + 'f5', b + 'ec'); c.fill(); c.strokeStyle = a; c.lineWidth = 2; c.stroke(); stroke(c, '#ffffff', 4, 5, 23, 5, 7, 35, 7); c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = 'bold 44px sans-serif'; c.fillText(name, 102, 64, 186); c.font = '14px monospace'; c.fillStyle = a; c.fillText('•  ' + num + '  •', 102, 88); }));
    function xyz(x, y, z, tilt, bank) { let j = y * cos(tilt) - z * sin(tilt); return [x * cos(bank) - j * sin(bank), j * cos(bank) + x * sin(bank), z * cos(tilt) + y * sin(tilt)]; }
    function orbit(c, t, r, ang, half) { c.save(); c.rotate(ang); c.beginPath(); c.ellipse(0, 0, r, r * .325, 0, PI * half, PI * (half + 1)); c.strokeStyle = half ? '#599fe055' : '#82e8ff75'; c.lineWidth = .85; c.stroke(); let a = (t % TAU + TAU) % TAU; if (floor(a / PI) === half)
        glint(c, r * cos(a), .325 * r * sin(a), r * .027, '#77f8ff'); c.restore(); }
    function globe(c, t, p, lock) {
        let a = spin + t * .145 + p * TAU * 1.7, tilt = .105 * sin(t * .5) + .1, bank = -.19 + .12 * sin(t * .29) + .32 * p;
        let r = R * (.96 + .05 * sin(p * PI) + .55 * lock);
        c.save();
        orbit(c, t * .33, r * 1.5, -.41, 1);
        orbit(c, 2 - t * .45, r * 1.25, .34, 1);
        glow(c, 0, 0, r * 1.22, '#189dc080');
        ellipse(c, 0, 0, r * 1.03, r * 1.03, gradient(c.createRadialGradient(0, 0, r * .1, 0, 0, r * 1.04), '#02193244', '#03193388', '#327dda50'), '#73d9ff60');
        let arr = points.map(({ lat, lon, k }) => { let h = lon + a, cl = cos(lat), sl = sin(lat), ch = cos(h), sh = sin(h); let n = xyz(sh * cl, sl, ch * cl, tilt, bank), u = xyz(ch, 0, -sh, tilt, bank), v = xyz(-sh * sl, cl, -ch * sl, tilt, bank); return { n, u, v, k }; }).sort((l, m) => l.n[2] - m.n[2]);
        for (let { n: [x, y, z], u, v, k } of arr) {
            if (z < .05 && (tier === 0 || z > -.23))
                continue;
            let s = 3.9 / (3.9 - z), w = r * s * .316, h = r * s * .156, fac = s / 3.9;
            c.save();
            c.globalAlpha = z < 0 ? .105 : .33 + .67 * z;
            c.transform(u[0] + x * u[2] * fac, u[1] + y * u[2] * fac, v[0] + x * v[2] * fac, v[1] + y * v[2] * fac, x * r * s, y * r * s);
            c.drawImage(tiles[k], -w / 2, -h / 2, w, h);
            c.restore();
        }
        orbit(c, t * .33, r * 1.5, -.41, 0);
        orbit(c, 2 - t * .45, r * 1.25, .34, 0);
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
    function deck(c, t, p) { let a = spin + .18 * sin(.95 * t), wave = sin(PI * p), arr = []; for (let i = -4; i <= 4; i++) {
        let theta = i * .66 + p * TAU * 2 + a;
        let x = mix(i * .248, sin(theta) * 1.18, wave), y = mix(i * i * .019 - .09, .25 * cos(theta * 2) + .15 * sin(theta), wave) + .035 * sin(t * 1.5 + i), z = mix(-abs(i) * .21, cos(theta) * .88, wave);
        arr.push({ x, y, z, i, theta });
    } arr.sort((a, b) => a.z - b.z); for (let { x, y, z, i, theta } of arr) {
        let s = 3 / (3 - z), w = R * .86 * s, h = 1.5 * w, rot = mix(i * .155, sin(theta) * .26, wave) + a * .13, az = .25 * sin(theta + t * .5) + wave * theta;
        c.save();
        c.translate(x * R * s, y * R * s);
        c.rotate(rot);
        c.transform(max(.04, abs(cos(az))), .08 * sin(az), .028 * sin(az), 1, 0, 0);
        c.drawImage(foil, -w / 2, -h / 2, w, h);
        let pos = (.5 + .68 * sin(t * .9 + i * 1.33)) * w - w / 2;
        c.beginPath();
        c.roundRect(-.49 * w, -.49 * h, w * .98, h * .98, .05 * w);
        c.clip();
        c.fillStyle = gradient(c.createLinearGradient(pos - .36 * w, -.1 * w, pos + .36 * w, .1 * w), '#ffde8400', '#fff4cf2d', '#ffde8400');
        c.fill();
        c.restore();
    } }
    const hues = [4, 38, 205, 165, 329, 254];
    function ballTexture(h) { return sprite(180, 180, c => { let f = (l) => `hsl(${h},83%,${l}%)`; ellipse(c, 90, 90, 88, 88, gradient(c.createRadialGradient(58, 40, 0, 87, 90, 91), '#fffcf4', f(70), f(54), f(32), f(21), f(47)), '#fff7', 1); ellipse(c, 88, 87, 54, 54, gradient(c.createLinearGradient(30, 28, 145, 155), '#ffffff', '#fffdf7', '#c5bdba')); ellipse(c, 52, 29, 26, 9, '#ffffff8a', null, 0, -.56); ellipse(c, 147, 132, 24, 4, '#ffffff6a', null, 0, -.84); }); }
    const balls = theme !== 'C' ? [] : hues.map(ballTexture);
    function ball(c, x, y, r, k, rotation, label) { c.save(); c.translate(x, y); c.rotate(rotation); c.drawImage(balls[k % 6], -r, -r, 2 * r, 2 * r); c.fillStyle = '#14203a'; c.textAlign = 'center'; c.font = `900 ${r * (label ? .47 : .7)}px Arial`; c.fillText(label || String(k + 1), -r * .02, r * (label ? .13 : .2)); c.restore(); }
    function machine(c, t, p) {
        let q = sin(PI * p), v = t * 1.05 + p * 11 + spin, metal = gradient(c.createLinearGradient(-200, 0, 200, 0), '#252945', '#9da8bf', '#fff', '#77809a', '#29334f', '#8590a5', '#dee8ee', '#303b5a'), brass = gradient(c.createLinearGradient(-220, 0, 220, 0), '#833c17', '#ffd66b', '#fff6bf', '#ac4e18', '#ffe1a2', '#ae5d1a');
        c.save();
        c.scale(R / 250, R / 250);
        c.translate(-21, -42);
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
        c.fillText('T O O L V E R S E', 0, 256);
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
            let h = clamp(u / .68), f = sm((u - .68) / .32), a = clamp(h / .44), b = clamp((h - .66) / .34), k = 1 - a, j = 1 - b, x = h < .44 ? 192 * k ** 3 + 3 * 296 * k * k * a + 3 * 300 * k * a * a + 300 * a ** 3 : h < .66 ? 300 : 300 * j * j + 600 * j * b + 210 * b * b, y = h < .44 ? -65 * k ** 3 - 210 * k * k * a - 66 * k * a * a + 45 * a ** 3 : h < .66 ? mix(45, 124, (h - .44) / .22) : 124 * j * j + 360 * j * b + 180 * b * b;
            ball(c, mix((x - 21) * r / 250, 0, f), mix((y - 42) * r / 250, 0, f), r * mix(.102, .57, f) * (1 + .024 * sin(angle)), 1, h * TAU * 1.5 * (1 - f) + .13 * sin(angle), '?');
        }
        else if (theme === 'B') {
            c.rotate(.05 * sin(angle) + leave * .2);
            c.scale(max(.015, abs(cos(leave * PI * .5))), 1);
            let w = r * (.65 + .44 * sm(part));
            c.drawImage(foil, -w / 2, -w * .75, w, w * 1.5);
            glint(c, w * .45 * sin(angle), -w * .73, w * .065, '#ffd578');
        }
        else {
            c.scale(.3 + sm(u) * .7, .3 + sm(u) * .7);
            for (let j = 0; j < 3; j++) {
                c.save();
                c.rotate(t * .6 + j * PI / 3);
                ellipse(c, 0, 0, r * .85, r * .33, null, '#82e8ff99', 1.5);
                glint(c, r * .85, 0, r * .036, '#80f7ff');
                c.restore();
            }
            glow(c, 0, 0, r * .61, '#4cf5ffae');
            ellipse(c, 0, 0, r * .395, r * .395, '#092c4b', '#9cfaff', 2);
            c.fillStyle = '#c6ffff';
            c.textAlign = 'center';
            c.font = `bold ${r * .4}px sans-serif`;
            c.fillText('?', 0, r * .14);
        }
        c.restore();
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    function resize() {
        W = canvas.clientWidth;
        H = canvas.clientHeight;
        if (!W || !H)
            return;
        X = W / 2;
        Y = H / 2;
        R = min(W * .32, H * (theme === 'C' ? .415 : .389));
        const ratio = min(tier ? 1.4 : 1, devicePixelRatio || 1, sqrt((tier ? 1450000 : 650000) / W / H));
        for (const c of [ctx, bg]) {
            c.canvas.width = round(W * ratio);
            c.canvas.height = round(H * ratio);
            c.setTransform(ratio, 0, 0, ratio, 0, 0);
        }
        decor();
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
        const clock = Date.now();
        const m = readyAt ? clamp((clock - startedAt) / max(1, readyAt - startedAt)) : 0;
        const p = reduced.matches ? 0 : sm(m / .86), u = reduced.matches ? Number(m === 1) : clamp((m - .635) / .365), z = sm(u);
        c.clearRect(0, 0, W, H);
        c.save();
        c.translate(X, Y);
        if (effect) {
            const elapsed = readyAt && !waiting && clock >= readyAt ? clock - readyAt : null;
            const view = effectFrame(theme, m, elapsed, waiting, reduced.matches);
            canvas.style.opacity = backdrop.style.opacity = String(view.opacity);
            stage?.style.setProperty('--stage-flash', String(view.flash));
            stage?.style.setProperty('--stage-enter', String(view.leave));
            if (view.opacity > 0) effect(c, R, t, view, !tier, W/H, count, startedAt);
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
            deck(c, t, p, z);
        else
            machine(c, t, p, z);
        c.restore();
        if (u > 0)
            sealed(c, t, u, 0);
        c.restore();
    }
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    raf = requestAnimationFrame(frame);
    return () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        if (effect) {
            canvas.style.opacity = backdrop.style.opacity = '';
            stage?.style.removeProperty('--stage-flash');
            stage?.style.removeProperty('--stage-enter');
        }
    };
}