import { landscape } from './scenes.js';
import { phantom } from './phantom-flow.js';
import sheetURL from './japan.png';
const $ = id => document.getElementById(id);
const frame = document.querySelector('iframe');
const dialog = document.querySelector('dialog');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches;
let scene=0;
let time = 0;
let last = 0;
let animation = 0;
let heroVisible = true;

function expand(value) {
  document.body.classList.toggle('expanded',value);
  $('expand').textContent = value ? '×' : '⛶';
  const label = value ? 'Close expanded demo' : 'Expand demo';
  $('expand').setAttribute('aria-label',label);
  $('expand').title = label;
  if (value) frame.focus();
  else $('try').focus({preventScroll:true});
  updateMotion();
}
$('try').onclick = () => expand(true);
$('expand').onclick = () => expand(!document.body.classList.contains('expanded'));
$('reset').onclick = () => {
  $('feedback').textContent = 'Resetting sample…';
  frame.src = 'demo.html';
};
window.addEventListener('message',event => {
  if (event.source !== frame.contentWindow) return;
  if (event.data === 'vault-ready') $('feedback').textContent='Interactive sample · Resets on reload';
  if (event.data === 'sample-error') $('feedback').textContent='Sample failed to load. Try resetting.';
  if (event.data === 'collapse-vault' && document.body.classList.contains('expanded')) expand(false);
});
document.addEventListener('keydown',event=>{
  if (event.key === 'Escape' && document.body.classList.contains('expanded')) expand(false);
});
document.querySelectorAll('[data-tab]').forEach(button=>{
  button.onclick = () => {
    expand(true);
    frame.contentWindow.postMessage(button.dataset.tab,'*');
  };
});


const sheet=new Image();
sheet.src=sheetURL;
let paint;
sheet.decode().then(()=>{
 phantom($('wall'),sheet,reduced);
 paint=landscape($('land'),sheet);
 updateMotion();
});
function refresh(){paint?.(scene,time)}
function animate(now){
 if(now-last>55){
   time+=Math.min(100,now-last)/1000;last=now;refresh();
 }
 animation=requestAnimationFrame(animate);
}
function updateMotion(){
 cancelAnimationFrame(animation);
 $('motion').textContent=paused?'▷':'Ⅱ';
 $('motion').setAttribute('aria-label',paused?'Play scene':'Pause scene');
 refresh();
 if(!paused&&heroVisible&&!document.hidden&&!document.body.classList.contains('expanded'))animation=requestAnimationFrame(animate);
}
$('scene').onclick=()=>{
 scene=(scene+1)%3;
 $('scene').textContent=['01 / Fuji →','02 / Crane →','03 / Tokyo →'][scene];refresh();
};
$('motion').onclick=()=>{paused=!paused;updateMotion()};
reduced.onchange=()=>{paused=reduced.matches;updateMotion()};
document.addEventListener('visibilitychange',updateMotion);
new IntersectionObserver(([entry])=>{heroVisible=entry.isIntersecting;updateMotion()}).observe(document.querySelector('.hero'));
window.addEventListener('resize',refresh);
