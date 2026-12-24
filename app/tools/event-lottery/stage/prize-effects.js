// Isolated, silent canvas scenes. The renderer only receives elapsed phase and
// a display sample. None of these paths choose, remove or reorder winners.
const { PI, sin, cos, floor, min, max, round, abs } = Math;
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
      const w=floor(Math.sqrt(r*r-j*j));
      rect(x-w,y+j,2*w+1,1,col);
    }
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
    const churn=sin(PI*ramp(m,0,.59)), pop=ramp(m,.49,.82), open=ramp(m,.82,.98);
    d.clearRect(0,0,152,144); d.save(); d.translate(76,71);
    rect(-51,57,102,6,ink);rect(-57,58,114,3,aubergine);
    d.save();d.translate(round(1.6*churn*sin(m*124)),0);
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
      if(pop>.65)rect(-76,-71,152,144,'#170f32a8');
      capsule(19*(1-pop),y,lemon,1+4*pop,3*open,TAU*pop);
      if(open>0){disk(0,-2,round(7*open),cream);rect(-11,-3,23,2,lemon);}
    }
    for(let k=0;k<14;k++){
      const x=(k%2?1:-1)*(48+(k*7)%21), y=(k*37)%119-58;
      const s=1+round(1.5*(1+sin(t*3+k)));
      rect(x-s,y,2*s+1,1,k%3?lemon:ice);rect(x,y-s,1,2*s+1,cream);
    }
    d.restore();c.imageSmoothingEnabled=false;c.drawImage(surface,-304,-288,608,576);
  };
}

// E — A tilted spiral accelerates through a vanishing point, then a star ignites.
function warp(c,t,m,low) {
  const speed=ramp(m,.05,.47)*(1-ramp(m,.57,.88));
  const star=ramp(m,.62,.97), flight=ramp(m,0,.89);
  const count=low?310:650;
  beam(c,0,0,420,'#243f967e');beam(c,0,0,208,'#4078fa94');
  c.save();c.rotate(-.23+.46*flight);c.globalCompositeOperation='lighter';
  for(let i=0;i<count;i++) {
    const f=(i*.61803398875+.018*t+flight*1.48)%1;
    const a=i*2.39996+t*.094+(1-speed)*f*3.2;
    const r=12+f*f*390, x=cos(a)*r, y=sin(a)*(r*(.44+.53*speed))+26*sin(41*i);
    const length=speed*(.09+.61*f), s=(.36+f*1.9)*(i%17===0?1.65:1);
    const col=i%5===0?'#ffa96d':i%3?'#5088f9':'#8be4ff';
    c.globalAlpha=(.26+.71*f)*(1-.74*star);
    if(speed>.024){
      c.lineWidth=s*.77;c.strokeStyle=col;c.beginPath();c.moveTo(x*(1-length),y*(1-length));c.lineTo(x,y);c.stroke();
    }else{c.fillStyle=col;c.fillRect(x,y,s,s);}
    if(i%49===0)glint(c,x,y,s*4,'#f0feff');
  }
  c.globalAlpha=1;
  for(let j=0;j<5;j++){
    const w=62+j*15+speed*82, angle=t*.35+j*.12+flight*3;
    c.beginPath();c.ellipse(0,0,w,w*(.32+.5*speed),-.22,angle,angle+PI*1.58);
    c.strokeStyle=j%2?'#78bdfd93':'#ffb99580';c.lineWidth=1+j*.45;c.stroke();
  }
  c.restore();
  const core=30+6*sin(t*1.6)+star*49;
  beam(c,0,0,core*3.1,'#76ceffe3');
  disc(c,0,0,core,'#061535','#fde1b0',2.5);
  if(star>0){
    beam(c,0,0,core*2.7,'#ffe8b3');
    disc(c,0,0,core*star*.88,'#fffbf2');
    glint(c,0,0,star*(186+14*sin(t*2)),'#fffef4');
    c.save();c.scale(1,.045);beam(c,0,0,star*480,'#fffde6');c.restore();
  }
}

// F — Retract eight bolts before rotating the door around its left hinge.
function vault(c,t,m) {
  const steel=metal(c,229,['#19273a','#b9c9cd','#526781','#26374a','#dae0e0','#4a6377','#122538']);
  const brass=metal(c,145,['#875120','#fff1b9','#bc772d','#fff5bf','#9c5e24']);
  const navy='#101c2a', light='#ffda80';
  const unlock=ramp(m,.33,.61), open=ramp(m,.60,.98);
  const turn=ramp(m,.03,.29)*1.5-ramp(m,.27,.45)*.64+ramp(m,.41,.58)*.38;
  beam(c,0,0,336,'#d7a45552');
  box(c,-246,-246,492,492,52,navy);box(c,-239,-239,478,478,46,steel);box(c,-226,-226,452,452,39,'#1a3042');
  disc(c,0,0,230,navy,steel,9);disc(c,0,0,205,'#060b13',brass,9);
  for(let i=0;i<4;i++){
    const x=i%2?204:-204,y=i<2?-204:204;
    disc(c,x,y,10,steel,navy,3);box(c,x-5,y-1,10,2,1,navy);
  }
  c.save();c.globalAlpha=open;
  beam(c,0,0,202,'#ffb938');
  for(let j=0;j<28;j++){
    const a=j*TAU/28+t*.10;
    c.beginPath();c.moveTo(0,0);c.lineTo(186*cos(a),186*sin(a));c.lineTo(184*cos(a+.106),184*sin(a+.106));
    c.fillStyle=j%2?'#ffca4c49':'#ffeca927';c.fill();
  }
  glint(c,0,0,118+10*sin(t*2),'#fff3b9');glint(c,0,0,74,'#fff');c.restore();
  c.save();c.translate(-189+89*open,0);c.transform(1-.72*open,-.067*open,0,1+.05*open,0,0);c.translate(189,0);
  disc(c,18*open,0,203,navy,steel,12);
  for(let i=0;i<8;i++){
    c.rotate(PI/4);box(c,-18,162,36,65-30*unlock,6,steel);box(c,-12,181,24,4,1,brass);
  }
  disc(c,0,0,196,steel,navy,4);disc(c,0,0,177,navy,brass,4);disc(c,0,0,147,steel,'#53687a',3);
  for(let i=0;i<48;i++){
    const a=i*TAU/48; c.save();c.rotate(a);
    if(i%6===0){disc(c,0,-162,10,'#060e1e',steel,2);disc(c,0,-162,5,m>=(.10+.055*(i/6))?'#6effbf':light);}
    else box(c,-1,-166,2,9,0,'#b7d5dd');
    c.restore();
  }
  disc(c,0,0,122,'#192c41',navy,8);disc(c,0,0,110,null,brass,2);
  c.save();c.rotate(turn*TAU+.08*sin(t));
  for(let i=0;i<6;i++){
    c.rotate(PI/3);box(c,-12,-127,24,105,9,navy);box(c,-8,-122,16,100,7,brass);
    disc(c,0,-114,16,steel,navy,3);disc(c,0,-114,8,brass);
  }
  disc(c,0,0,55,brass,navy,5);disc(c,0,0,38,navy,steel,4);
  box(c,-5,-31,10,28,4,light);disc(c,0,0,12,brass);c.restore();
  for(const y of [-110,104]){box(c,-212,y-30,37,60,7,steel);box(c,-212,y-7,37,14,3,brass);}
  c.restore();
  if(open>0){beam(c,0,0,open*134,'#fff8cecd');glint(c,0,0,open*68,'#ffffff');}
}

// G — Fixed pool sample in roster order. Darkness is a stage cue, not elimination.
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
  return (c,t,m,low,aspect)=>{
    const narrow=aspect<1.28;
    const cols=min(narrow?5:low?8:9,Math.ceil(Math.sqrt(tiles.length*(narrow?.63:1.5))));
    const rows=min(narrow?8:6,Math.ceil(tiles.length/cols));
    const wave=ramp(m,.04,.83),end=ramp(m,.84,1);
    const pitch=min(205,(narrow?510:875)/cols);
    const spacing=min(378/rows,pitch*.49);
    const height=min(spacing*.88,pitch*.37);
    const zoom=1+.16*wave;
    c.save();c.scale(zoom,zoom);
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const k=i+j*cols;
      if(k>=tiles.length)continue;
      const x=i-(min(cols,tiles.length-j*cols)-1)/2, y=j-(rows-1)/2;
      const angle=x/cols*1.66, depth=1-.22*(1-cos(angle));
      const u=pitch*cols/1.66*sin(angle), v=y*spacing*depth+9*cos(angle*3+t*.48);
      const dist=Math.hypot(x/cols,y/rows);
      const dark=ramp(wave,.68-dist*.93+(k*17%13)/100,.86-dist*.93+(k*17%13)/100);
      c.save();c.translate(u,v);c.transform(cos(angle),-.12*sin(angle)*y/rows,0,depth,0,0);
      c.globalAlpha=(.77+.22*sin(t*1.4+k*.7))*(1-dark);
      c.drawImage(tiles[floor(k*tiles.length/min(tiles.length,cols*rows))],-pitch*.47,-height/2,pitch*.94,height);
      c.restore();
    }
    c.restore();
    if(end>0){
      beam(c,0,0,200*end,'#42ffc978');
      for(let i=0;i<4;i++){
        const r=62*end+i*11;
        c.save();c.rotate(PI/4+.06*sin(t+i*.1));
        c.strokeStyle='#92ffe2';c.lineWidth=1.7;c.globalAlpha=end*(1-i*.18);c.strokeRect(-r,-r,r*2,r*2);c.restore();
      }
      glint(c,0,0,55*end,'#eefff5');
    }
  };
}

export function makePrizeEffect(theme,pool) {
  const paint=theme==='D'?arcade():theme==='E'?warp:theme==='F'?vault:theme==='G'?lightWall(pool):null;
  if(!paint)return null;
  return (ctx,radius,time,progress,low,aspect)=>{
    ctx.save();
    const s=radius/240*(theme==='G'?min(1,aspect<1.28?1:aspect*.64):1);
    ctx.scale(s,s);
    paint(ctx,time,progress,low,aspect);
    ctx.restore();
  };
}
