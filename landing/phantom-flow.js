// Independent landing-page wall. Recycle a fixed grid in camera space.
export function phantom(host,sheet,reduced) {
 const titles=['Wagasa','Fuji','Tokyo','Cedars','Crane','Kyoto','Surf','Train','Sakura'];
 const photos=titles.map((_,i)=>{
   const c=document.createElement('canvas');c.width=c.height=412;
   c.getContext('2d').drawImage(sheet,i%3*418+3,Math.floor(i/3)*418+3,412,412,0,0,412,412);
   return c.toDataURL('image/jpeg',.94);
 });
 const dialog=document.querySelector('dialog'), image=dialog.querySelector('img');
 let x=0,y=0,vx=0,vy=0,zoom=1,held=false,drag,visible=false,last=0,raf,selected,origin,autoplay=!reduced.matches;
 const tiles=[];
 const play=document.getElementById('flow');
 function setPlay(value){
   autoplay=value;play.textContent=value?'Pause drift':'Play drift';schedule();
 }
 const wrap=(a,n)=>((a+n/2)%n+n)%n-n/2;
 function schedule(){if(!raf&&visible&&!dialog.open)raf=requestAnimationFrame(render)}
 function render(now){
   raf=0;
   const dt=Math.min(40,now-last);last=now;
   if(!drag){
     x+=(vx-(autoplay?.024:0))*dt;y+=vy*dt;
     vx*=Math.exp(-dt/315);vy*=Math.exp(-dt/315);
   }
   const goal=held?.68:1;
   zoom+=(goal-zoom)*(reduced.matches?1:1-Math.exp(-dt/145));
   const w=host.clientWidth,h=host.clientHeight,step=Math.min(290,Math.max(158,w/4.65)),row=step*1.04;
   const cols=11,rows=11;
   for(let j=-5;j<=5;j++)for(let i=-5;i<=5;i++){
     const k=(j+5)*cols+i+5;
     let b=tiles[k];
     const px=wrap(i+x/step,cols),py=wrap(j+y/row,rows);
     const X=px*step*zoom,Y=py*row*zoom;
     if(Math.abs(X)>w*.66+step||Math.abs(Y)>h*.64+row){if(b)b.hidden=true;continue;}
     if(!b){
       b=tiles[k]=document.createElement('button');
       b.tabIndex=-1;b.innerHTML='<img draggable="false" alt=""><span></span>';
       host.append(b);
     }
     b.hidden=false;
     const id=((Math.round(px-x/step)+3*Math.round(py-y/row)+4)%9+9)%9;
     if(b.photo!==id){
       b.photo=id;b.firstChild.src=photos[id];b.lastChild.textContent=titles[id];
     }
     const bend=X/Math.max(350,w);
     b.style.width=step*.915+'px';
     b.style.transform='translate(-50%,-50%) translate3d('+X+'px,'+Y+'px,'+(-250*bend*bend-55*(Y/h)**2)+'px) rotateY('+bend*32+'deg) rotateX('+(-Y/h*12)+'deg) scale('+zoom+')';
   }
   if(autoplay||Math.abs(vx)+Math.abs(vy)>.001||Math.abs(goal-zoom)>.001)schedule();
 }
 function show(id,b){
   selected=(id+9)%9;
   image.src=photos[selected];image.alt=titles[selected];
   dialog.querySelector('strong').textContent=titles[selected]+'  /  0'+(selected+1);
   if(!dialog.open){
     origin=b;dialog.showModal();
     if(b&&!reduced.matches){
       const a=b.firstChild.getBoundingClientRect(),z=image.getBoundingClientRect();
       image.animate([{transform:'translate('+(a.left-z.left)+'px,'+(a.top-z.top)+'px) scale('+a.width/z.width+')'},{transform:'none'}],{duration:450,easing:'cubic-bezier(.2,.8,.2,1)'});
     }
   }else if(!reduced.matches)image.animate([{opacity:.3,transform:'translateX(12px)'},{opacity:1,transform:'none'}],240);
 }
 host.onpointerdown=e=>{
   if(drag||e.button!==0)return;
   host.setPointerCapture(e.pointerId);
   setPlay(false);vx=vy=0;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,t:e.timeStamp,b:e.target.closest('button'),distance:0,timer:setTimeout(()=>{held=true;schedule()},300)};
 };
 host.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y,dt=Math.max(8,e.timeStamp-drag.t);
   drag.distance+=Math.hypot(dx,dy);
   x+=dx/zoom;y+=dy/zoom;vx=.5*vx+.5*dx/dt;vy=.5*vy+.5*dy/dt;
   Object.assign(drag,{x:e.clientX,y:e.clientY,t:e.timeStamp});schedule();
 };
 host.onlostpointercapture=host.onpointercancel=host.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   clearTimeout(drag.timer);
   if(e.type==='pointerup'&&!held&&drag.distance<7&&drag.b)show(drag.b.photo,drag.b);
   if(reduced.matches||e.timeStamp-drag.t>90)vx=vy=0;
   held=false;drag=null;schedule();
 };
 document.getElementById('browse').onclick=()=>show(0);
 document.getElementById('close').onclick=()=>dialog.close();
 dialog.onclose=()=>{origin=null;schedule()};
 document.getElementById('prevArt').onclick=()=>show(selected-1);
 document.getElementById('nextArt').onclick=()=>show(selected+1);
 dialog.onkeydown=e=>{if(e.key==='ArrowRight')show(selected+1);if(e.key==='ArrowLeft')show(selected-1)};
 play.onclick=()=>setPlay(!autoplay);setPlay(autoplay);
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;schedule()}).observe(host);
 new ResizeObserver(schedule).observe(host);
 reduced.addEventListener('change',()=>setPlay(!reduced.matches));
}
