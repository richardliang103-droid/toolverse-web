// Cache a bounded texture per scene. Never recompress or mutate the host's image.
export function prizeTexture(image) {
    let texture;
    return function paint(c, size, x = 0, y = 0, tilt = 0, alpha = 1) {
        if (!image?.naturalWidth || !image.naturalHeight || size < 1 || alpha <= 0) return false;
        if (!texture) {
            texture = document.createElement('canvas');
            const ratio = Math.min(1, 768 / Math.max(image.naturalWidth, image.naturalHeight));
            texture.width = Math.max(1, Math.round(image.naturalWidth * ratio));
            texture.height = Math.max(1, Math.round(image.naturalHeight * ratio));
            texture.dataset.texture = 'prize';
            const q = texture.getContext('2d');
            if (!q) { texture = null; return false; }
            q.drawImage(image, 0, 0, texture.width, texture.height);
        }
        const scale = size / Math.max(texture.width, texture.height);
        const w = texture.width * scale, h = texture.height * scale;
        c.save();
        c.globalAlpha *= alpha;
        c.translate(x, y);
        c.transform(Math.cos(tilt), .12 * Math.sin(tilt), 0, 1, 0, 0);
        c.beginPath(); c.roundRect(-w/2, -h/2, w, h, Math.min(w,h) * .06); c.clip();
        c.drawImage(texture, -w/2, -h/2, w, h);
        c.restore();
        return true;
    };
}

const {sin, PI, min, max} = Math;
function rise(m, a, b) {
    const p = min(1, max(0, (m-a)/(b-a)));
    return p*p*(3-2*p);
}

// The same presentation clock drives the seals, including hold and release.
export function emerge(c, paint, theme, radius, m, t) {
    const start = {D:.815,E:.73,F:.72,G:.815}[theme];
    if (m <= start) return;
    const p = rise(m,start,theme === 'G' ? .97 : .96);
    const r = radius;
    c.save();
    if (theme === 'D') {
        const k = Math.ceil(p * 10) / 10;
        c.imageSmoothingEnabled = false;
        paint(c, r * .82 * k, 0, -r * (.04 + k * .15 + .12 * sin(k * PI)), .32 * (1-k));
    } else if (theme === 'E') {
        const fly = p * p;
        paint(c, r * (fly * 1.28 + .05), 0, -.09*r*sin(p*PI), (1-p)*1.45, min(1,4*p));
    } else if (theme === 'F') {
        const lift = rise(m, .74, .94);
        const shade = c.createRadialGradient(0,0,0,0,0,r*.72);
        shade.addColorStop(0,`rgba(16,20,32,${lift*.68})`);
        shade.addColorStop(1,'rgba(16,20,32,0)');
        c.fillStyle = shade;
        c.fillRect(-r,-r,2*r,2*r);
        paint(c, r * (.25 + .83 * lift), r * .14 * (1-lift), r * (.09-.17*lift), -.78*(1-lift)+.07*sin(t*3), p);
    } else if (theme === 'G') {
        // Turn the sealed center row into a foil-backed prize tile.
        c.scale(max(.01,sin(p*PI/2)), .42+.58*p);
        c.globalAlpha *= min(1,p*5);
        c.beginPath(); c.roundRect(-r*.66,-r*.56,1.32*r,1.12*r,r*.06);
        c.fillStyle='#092d2b';c.fill();c.lineWidth=2;c.strokeStyle='#fff0ad';c.stroke();
        paint(c,r*.94,0,0,.18*(1-p));
    }
    c.restore();
}
