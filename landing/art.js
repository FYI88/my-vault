const { sin, cos, abs, floor, PI } = Math;
const ink = '#151814';
const red = '#ef4923';
const grain = (x,y) => (sin(x * 183.17 + y * 33.71) + 1) / 2;
const peaks = [
  [.34,.28,.40,.32,.45,.53,.56,.51,.46,.34,.25,.39,.33],
  [.4,.48,.36,.50,.56,.64,.61,.57,.46,.41,.51,.39,.46],
  [.50,.56,.61,.64,.7,.78,.82,.73,.68,.55,.57,.51,.47],
  [.61,.65,.73,.81,.84,.93,.97,.88,.84,.76,.73,.64,.60]
];

function summit(ctx,w,h,s,time) {
  const hero = ctx.canvas.id === 'land';
  const radius = Math.min(w * .115, h * (hero ? .21 : .25));
  const cy = h * .445;
  ctx.fillStyle = red;
  for (let dy = -radius; dy <= radius; dy += s * 1.36) {
    const half = Math.sqrt(radius * radius - dy * dy);
    for (let dx = -half; dx < half; dx += s) {
      ctx.globalAlpha = .84 + .16 * sin(dy * .1 + time);
      ctx.fillText(grain(dx,dy) > .5 ? '@' : '#', w*(hero ? .29 : .5) + dx, cy + dy);
    }
  }
  ctx.fillStyle = ink;
  for (let i = 0; i < 55; i++) {
    ctx.globalAlpha = .22 + .18 * sin(time + i);
    ctx.fillText(i%7 ? '.' : '+', w * ((i*.618 + time * .002)%1), h * (.15 + .44 * grain(i,5)));
  }
  const chars = ' .:;=+x%#@@';
  for (let col=0; col*s<w; col++) {
    const x = col*s/w;
    const heights = peaks.map((profile,i) => {
      const u = Math.min(11.999,x * 12);
      const index = floor(u);
      const part = u-index;
      const rough = sin(u*7+i)*.017 + sin(u*32+i*7)*.008 + sin(u*67)*.006 + grain(col,i)*.011;
      return profile[index]*(1-part) + profile[index+1]*part + rough;
    });
    for (let row=0; row*s*1.48<h; row++) {
      const y = row*s*1.48/h;
      let layer = heights.findLastIndex(height => y > height);
      if (layer < 0) continue;
      const depth = y - heights[layer];
      const noise = grain(col,row);
      const fold = sin(x*145+y*25) + cos(x*101-y*32) + sin(x*66+y*15);
      const shade = Math.max(1,Math.min(10,floor(1.4 + layer*1.45 + noise*3 + fold*.8 + depth*6)));
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#faf9f4';
      ctx.fillRect(col*s,row*s*1.48,s+1,s*1.55);
      ctx.fillStyle = ink;
      ctx.globalAlpha = [.31,.56,.83,1][layer];
      ctx.fillText(chars[shade],col*s,row*s*1.48);
    }
  }
  for (let i=0; i<9; i++) {
    const x = ((time*.009 + i*.018 + .58)%1)*w;
    const y = (.24 + .033*sin(i*8+time*.5) + .035*cos(i))*h;
    ctx.globalAlpha = .85;
    ctx.fillText(sin(time*3+i)>0 ? '\\/':'--',x,y);
  }
}

function orbit(ctx,w,h,s,time) {
  const radius = Math.min(w*.28,h*.36);
  const cx = w/2;
  const cy = h*.57;
  for (let row=0;row<40;row++) {
    const lat = PI*(row+.5)/40;
    for (let col=0;col<125;col++) {
      const angle = col*PI*2/125+time*.3;
      const z = sin(lat)*sin(angle);
      if (z<0) continue;
      ctx.fillStyle = ink;
      ctx.globalAlpha = .23 + z*.77;
      ctx.fillText(' .:x#@'[floor(z*5)],cx+radius*sin(lat)*cos(angle),cy+radius*(cos(lat)*.94+z*.23));
    }
  }
  ctx.fillStyle=red;
  ctx.globalAlpha=1;
  for (let i=0;i<210;i++) {
    const a = i*2*PI/210-time*.4;
    const x = cos(a)*1.6;
    if (sin(a)<0 && abs(x)<1) continue;
    ctx.fillText(i%6?'+':'@',cx+radius*x,cy+radius*(sin(a)*.25-x*.26));
  }
}

function tide(ctx,w,h,s,time) {
  for (let col=0;col*s<w;col++) {
    const x=col*s/w;
    for (let row=0;row<48;row++) {
      const depth=row/48;
      const y=.52+depth*.47 + .18*sin(x*9+depth*4+time*.5) + .07*cos(x*16-depth*6+time);
      ctx.globalAlpha=.34+depth*.66;
      ctx.fillStyle=row%12===0 ? red : ink;
      ctx.fillText(' .:*#@'[floor(2.99+2.99*sin(row*.3+x*20+time))],col*s,y*h);
    }
  }
}

export const scenes = [summit,orbit,tide];
export const names = ['Summit','Orbit','Tide'];

export function draw(canvas,index,time=0) {
  const w=canvas.clientWidth || canvas.width;
  const h=canvas.clientHeight || canvas.height;
  if (!w || !h) return;
  const scale = Math.min(window.devicePixelRatio || 1,2);
  if (canvas.width !== Math.round(w*scale)) canvas.width = Math.round(w*scale);
  if (canvas.height !== Math.round(h*scale)) canvas.height = Math.round(h*scale);
  const ctx=canvas.getContext('2d');
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,w,h);
  const s=Math.max(3.4,w/245,h/90);
  ctx.font='bold '+s*1.68+'px monospace';
  ctx.textBaseline='top';
  scenes[index](ctx,w,h,s,time);
}
