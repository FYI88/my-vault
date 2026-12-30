import {WebGLRenderer, Scene, OrthographicCamera, Mesh, TorusKnotGeometry, MeshNormalMaterial} from 'three';
export function landscape(canvas, sheet) {
  const ctx=canvas.getContext('2d'), low=document.createElement('canvas'), c=low.getContext('2d',{willReadFrequently:true});
  const glyphs=' .:;!|/+x*vuzX%#M@';
  const atlas=document.createElement('canvas');
  atlas.width=12*glyphs.length; atlas.height=32;
  const a=atlas.getContext('2d');
  a.font='bold 17px monospace';
  for(let j=0;j<2;j++){
    a.fillStyle=j?'#fa4817':'#142028';
    [...glyphs].forEach((s,i)=>a.fillText(s,i*12,13+j*16));
  }
  const orbit=document.createElement('canvas');
  const gl=orbit.getContext('webgl2',{alpha:true});
  const world=new Scene(),camera=new OrthographicCamera(-2,2,2,-2,.1,20);
  camera.position.z=6;
  const knot=new Mesh(new TorusKnotGeometry(1,.32,128,16),new MeshNormalMaterial());
  world.add(knot);
  const renderer=gl && new WebGLRenderer({canvas:orbit,context:gl,alpha:true});
  renderer?.setSize(100,100);
  let pointer=0,offset=0;
  window.addEventListener('pointermove',e=>pointer=e.clientX/innerWidth-.5);
  return (index,t)=>{
    const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(2,devicePixelRatio);
    if(canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)){
      canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
      low.width=Math.min(440,Math.ceil(w/3.7));low.height=Math.ceil(h/5.4);
    }
    const W=low.width,H=low.height,dx=w/W,dy=h/H;
    ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
    offset+=(pointer-offset)*.1;
    const photo=[1,4,2][index],shift=13*Math.sin(t*.28)+offset*20;
    c.drawImage(sheet,418*(photo%3)+22+shift*.7,418*Math.floor(photo/3)+17+10*Math.sin(t*.19),370,375,0,0,W,H);
    const pixels=c.getImageData(0,0,W,H).data;
    let mesh;
    if(renderer){
      knot.rotation.set(t*.44,t*.55,offset);
      renderer.render(world,camera);
      c.clearRect(0,0,W,H);
      const size=Math.min(W*.32,H*.39);
      c.drawImage(orbit,W*(.38+.04*Math.cos(t*.4))-size/2,H*(.16+.04*Math.sin(t*.3))-size*.33,size,size*.69);
      mesh=c.getImageData(0,0,W,H).data;
    }
    for(let y=0;y<H;y++){
      const v=y/H,ripple=index===0&&v>.76?Math.sin(v*170-t*3)*2+Math.cos(v*260+t*2):0;
      for(let x=0;x<W;x++){
        const u=x/W,p=4*(y*W+x),q=p+4*Math.round(ripple);
        let l=1-(pixels[q]*.28+pixels[q+1]*.57+pixels[q+2]*.15)/255;
        l+=.065*Math.sin(x*.07+y*.16+t*1.3)+.045*Math.cos(x*.41-y*.12-t);
        const sun=index===0&&Math.hypot((u-.245)*w,(v-.32)*h)<Math.min(w*.135,h*.18)&&l<.49;
        const object=mesh && mesh[p+3]>100;
        if(object)l=.35+mesh[p+1]/420;
        else if(sun)l=.78-l*.46;
        const g=Math.max(1,Math.min(glyphs.length-1,Math.floor(l*glyphs.length)));
        ctx.globalAlpha=object||sun?.94:Math.min(1,.24+l*.94);
        ctx.drawImage(atlas,g*12,object||sun?16:0,12,16,x*dx,y*dy,dx*1.12,dy*1.08);
      }
    }
  };
}
