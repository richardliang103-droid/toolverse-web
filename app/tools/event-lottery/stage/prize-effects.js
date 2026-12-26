import { exitMs, holdPoints, flashPeaks } from "../../../../lib/event-lottery-motion.js";

// Isolated, silent canvas scenes. The renderer only receives elapsed phase and
// a display sample. None of these paths choose, remove or reorder winners.
const { PI, sin, cos, floor, min, max, round, abs, sqrt } = Math;
const TAU = 2 * PI;
const ramp = (x, a, b) => {
  const v = max(0, min(1, (x - a) / (b - a)));
  return v * v * (3 - 2 * v);
};
function disc(c, x, y, r, fill, edge, width = 1) {
  c.beginPath(); c.arc(x, y, r, 0, TAU);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(); }
}
function box(c, x, y, w, h, r, color) {
  c.fillStyle = color; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
}
function beam(c, x, y, radius, color) {
  const g = c.createRadialGradient(x,y,0,x,y,radius);
  g.addColorStop(0, color); g.addColorStop(1, color.slice(0,7) + '00');
  c.fillStyle = g; c.fillRect(x-radius,y-radius,radius*2,radius*2);
}
function glint(c,x,y,size,col) {
  c.save(); c.translate(x,y); c.fillStyle = col;
  c.beginPath();
  for(let i=0;i<8;i++) {
    const a = i*PI/4, r = i%2 ? size*.125 : size;
    c.lineTo(r*cos(a),r*sin(a));
  }
  c.fill(); c.restore();
}
function metal(c, radius, colors) {
  const g = c.createLinearGradient(-radius,-radius,radius,radius);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
  return g;
}

// D — Draw on an actual low-resolution grid before nearest-neighbour scaling.
function arcade() {
  const surface = document.createElement('canvas');
  surface.width = 152; surface.height = 144;
  const d = surface.getContext('2d');
  const ink='#211637', aubergine='#493168', red='#ec3e53', cherry='#982448',
    orange='#ff9455', cream='#fff0c2', lemon='#ffda4d', ice='#96f6ef';
  const colors=[red,lemon,'#58d6e4','#ac89ff','#63dd83','#ff869d'];
  const rect=(x,y,w,h,col)=>{d.fillStyle=col;d.fillRect(round(x),round(y),w,h);};
  function disk(x,y,r,col) {
    for(let j=-r;j<=r;j++) {
      const w=floor(sqrt(r*r-j*j));
      rect(x-w,y+j,2*w+1,1,col);
    }
  }
  function pxRing(cx,cy,r,col) {
    if(r<2)return;
    let x=r,y=0,err=1-x;
    while(x>=y){
      rect(cx+x,cy+y,1,1,col);rect(cx-x,cy+y,1,1,col);rect(cx+x,cy-y,1,1,col);rect(cx-x,cy-y,1,1,col);
      rect(cx+y,cy+x,1,1,col);rect(cx-y,cy+x,1,1,col);rect(cx+y,cy-x,1,1,col);rect(cx-y,cy-x,1,1,col);
      y++; if(err<0) err+=2*y+1; else { x--; err+=2*(y-x)+1; }
    }
  }
  function pxStar(x,y,s,col) {
    const px=round(x),py=round(y);
    rect(px-s,py,2*s+1,1,col); rect(px,py-s,1,2*s+1,col);
    if(s>=2) rect(px-1,py-1,3,3,cream);
  }
  function capsule(x,y,color,scale=1,gap=0,angle=0) {
    d.save(); d.translate(round(x),round(y)); d.scale(scale,scale); d.rotate(angle);
    for(const sign of [-1,1]) {
      const shift=sign*gap;
      for(let j=0;j<=6;j++) {
        const w=[6,6,6,5,4,3,2][j];
        rect(-w,shift+sign*j,2*w+1,1,ink);
        if(j>0 && j<6)rect(1-w,shift+sign*j,2*w-1,1,sign<0 ? color : j>3 ? '#83a6d9' : cream);
      }
      if(sign<0){rect(-3,shift-4,3,1,'#fff');rect(-4,shift-3,1,2,'#fff');}
    }
    d.restore();
  }
  return (c,t,m)=>{
    const churn=sin(PI*ramp(m,0,.59)), pop=ramp(m,.49,.81), open=ramp(m,.815,.985);
    const thud=pop>0&&pop<.3?round(2.2*sin(pop/.3*PI*2.5)*(1-pop/.3)):0;
    d.clearRect(0,0,152,144); d.save(); d.translate(76,71);
    rect(-51,57,102,6,ink);rect(-57,58,114,3,aubergine);
    d.save();d.translate(round(1.6*churn*sin(m*124)),thud);
    rect(-39,-54,78,107,ink);rect(-42,-49,84,57,ink);
    rect(-38,-49,76,57,'#4281b1');rect(-35,-46,70,54,'#182d59');
    rect(-34,-44,68,15,'#214b72');rect(-33,-43,66,3,'#35638f');
    for(let j=0;j<3;j++) for(let i=0;i<5;i++) {
      const k=j*5+i, a=k*1.73+t*.9+m*25;
      const x=-27+i*13+(j%2)*2+churn*3*sin(a);
      const y=-3-j*12-abs(sin(a))*(2+churn*(29-10*j));
      capsule(x,y,colors[(k*5)%6],1,0,.3*sin(a)+churn*a);
    }
    rect(-34,-43,2,21,ice);rect(-31,-42,5,2,cream);rect(31,-38,2,14,ice);
    for(let j=0;j<10;j++){rect(-23-j,-42+j,4,1,'#cefaff85');rect(24-j,-41+j,2,1,'#cefaff75');}
    rect(-43,-57,86,10,ink);rect(-38,-62,76,7,ink);rect(-32,-65,64,4,ink);
    rect(-40,-55,80,6,red);rect(-35,-59,70,6,red);rect(-30,-62,60,5,orange);
    rect(-28,-61,24,2,cream);rect(-39,-51,78,2,cherry);
    for(let i=-3;i<=3;i++)disk(i*10,-55,2,(i+floor(t*4))%3?lemon:cream);
    rect(-44,4,88,51,ink);rect(-41,7,82,45,cherry);rect(-38,8,76,39,red);
    rect(-42,7,84,5,lemon);rect(-40,8,80,1,cream);rect(-36,14,2,29,orange);
    rect(-46,49,92,10,ink);rect(-43,51,86,5,cherry);rect(-42,51,81,2,orange);
    disk(-16,30,15,ink);disk(-16,30,12,orange);disk(-16,29,11,lemon);disk(-16,29,8,cream);
    const a=-.54+ramp(m,.06,.52)*TAU*1.55;
    for(let j=-9;j<=9;j++)rect(-18+j*cos(a),27+j*sin(a),5,5,ink);
    rect(6,19,27,26,cherry);rect(8,21,23,21,ink);rect(11,24,17,13,aubergine);
    rect(6,39,27,5,orange);rect(6,39,27,2,lemon);
    d.restore();
    if(pop>0){
      const y=32+14*sin(pop*PI*2)*(1-pop)-34*pop;
      const rumble=pop>=.98&&open===0?sin(t*55):0;
      if(pop>.65){
        // Stepped vignette: keep the silhouette of the low-res sprite out of the scene.
        d.save(); d.globalAlpha=ramp(pop,.65,.9);
        for(let r=68;r>=36;r-=8)disk(0,0,r,'#170f322e');
        d.restore();
      }
      if(pop>.9&&open<.45)pxRing(0,round(y),16+floor((t*8)%3),lemon);
      capsule(19*(1-pop)+rumble,y,lemon,1+4*pop,3.8*open,TAU*pop);
      if(open>0){
        const step=floor(open*7)/7, r1=round(7+42*step), r2=round(4+28*max(0,(step-.16)/.84));
        if(open<.92) pxRing(0,-2,r1,lemon);
        if(open>.14&&open<.96) { pxRing(0,-2,r2,ice); pxRing(0,-2,max(2,r2-2),cream); }
        const coreR=round(3+6*sin(min(1,open*1.15)*PI));
        disk(0,-2,coreR+1,lemon); disk(0,-2,coreR,cream);
        const ray=round(8+18*sin(open*PI));
        rect(-ray,-3,ray*2+1,2,'#ffffff'); rect(-1,-2-ray,2,ray*2+1,'#ffffff');
        for(let s=0;s<8;s++){
          const ang=s*PI/4+.32, dist=(s%2?9:13)+(s%2?26:40)*(1-(1-step)**2);
          const sz=open<.88?(s%2?2:3):1;
          pxStar(cos(ang)*dist,-2+sin(ang)*dist*.88,sz,colors[(s+1)%6]);
        }
      }
    }
    for(let k=0;k<14;k++){
      const x=(k%2?1:-1)*(48+(k*7)%21), y=(k*37)%119-58;
      const s=1+round(1.5*(1+sin(t*3+k)));
      rect(x-s,y,2*s+1,1,k%3?lemon:ice);rect(x,y-s,1,2*s+1,cream);
    }
    d.restore();c.imageSmoothingEnabled=false;c.drawImage(surface,-304,-288,608,576);
  };
}

// Smooth transition clock across both auto and semi-auto modes without abrupt white jumps.
export function effectFrame(theme, m, elapsed, semi = false, reduced = false) {
  const leaving = elapsed !== null;
  const span = exitMs(theme, semi);
  const leave = leaving ? (reduced ? 1 : min(1, max(0, elapsed / span))) : 0;
  const holdAt = holdPoints[theme] ?? 1;
  const peak = flashPeaks[theme] ?? 0;
  const start = theme === 'F' ? .88 : theme === 'H' ? .90 : .92;
  const still = {I: .72, J: .65, M: .63}[theme];
  if (still !== undefined) {
    // After release the scene plays its finale before it crossfades to the cards.
    const unlock = {I: 200, J: 420, M: 500}[theme];
    const fade = reduced && leaving ? 1 : ramp(leave, {I: .56, J: .66, M: .64}[theme], .99);
    const progress = reduced ? still : !semi ? m : !leaving ? m * holdAt
      : holdAt + (1 - holdAt) * ramp(elapsed, 0, unlock);
    return { leave: fade, scale: 1, opacity: 1 - fade, flash: 0, progress };
  }
  const progress = reduced ? (theme === 'H' ? .85 : 0) : semi ? (leaving ? holdAt + (1 - holdAt) * ramp(leave, 0, theme === 'H' ? .56 : .58) : m * holdAt) : m;
  const bloom = peak * ramp(m, start, 1);
  const flash = reduced ? 0 : semi ? (leaving ? peak * ramp(leave, 0, theme === 'H' ? .26 : .24) * (1 - leave) : 0) : (leaving ? peak * (1 - leave) : bloom);
  return { leave, scale: 1 + .18 * leave, opacity: 1 - leave, flash, progress };
}

// One bounded translation in CSS pixels, before mapping the 480-unit scene.
function shake(ctx, intensity, t) {
  const angle = t * 193 + 2 * sin(t * 87);
  ctx.translate(intensity * cos(angle), intensity * sin(angle));
}
function flare(c, x, y, width, height, color) {
  c.save(); c.translate(x,y); c.scale(1,height/width);
  beam(c,0,0,width,color); c.restore();
}
function rays(c, n, angle, length, width, color) {
  c.save(); c.rotate(angle); c.fillStyle=color;
  for(let i=0;i<n;i++) {
    const r=length*(.68+.32*sin(31*i+1));
    c.rotate(TAU/n); c.beginPath(); c.moveTo(0,0);
    c.lineTo(r,0); c.lineTo(r*.94,width*(i%3+1)); c.fill();
  }
  c.restore();
}
function atmosphere(c, t, low, color) {
  c.save(); c.globalCompositeOperation='lighter';
  c.globalAlpha=.055; rays(c,19,.07*t,615,22,color);
  for(let i=0;i<(low?32:78);i++) {
    const depth=(i%5+1)/5, y=275-((i*93+t*(9+depth*24))%550);
    const x=490*sin(i*19.23)+11*cos(t*.6+i), size=.6+depth*1.65;
    c.globalAlpha=.35+.24*sin(t*1.8+i*2.4); c.fillStyle=color;
    c.fillRect(x,y,size,size);
    if(i%9===0)beam(c,x,y,9,color+'62');
  }
  c.restore();
}

// E — True 3D Z-perspective starfield tunnel: inhale -> hyperspace -> drift & implode -> supernova.
function tunnelStars() {
  // Independent stable samples: depth, radius and azimuth cannot lock to one spiral.
  let seed=40285;
  const sample=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296;};
  return Array.from({length:520},(_,i)=>{
    const a=TAU*sample(), radius=12+230*sqrt(sample()), layer=i%3;
    return { x:cos(a)*radius, y:sin(a)*radius, z:sample(),
      rate:[.14,.56,1][layer], gain:[.64,.89,1.1][layer],
      color:i%5===0?'#d27dff':i%7===0?'#ff7ebe':i%3?'#67a8ff':'#ccf9ff' };
  });
}
function warp(c,t,m,low,stars) {
  const inhale=ramp(m,0,.18), kick=ramp(m,.16,.27), exit=ramp(m,.66,.79);
  const speed=kick*(1-exit), flight=ramp(m,.16,.79);
  const collapse=ramp(m,.73,.85), nova=ramp(m,.85,.90), wave=ramp(m,.85,1);
  const pull=1-.32*inhale*(1-kick), travel=t*.042+2.75*ramp(m,.17,.78);
  c.save(); c.globalCompositeOperation='lighter';
  beam(c,0,0,365,'#233ab178'); beam(c,0,0,170*(1+.35*speed),'#2258a875');
  c.rotate(-.22+t*.035+flight*.24);

  if(speed>.03) {
    for(let j=0;j<4;j++) {
      const rz=1-((t*.28+travel*1.15+j*.25)%1);
      const rr=48/(.11+rz*.89);
      if(rr<470) {
        c.globalAlpha=speed*.32*sin(PI*rz);
        c.strokeStyle=j%2?'#7ec8ff':'#b68cff'; c.lineWidth=1.1+(1-rz)*2.2;
        c.beginPath(); c.ellipse(0,0,rr,rr*(.82+.18*speed),0,0,TAU); c.stroke();
      }
    }
  }

  const count=low?230:520;
  for(let i=0;i<count;i++) {
    const star=stars[i], u=1-((star.z+travel*star.rate)%1), z=.082+u*.96;
    const sc=.34*pull/z, aspect=.78+.22*speed;
    const x=star.x*sc, y=star.y*sc*aspect;
    const zTail=z+speed*star.rate*(.30+.18*(1-u)), tsc=.34*pull/zTail;
    const tx=star.x*tsc, ty=star.y*tsc*aspect;
    if(abs(tx)>560 || abs(ty)>440) continue;
    const col=star.color, sz=(.5+(1-u)*1.75)*star.gain;
    const fade=ramp(1-u,0,.14)*ramp(u,0,.055)*(1-.45*wave);
    c.globalAlpha=fade*(.32+.68*(1-u));
    if(speed>.018) {
      c.strokeStyle=col; c.lineWidth=max(.55,sz*.88);
      c.beginPath(); c.moveTo(tx,ty); c.lineTo(x,y); c.stroke();
    }
    c.fillStyle=i%6?col:'#ffffff';
    c.fillRect(x-sz*.5,y-sz*.5,sz,sz);
    if(i%43===0 && speed<.55) glint(c,x,y,sz*3.4,'#edffff');
  }

  if(m<.28) {
    const fadeRing=1-kick;
    for(let j=0;j<3;j++) {
      const r=(96+48*j)*(1-.72*inhale)+kick*34;
      c.globalAlpha=(.76-.35*kick)*fadeRing;
      c.strokeStyle=['#cffcff','#7dbdff','#d28aff'][j]; c.lineWidth=1.5;
      const a=t*.55+j*1.3+inhale*1.2;
      c.beginPath(); c.ellipse(0,0,r,r*.54,.09*j,a,a+PI*1.82); c.stroke();
    }
  }
  c.restore();

  const tunnelOpen=speed;
  const core=(27+3.2*sin(t*4)-12*inhale+10*exit)*(1-.92*collapse);
  c.save(); c.globalCompositeOperation='lighter';
  beam(c,0,0,core*(3.6-1.3*tunnelOpen),'#5eb8ffd8');
  beam(c,0,0,max(14,core*(1.25-.4*tunnelOpen)),'#9ceeff');
  if(m>.66 && m<.86) {
    const ringR=(1-collapse)*108+8;
    c.globalAlpha=ramp(m,.66,.74)*(1-nova);
    disc(c,0,0,ringR,null,'#b5f5ff',1.8);
  }
  c.restore();
  if(tunnelOpen<.85) {
    c.save(); c.globalAlpha=(1-tunnelOpen)*(1-nova);
    disc(c,0,0,core*(.34+.28*inhale+.06*sin(t*6)),'#e9feff','#9eeaff',1.4);
    c.restore();
  }

  if(m>=.85) {
    const pulse=1-(1-wave)**3;
    c.save(); c.globalCompositeOperation='lighter';
    c.globalAlpha=1-wave;
    disc(c,0,0,6+pulse*315,null,'#c8faff',4-wave*3);
    disc(c,0,0,5+pulse*278,null,'#7e99ff',2);
    rays(c,37,t*.13,395*nova,3,'#6aa8ff55');
    c.globalAlpha=1;
    beam(c,0,0,18+nova*149+wave*252,'#508bff');
    beam(c,0,0,12+nova*74+wave*188,'#bafaff');
    flare(c,0,0,260+nova*336,12+nova*14,'#68caff');
    flare(c,0,0,320+nova*265,3.7,'#ffffff');
    glint(c,0,0,9+nova*98,'#ffffff'); c.restore();
  }
}

// F — Mechanical stops are flat intervals rather than a continuously drifting dial.
const stops=[.09,.22,.35];
export function vaultPosition(m) {
  const dial=(a,b)=>1-(1-max(0,min(1,(m-a)/(b-a))))**1.45;
  return {
    turn: dial(0,stops[0])*1.24-dial(.12,stops[1])*.87+dial(.25,stops[2])*.51,
    unlock: ramp(m,.38,.52),
    open: .05*ramp(m,.56,.575)+.95*ramp(m,.64,1),
  };
}
function vault(c,t,m) {
  const {turn,unlock,open}=vaultPosition(m);
  const steel=metal(c,229,['#19273a','#b9c9cd','#526781','#26374a','#dae0e0','#4a6377','#122538']);
  const brass=metal(c,145,['#875120','#fff1b9','#bc772d','#fff5bf','#9c5e24']);
  const navy='#101c2a', light='#ffda80';
  beam(c,0,0,336,'#d7a45552');
  box(c,-246,-246,492,492,52,navy); box(c,-239,-239,478,478,46,steel); box(c,-226,-226,452,452,39,'#1a3042');
  disc(c,0,0,230,navy,steel,9); disc(c,0,0,205,'#060b13',brass,9);
  for(let i=0;i<4;i++){
    const x=i%2?204:-204,y=i<2?-204:204;
    disc(c,x,y,10,steel,navy,3);box(c,x-5,y-1,10,2,1,navy);
  }
  const crack=ramp(open,0,.05);
  if(open>0) {
    c.save(); disc(c,0,0,201,'#20130b'); c.clip();
    c.globalAlpha=crack*(.26+.74*open);
    beam(c,0,0,300,'#ff981e'); rays(c,32,t*.32,430,22,'#ffe875ac');
    beam(c,0,0,125+open*129,'#fff1a9'); c.restore();
  }
  // Project the front and rear rims separately. Join their tangents with steel.
  const angle=open*1.36, sx=cos(angle), sy=1+.056*open;
  const dx=-195*(1-sx)-24*sin(angle), edge=43*sin(angle);
  c.save(); c.translate(dx,0); c.scale(1,sy);
  if(edge>0) {
    const side=c.createLinearGradient(0,-197,0,197);
    ['#0f1926','#617389','#263349','#bccad1','#43556c','#172438','#8093a0','#101a2d'].forEach((col,i)=>side.addColorStop(i/7,col));
    c.beginPath(); c.ellipse(edge,0,196*sx,196,0,-PI/2,PI/2);
    c.ellipse(0,0,196*sx,196,0,PI/2,3*PI/2); c.closePath();
    c.fillStyle=side; c.fill(); c.lineWidth=3; c.strokeStyle='#161f2c'; c.stroke();
    for(const z of [.17,.8,.95]) {
      c.beginPath(); c.ellipse(z*edge,0,196*sx,196,0,-PI/2,PI/2);
      c.lineWidth=1.65; c.strokeStyle=z>.9?'#ffeda5':'#13283a'; c.stroke();
    }
  }
  c.scale(sx,1);
  for(let i=0;i<8;i++){
    c.save(); c.rotate(i*PI/4); c.translate(0,-33*unlock);
    box(c,-17,165,34,64,6,navy); box(c,-14,169,28,57,5,steel);
    box(c,-12,211,24,5,1,brass); c.restore();
  }
  disc(c,0,0,196,steel,navy,4); disc(c,0,0,177,navy,brass,4); disc(c,0,0,147,steel,'#53687a',3);
  for(let i=0;i<60;i++) {
    c.save(); c.rotate(i*TAU/60);
    if(i%20===0){
      const dt=m-stops[i/20], lit=dt>=0;
      disc(c,0,-162,12,'#060e1e',steel,2); disc(c,0,-162,7,lit?'#6effbf':light);
      if(lit){
        beam(c,0,-162,23,'#4bffa997');
        c.globalAlpha=1-ramp(dt,0,.046); disc(c,0,-162,9+19*ramp(dt,0,.046),null,'#baffd6',2);
      }
    } else box(c,-1,-169,2,i%5?8:14,0,i%5?'#aac7d4':light);
    c.restore();
  }
  disc(c,0,0,122,'#192c41',navy,8); disc(c,0,0,110,null,brass,2);
  c.save(); c.rotate(turn*TAU);
  for(let i=0;i<6;i++){
    c.rotate(PI/3); box(c,-12,-127,24,105,9,navy); box(c,-8,-122,16,100,7,brass);
    disc(c,0,-114,16,steel,navy,3); disc(c,0,-114,8,brass);
  }
  disc(c,0,0,55,brass,navy,5); disc(c,0,0,38,navy,steel,4);
  box(c,-5,-31,10,28,4,light); disc(c,0,0,12,brass); c.restore(); c.restore();
  for(const y of [-106,106]) { box(c,-221,y-28,43,56,7,steel); box(c,-221,y-7,43,14,3,brass); }
  if(m>=.52 && m<.67) {
    c.save();
    for(let j=0;j<14;j++) {
      const p=min(1,(m-.52)/(.105+j%4*.014)), a=j*TAU/14+.13*sin(92*j), r=198+(54+j%3*24)*p;
      c.globalAlpha=(1-p)**1.3; beam(c,cos(a)*r,sin(a)*r-30*p,15+48*p,'#f1ffffd6');
    }
    c.restore();
  }
  if(open>0) {
    const x=190*(1-ramp(open,.05,.73)), power=ramp(open,.05,.88);
    c.save(); c.globalCompositeOperation='lighter'; c.globalAlpha=crack;
    // Keep the spill off the steel until the final bloom, so the edge stays legible.
    c.save();
    c.beginPath(); c.rect(-640,-520,1280,1040);
    c.moveTo(dx+edge+sx*192,0); c.ellipse(dx+edge,0,192*sx,192*sy,0,0,TAU);
    c.clip('evenodd');
    flare(c,x,0,38+power*198,200+power*66,'#ffc249');
    flare(c,x,0,7+power*136,149,'#fff3b7');
    c.save(); c.translate(x,0); rays(c,22,t*.35,175+power*310,2+power*7,'#ffcf655e'); c.restore();
    if(power>0) {
      c.globalAlpha=power; beam(c,0,0,168+power*92,'#ffbe4c');
      glint(c,0,0,116*power,'#fffef7'); flare(c,0,0,330,9,'#ffffdc');
    }
    c.restore();
    // Rim reflection and the last wash are the only light drawn over the door.
    c.globalAlpha=crack*.7;
    flare(c,dx+edge+196*sx,0,15,119,'#ffd170');
    const bloom=ramp(m,.88,1);
    if(bloom>0){c.globalAlpha=.9*bloom; beam(c,0,0,50+675*bloom,'#fffbe2');}
    c.restore();
  }
}

// G — The scan is decorative. Seed it from the round clock, never from the draw RNG.
function cell(k,cols,rows,n) {
  const row=floor(k/cols);
  return [k%cols-(min(cols,n-row*cols)-1)/2,row-(rows-1)/2];
}
export function scanLights(cols,rows,n,m,count,seed) {
  const wave=ramp(m,.48,.82), tick=floor(60*m-30*m*m);
  const keys=[];
  for(let k=0;k<n;k++) {
    const [x,y]=cell(k,cols,rows,n);
    if(abs(x)<=1+(1-wave)*cols/2 && abs(y)<=1+(1-wave)*rows/2)keys.push(k);
  }
  // The last scanning tick already illuminates the exact tiles that will fly forward.
  if(m>=.795) {
    const weight=k=>{const [x,y]=cell(k,cols,rows,n);return abs(x)+abs(y)*2;};
    return new Set(keys.sort((a,b)=>weight(a)-weight(b)).slice(0,min(3,max(1,count))));
  }
  const lights=new Set();
  let s=sin(seed*.001+tick*8.47)*9973;
  const target=min(keys.length,round((8+tick%5)*(1-wave)+4*wave));
  while(lights.size<target) {
    s=sin(s+17.63)*43758.5453;
    lights.add(keys.splice(floor((s-floor(s))*keys.length),1)[0]);
  }
  return lights;
}
function lightWall(pool) {
  const labels=pool.length ? pool : ['幸運星'];
  const tiles=Array.from({length:min(labels.length,135)},(_,i)=>{
    const el=document.createElement('canvas');el.width=168;el.height=60;
    const q=el.getContext('2d');
    box(q,0,0,168,60,8,'#8cffcb');box(q,2,2,164,56,7,'#093833');
    box(q,6,8,4,42,2,'#68e9bc');
    q.textAlign='center';q.fillStyle='#e7fff7';q.font='bold 36px sans-serif';
    q.fillText(labels[floor(i*labels.length/min(135,labels.length))],87,41,139);
    return el;
  });
  return (c,t,m,low,aspect,count,seed)=>{
    const narrow=aspect<1.28;
    const cols=min(narrow?5:low?7:9,Math.ceil(sqrt(tiles.length*(narrow?.63:1.5))));
    const rows=min(narrow?9:7,Math.ceil(tiles.length/cols)), n=min(tiles.length,cols*rows);
    const pitch=min(narrow?98:158,(narrow?490:843)/cols, (narrow?530:858)/(1.8*min(3,n,count)));
    const spacing=min(382/rows,pitch*.47), w=pitch*.9, h=min(spacing*.85,pitch*.35);
    const wave=ramp(m,.48,.82), lock=ramp(m,.82,.956), seal=ramp(m,.715,.81);
    const hot=scanLights(cols,rows,n,m||.01,count,m?seed:floor(t*1.8)*1000), locked=m>=.82;
    const targets=[...hot].sort((a,b)=>cell(a,cols,rows,n)[0]-cell(b,cols,rows,n)[0]);
    const scan=ramp(m,.84,.986);
    for(let k=0;k<n;k++) {
      const [x,y]=cell(k,cols,rows,n), selected=hot.has(k), gold=locked&&selected;
      const dist=max(abs(x)/max(1,(cols-1)/2),abs(y)/max(1,(rows-1)/2));
      const fade=1-ramp(wave,1-dist*.78,1.16-dist*.78);
      if(!selected && (fade===0 || locked))continue;
      const a=x/cols*1.52, depth=1-.24*(1-cos(a));
      const u=pitch*cols/1.52*sin(a), v=y*spacing*depth+5*cos(a*3+t*.52);
      const slot=targets.indexOf(k)-(targets.length-1)/2;
      const size=gold?1.08+.72*lock:selected?1.08:1;
      c.save(); c.translate(u*(1-lock)+slot*pitch*1.74*lock,v*(1-lock));
      c.scale(size,size); c.transform(cos(a*(1-lock)),-.1*sin(a)*y/rows*(1-lock),0,depth+(1-depth)*lock,0,0);
      c.globalAlpha=selected?1:.35*fade*(1-ramp(m,.795,.82));
      if(selected) {
        flare(c,0,0,w*.91,h*1.65,gold?'#ffc047cf':'#56ffbb91');
        box(c,-w/2-2,-h/2-2,w+4,h+4,6,gold?'#fff0bc':'#d8fff5');
      }
      if(seal<1) c.drawImage(tiles[floor(k*tiles.length/n)],-w/2,-h/2,w,h);
      if(seal>0) {
        c.globalAlpha*=seal;
        box(c,-w/2,-h/2,w,h,4,gold?'#fff5ca':'#77ffe1');
        box(c,-w/2+2,-h/2+2,w-4,h-4,3,gold?'#683817':'#093e34');
        flare(c,0,0,w*.56,h*.59,gold?'#ffce69ea':'#75ffd589');
        glint(c,0,0,h*.38,gold?'#ffffee':'#b1ffeb');
        if(gold) {
          const line=h*(scan-.5);
          flare(c,0,line,w*.84,3.8,'#ffffff');
          box(c,-w*.47,line-.55,w*.94,1.1,.5,'#fff8cd');
        }
      }
      c.restore();
    }
    if(locked) {
      c.save(); c.globalAlpha=sin(PI*scan); c.globalCompositeOperation='lighter';
      flare(c,0,(scan-.5)*h*1.9,pitch*3.8,8,'#fff3a1'); c.restore();
    }
  };
}

export function makePrizeEffect(theme,pool) {
  const stars=theme==='E'?tunnelStars():null;
  const paint=theme==='D'?arcade():theme==='E'?(c,t,m,low)=>warp(c,t,m,low,stars):theme==='F'?vault:theme==='G'?lightWall(pool):null;
  if(!paint)return null;
  const color={D:'#ffcd54',E:'#84baff',F:'#ffd466',G:'#61ffcf'}[theme];
  return (ctx,radius,time,frame,low,aspect,count,seed)=>{
    const m=frame.progress;
    ctx.save();
    if(theme==='F' && m>=.52 && m<.56) shake(ctx,3*(1-ramp(m,.52,.56)),time);
    if(theme==='E' && m>=.18 && m<.72) shake(ctx,1.4*ramp(m,.18,.27)*(1-ramp(m,.66,.74)),time);
    if(theme==='D' && m>=.815 && m<.88) shake(ctx,2*(1-ramp(m,.815,.88)),time);
    const s=radius/240*frame.scale*(theme==='G'?min(1,aspect<1.28?1:aspect*.64):1);
    ctx.scale(s,s);
    if(theme!=='E')atmosphere(ctx,time,low,color);
    paint(ctx,time,m,low,aspect,count,seed);
    ctx.restore();
  };
}
