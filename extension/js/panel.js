'use strict';
/* Todo lo que llega del analizador se revisa aqui: un valor raro no puede colgar ni romper el dibujo. */
function cleanSong(d){d=d&&typeof d=='object'?d:{};const num=(v,l,h,f)=>typeof v=='number'&&isFinite(v)?Math.max(l,Math.min(h,v)):f;
  const dur=num(d.dur,1,3600,1),bpm=num(d.bpm,30,400,120),rate=num(d.rate,50,1000,400),len=Math.ceil(dur*rate)+8,src=Array.isArray(d.bands)?d.bands:[];
  const bands=[0,1,2].map(i=>{const b=new Uint8Array(len),q=src[i];if(Array.isArray(q))for(let n=Math.min(len,q.length);n--;)b[n]=num(q[n],0,99,0);return b});
  const list=L=>{const marks=[];for(const m of (Array.isArray(L)?L:[]).slice(0,20000)){if(!m||!['g','s','x'].includes(m.k)||typeof m.t!='number'||!isFinite(m.t)||m.t<0||m.t>dur)continue;
    const o={t:m.t,k:m.k,n:Math.round(num(m.n,1,5,3))};if(m.ex)o.ex=1;if(m.k=='x')o.end=Math.min(dur,Math.max(m.t+.1,num(m.end,0,dur,m.t+1)));marks.push(o)}return marks},marks=list(d.marks),phase=num(d.phase,0,dur,0),q=d.cues&&typeof d.cues=='object'?d.cues:0,own=q?list(q.marks):[],w=d.shape,shape=w&&w.hi instanceof Int8Array&&w.lo instanceof Int8Array&&w.hi.length==w.lo.length&&w.rate>=100?w:null;
  return{name:typeof d.name=='string'&&d.name.trim()?d.name.slice(0,200):'No song loaded',dur,bpm,rate,phase,bands,shape,cues:own.length?{app:q.app=='FL Studio'?q.app:'File markers',marks:own,bpm:num(q.bpm,30,400,bpm),phase:num(q.phase,0,dur,phase)}:null,marks,audio:typeof d.audio=='string'&&/^(data:audio\/|blob:|file:)/.test(d.audio)?d.audio:''}}
/* After Effects 2024 trae Chromium 88, sin roundRect */
if(!CanvasRenderingContext2D.prototype.roundRect)for(const T of[CanvasRenderingContext2D,window.Path2D])T.prototype.roundRect=function(x,y,w,h,r){r=Math.max(0,Math.min(+r||0,Math.abs(w)/2,Math.abs(h)/2));this.moveTo(x+r,y);this.arcTo(x+w,y,x+w,y+h,r);this.arcTo(x+w,y+h,x,y+h,r);this.arcTo(x,y+h,x,y,r);this.arcTo(x,y,x+w,y,r);this.closePath()};
let D=cleanSong(window.Host?null:window.SONG),ready=!window.Host,where=null,working=false; // en After Effects empieza sin cancion
let P=null;
const $=i=>document.getElementById(i),K=['g','s','x','b'],C={},RGB={},
 NAMES={g:'Hits',s:'Snares',x:'Impacts',b:'Beats'},ONE={g:'hit',s:'snare',x:'impact'},AMT=['','Fewest','Fewer','Balanced','More','Most'],DIV=[[.5,'½'],[1,'1'],[2,'2'],[4,'4']];
const FOLLOW=.38;let OV=28,RU=20,LA=27,Z=1;
/* src: los marcadores que traia el archivo, o los que encuentra AeBeat */
const fresh=(src,div)=>{const q=src=='file'?D.cues:D;return{marks:q.marks.map(m=>({...m,auto:1,id:++uid})),bpm:q.bpm,phase:q.phase,div,skip:[],src}};
let uid=0,S=fresh('auto',1);
let hist=[],fut=[],sel=new Set(),on={g:1,s:1,x:1,b:0},sens={g:3,s:3},inside=false,a=0,span=Math.min(8,D.dur),aim=null,now=0,drag=null,hov=null,msg='',msgT=0,ovDirty=true;
const au=new Audio();let actx=null;const cv=$('cv'),g=cv.getContext('2d'),ovc=document.createElement('canvas');
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),pressed=i=>$(i).getAttribute('aria-pressed')=='true';
const live=m=>on[m.k]&&!m.off&&(m.me||(m.k=='x'||m.n<=sens[m.k])&&(!m.ex||inside)),ghost=m=>on[m.k]&&!m.me&&!live(m);
const keep=()=>JSON.stringify(S),save=()=>{hist.push(keep());if(hist.length>200)hist.shift();fut=[]},tell=(s,ms=2600)=>{msg=s;msgT=Date.now()+ms;hint()};
const every=()=>60/S.bpm*S.div;
function beats(t0=0,t1=D.dur){const e=every(),r=[];for(let i=Math.ceil(((t0>0?t0:t0-.015)-S.phase)/e-1e-6),t;(t=S.phase+i*e)<=t1+1e-6;i++)if(t>=-.0151)r.push({i,t:Math.max(0,t),skip:S.skip.includes(i),bar:Math.abs((i*S.div/4)%1)<1e-6});return r}
function title(){$('name').textContent=ready?D.name:'No song yet';$('name').title=$('name').textContent;$('len').textContent=ready?`${D.dur<90?D.dur.toFixed(1)+' seconds':Math.floor(D.dur/60)+' min '+Math.round(D.dur%60)+' s'}`:'Analyze one to start';$('play').disabled=!D.audio;$('empty').hidden=ready&&!working;document.body.classList.toggle('blank',!ready)}
/* cambia de cancion: todo lo que depende de la anterior empieza de cero */
function openSong(d,url){au.pause();if(D.audio.startsWith('blob:'))URL.revokeObjectURL(D.audio);D=cleanSong({...d,audio:url});ready=true;
  S=fresh(D.cues?'file':'auto',S.div);hist=[];fut=[];sel.clear();hov=drag=aim=null;now=clk=0;span=Math.min(8,D.dur);a=-PAD();if(D.audio)au.src=D.audio;title();ui()}
async function analyze(){if(working||!window.Host)return;working=true;au.pause();$('load').disabled=$('start').disabled=true;const step=t=>{$('e-title').textContent=t;$('e-text').textContent='This takes a few seconds.'};$('empty').classList.add('busy');title();
  try{const r=await Host.analyze(step);working=false;openSong(r.song,r.url);where={comp:r.comp,layer:r.layer};const n=S.marks.filter(live).length;tell(S.src=='file'?`Using the ${n} ${n==1?'marker':'markers'} saved in the song${D.cues.app=='FL Studio'?' from FL Studio':"'s file"}, at ${S.bpm} BPM`:`Found ${n} markers at ${S.bpm} BPM`,4000)}
  catch(e){working=false;if(ready)tell(e.message,6000);else{$('e-title').textContent='The song was not analyzed';$('e-text').textContent=e.message}}
  $('empty').classList.remove('busy');$('load').disabled=$('start').disabled=false;title();ui()}
/* quita del proyecto lo que puso AeBeat; lo del panel se queda, por si se quiere volver a agregar */
async function wipe(){if(!window.Host||working)return;working=true;ui();
  try{const r=await Host.remove();tell(r.removed?`Removed ${r.removed} ${r.removed==1?'marker':'markers'} from ${r.comp}. Undo in ${Host.app} brings ${r.removed==1?'it':'them'} back.`:`${r.comp} has no AeBeat markers.`,5000)}catch(e){tell(e.message,6000)}working=false;ui()}
async function send(){if(!window.Host)return tell('Open AeBeat inside After Effects or Cinema 4D to add the markers.');if(!where||working)return;working=true;ui();
  const lanes=K.map(k=>({k,on:!!on[k],name:NAMES[k],ink:Settings.ink(k),color:C[k],marks:k=='b'?beats().filter(q=>!q.skip).map(q=>[q.t,0]):S.marks.filter(m=>m.k==k&&live(m)).sort((p,q)=>p.t-q.t).map(m=>[m.t,m.end?m.end-m.t:0])}));
  try{const r=await Host.add({...where,lanes});tell(`Added ${r.added} markers to ${r.comp}${r.skipped?`. ${r.skipped} ${Host.outside}`:''}`,5000)}catch(e){tell(e.message,6000)}working=false;ui()}
const arc=(v,r=17)=>{const p=q=>{const n=(135+270*q)*Math.PI/180;return[21+r*Math.cos(n),21+r*Math.sin(n)]},[x0,y0]=p(0),[x1,y1]=p(v);return`M${x0} ${y0}A${r} ${r} 0 ${v>.667?1:0} 1 ${x1} ${y1}`};
$('rack').innerHTML=K.map(k=>`<div class="mod" id="mod-${k}"><button class="pow" id="on-${k}" title="Turn ${NAMES[k].toLowerCase()} on or off"><i></i>${NAMES[k]}</button><span class="num" id="n-${k}"></span><div class="ctl">${
 k=='x'?`<button class="sw" id="inside" role="switch" aria-checked="false" aria-label="Mark hits inside impacts"></button><span>Hits inside</span>`
 :k=='b'?`<div class="seg" role="radiogroup" aria-label="Beats between markers">${DIV.map(([v,l])=>`<button role="radio" data-v="${v}" aria-label="Every ${v} beats">${l}</button>`).join('')}</div><span class="fix" data-w="Every half beat" id="every"></span>`
 :`<svg class="knob" id="kn-${k}" viewBox="0 0 42 42" tabindex="0" role="slider" aria-valuemin="1" aria-valuemax="5" aria-label="${NAMES[k]} sensitivity"><path class="tr" d="${arc(1)}"/><path class="va"/><circle class="cap" cx="21" cy="21" r="12.500"/><path class="pt"/></svg><span class="fix" data-w="Balanced" id="am-${k}"></span>`}</div></div>`).join('')
 +'<div class="act"><button class="fix" data-w="Add 888 markers" id="go"></button><button id="wipe" hidden><svg width="16" height="16"><path d="M2.500 4.500h11M6 4.500V2.500h4v2M4 4.500l.7 9h6.600l.7-9M6.700 7v4M9.300 7v4"/></svg></button></div>';

let W=0,H=0,hovK=null;const laneTop=()=>H-LA*4,laneY=k=>laneTop()+K.indexOf(k)*LA,X=t=>(t-a)/span*W,T=x=>a+x/W*span;
const pk=(b,i,e)=>{let m=0;for(i=Math.max(0,i);i<e&&i<b.length;i++)if(b[i]>m)m=b[i];return m/99};
// columnas ancladas al tiempo absoluto: al desplazarse la onda no tiembla
function outline(b,y,h,t0,sp,w){const n=Math.max(1,Math.round(sp/w*D.rate*1.25)),dt=n/D.rate,p=new Path2D(),L=[];
  for(let i=Math.floor(t0/dt)-1;i*dt<t0+sp+dt*2;i++)L.push([(i*dt-t0)/sp*w,Math.max(.35,pk(b,i*n,i*n+n)*h)]);
  p.moveTo(L[0][0],y);for(const[x,v]of L)p.lineTo(x,y-v);for(let i=L.length;i--;)p.lineTo(L[i][0],y+L[i][1]);p.closePath();return p}
/* la silueta completa, como en un DAW. Mas de una muestra por pixel: su maximo y su minimo; menos: la linea sigue cada una */
function silhouette(y,h,t0,sp,w){const{hi,lo,rate}=D.shape,n=Math.max(1,Math.round(sp/w*rate/(devicePixelRatio||1))),dt=n/rate,p=new Path2D(),L=[];
  for(let i=Math.floor(t0/dt)-1;i*dt<t0+sp+dt*2;i++){let a=0,b=0;for(let j=Math.max(0,i*n),e=Math.min(hi.length,i*n+n);j<e;j++){if(hi[j]>a)a=hi[j];if(lo[j]<b)b=lo[j]}L.push([(i*dt-t0)/sp*w,Math.max(.35,a/127*h),Math.max(.35,-b/127*h)])}
  p.moveTo(L[0][0],y);for(const[x,u]of L)p.lineTo(x,y-u);for(let i=L.length;i--;)p.lineTo(L[i][0],y+L[i][2]);p.closePath();return p}
function wave(c,y,h,t0,sp,w,glow){
  if(P.wave=='full'&&D.shape)return full(c,y,h,t0,sp,w,glow&&P.tint);
  const lo=outline(D.bands[0],y,h,t0,sp,w),mi=outline(D.bands[1],y,h*.62,t0,sp,w),hi=outline(D.bands[2],y,h*.34,t0,sp,w);
  const gr=(e,m)=>{const q=c.createLinearGradient(0,y-h,0,y+h);q.addColorStop(0,e);q.addColorStop(.5,m);q.addColorStop(1,e);return q};
  const x=t=>(t-t0)/sp*w,vis=S.marks.filter(m=>live(m)&&m.t<t0+sp&&(m.end||m.t+.3)>t0);
  const tint=(path,k,len,al)=>{for(const m of vis)if(m.k==k){const x0=x(m.t),x1=x(k=='x'?m.end:m.t+len),q=c.createLinearGradient(x0,0,x1,0);q.addColorStop(0,`rgba(${RGB[k]},${al})`);q.addColorStop(k=='x'?.75:.35,`rgba(${RGB[k]},${al*(k=='x'?.8:.55)})`);q.addColorStop(1,`rgba(${RGB[k]},0)`);
    c.save();c.beginPath();c.rect(x0,y-h-4,x1-x0,h*2+8);c.clip();c.fillStyle=q;c.fill(path);c.restore()}};
  if(P.wave=='simple'){c.fillStyle=gr(P.light,P.accent);c.fill(lo);if(glow&&P.tint){tint(lo,'x',0,.85);tint(lo,'g',.17,1);tint(lo,'s',.13,.95)}return}
  if(!P.tint)glow=false;
  c.fillStyle=gr(P.lowEdge,P.deep);c.fill(lo);if(glow){tint(lo,'x',0,.85);tint(lo,'g',.17,1)}
  c.fillStyle=gr(P.midEdge,P.accent);c.fill(mi);if(glow){tint(mi,'x',0,.45);tint(mi,'g',.12,.55);tint(mi,'s',.13,.95)}
  c.fillStyle=P.hi;c.fill(hi);if(glow)tint(hi,'s',.1,.6)}
function full(c,y,h,t0,sp,w,glow){const p=silhouette(y,h,t0,sp,w),q=c.createLinearGradient(0,y-h,0,y+h);q.addColorStop(0,P.light);q.addColorStop(.5,P.accent);q.addColorStop(1,P.light);c.fillStyle=q;c.fill(p);if(!glow)return;
  const x=t=>(t-t0)/sp*w;c.save();c.clip(p);
  for(const k of['x','g','s'])for(const m of S.marks){if(m.k!=k||!live(m)||m.t>t0+sp||(m.end||m.t+.17)<t0)continue;const x0=x(m.t),x1=x(k=='x'?m.end:m.t+(k=='g'?.17:.13)),f=c.createLinearGradient(x0,0,x1,0);f.addColorStop(0,`rgba(${RGB[k]},1)`);f.addColorStop(k=='x'?.75:.35,`rgba(${RGB[k]},.7)`);f.addColorStop(1,`rgba(${RGB[k]},0)`);c.fillStyle=f;c.fillRect(x0,y-h,x1-x0,h*2)}
  c.restore()}
function note(k,x,w,y,h,o){ // borde izquierdo = instante exacto
  g.globalAlpha=o.al??1;const r=g.createLinearGradient(x,0,x+w,0);
  if(o.ghost){g.strokeStyle=`rgba(${RGB[k]},${o.hv?.95:.38})`;g.lineWidth=1;g.beginPath();g.roundRect(x+.5,y+.5,w-1,h-1,2.5);g.stroke();if(o.hv){g.fillStyle=`rgba(${RGB[k]},.3)`;g.fill()}}
  else{r.addColorStop(0,`rgba(${RGB[k]},${o.hv?.95:.75})`);r.addColorStop(1,`rgba(${RGB[k]},${o.hv?.55:.26})`);g.fillStyle=r;g.beginPath();g.roundRect(x,y,w,h,2.5);g.fill();g.fillStyle=o.hot?'#fff':C[k];g.beginPath();g.roundRect(x,y,3,h,1.5);g.fill();
    if(o.hv&&!o.sel){g.shadowColor=C[k];g.shadowBlur=10;g.strokeStyle=C[k];g.lineWidth=1.5;g.beginPath();g.roundRect(x-1,y-1,w+2,h+2,3.5);g.stroke();g.shadowBlur=0}
    if(o.sel){g.strokeStyle='#fff';g.lineWidth=1.5;g.beginPath();g.roundRect(x-1.5,y-1.5,w+3,h+3,4);g.stroke()}}g.globalAlpha=1}
function draw(){
  const r=cv.getBoundingClientRect(),d=devicePixelRatio||1,cw=Math.round(r.width*d),ch=Math.round(r.height*d);if(!cw||!ch)return;
  if(cv.width!=cw||cv.height!=ch){cv.width=cw;cv.height=ch;ovDirty=true}W=r.width;H=r.height;g.setTransform(d,0,0,d,0,0);
  const LT=Math.max(laneTop(),OV+RU+20),wt=OV+RU,wy=(wt+LT)/2,playing=!au.paused;
  g.fillStyle=P.well;g.fillRect(0,0,W,H);
  if(ovDirty){ovc.width=cw;ovc.height=Math.round(OV*d);const c=ovc.getContext('2d');c.setTransform(d,0,0,d,0,0);wave(c,OV/2,OV/2-3,0,D.dur,W,true);ovDirty=false}
  g.drawImage(ovc,0,0,W,OV);g.fillStyle=`rgba(${P.wellRGB},.7)`;const va=Math.max(0,a/D.dur*W),vb=Math.min(W,(a+span)/D.dur*W);g.fillRect(0,0,va,OV);g.fillRect(vb,0,W,OV);
  g.strokeStyle=P.light;g.lineWidth=1.5;g.beginPath();g.roundRect(va+.75,.75,vb-va-1.5,OV-1.5,3);g.stroke();
  g.fillStyle=P.mantle;g.fillRect(0,OV,W,RU);g.font=`700 ${10.5*Z}px "Archivo UI",sans-serif`;g.textBaseline='middle';
  // compases alternos y pulsos
  const bt=60/S.bpm,bw=bt/span*W,lab=Math.max(1,Math.ceil(32/(bw*4)));
  for(let i=Math.floor((a-S.phase)/bt/4)*4,t;(t=S.phase+i*bt)<a+span;i++){const x=X(t),bar=((i%4)+4)%4==0,n=Math.floor(i/4);
    if(bar){if(n&1){g.fillStyle='rgba(255,255,255,.022)';g.fillRect(x,wt,bw*4,H-wt)}if(n>=0&&n%lab==0){g.fillStyle=P.soft;g.fillText(n+1,x+5,OV+RU/2+1)}g.fillStyle=P.tick;g.fillRect(x,OV+3,1,RU-3)}
    if(bar||bw>7){g.fillStyle=bar?`rgba(${P.lightRGB},.17)`:`rgba(${P.lightRGB},.065)`;g.fillRect(x,wt,1,H-wt)}}
  wave(g,wy,(LT-wt)/2-9,a,span,W,true);
  K.forEach((k,j)=>{const y=laneY(k);g.fillStyle=j%2?`rgba(${P.raiseRGB},.38)`:`rgba(${P.raiseRGB},.66)`;g.fillRect(0,y,W,LA);if(hovK==k){g.fillStyle=`rgba(${RGB[k]},.13)`;g.fillRect(0,y,W,LA)}g.fillStyle=P.well;g.fillRect(0,y,W,1)});
  const hm=hov&&hov.m,ny=k=>laneY(k)+(LA<24?3:5),nh=LA-(LA<24?6:9),nw=t=>clamp(t/span*W,8,30);
  for(const k of['g','s','x']){if(!on[k])continue;const L=S.marks.filter(m=>m.k==k&&(live(m)||ghost(m))).sort((p,q)=>p.t-q.t);
    L.forEach((m,i)=>{const x=X(m.t);if((m.end?X(m.end):x+40)<0||x>W+8)return;const nx=L[i+1]?X(L[i+1].t)-x-2:99,w=k=='x'?Math.max(8,X(m.end)-x):Math.max(5,Math.min(nw(.13),nx)),hv=hm==m,s=sel.has(m.id),hot=playing&&now>=m.t&&now-m.t<.12;
      if(live(m)){g.fillStyle=`rgba(${RGB[k]},${hv||s||hot?.8:.3})`;g.fillRect(x,wt,hot||s?1.5:1,ny(k)-wt)}note(k,x,w,ny(k),nh,{ghost:ghost(m),hv,sel:s,hot})})}
  if(on.b)for(const q of beats(a-.2,a+span)){const x=X(q.t),hv=hov&&hov.beat==q.i;if(!q.skip&&S.div!=0){g.fillStyle=`rgba(${RGB.b},${hv?.6:q.bar?.34:.16})`;g.fillRect(x,wt,1,laneY('b')-wt)}
    note('b',x,Math.max(1.5,Math.min(nw(.1),every()/span*W-2)),q.bar?ny('b'):ny('b')+4,q.bar?nh:nh-8,{ghost:q.skip,hv,hot:playing&&now>=q.t&&now-q.t<.1})}
  if(hov&&hov.add&&!drag){const x=X(hov.t);g.fillStyle=`rgba(${RGB[hov.add]},.7)`;g.fillRect(x,wt,1,laneY(hov.add)-wt);note(hov.add,x,nw(hov.add=='x'?1:.13),ny(hov.add),nh,{al:.7,hv:1})}
  g.font=`700 ${11*Z}px "Archivo UI",sans-serif`;K.forEach(k=>{const w=g.measureText(NAMES[k]).width+12;g.fillStyle=`rgba(${P.mantleRGB},.92)`;g.beginPath();g.roundRect(4,laneY(k)+(LA<24?3:6),w,LA-(LA<24?6:11),3);g.fill();g.fillStyle=on[k]?C[k]:P.soft;g.fillText(NAMES[k],10,laneY(k)+LA/2+1.500)});
  if(drag&&drag.box){const q=drag.box;g.fillStyle=`rgba(${P.lightRGB},.16)`;g.strokeStyle=P.light;g.lineWidth=1;g.beginPath();g.roundRect(Math.min(q.x0,q.x1),Math.min(q.y0,q.y1),Math.abs(q.x1-q.x0),Math.abs(q.y1-q.y0),2);g.fill();g.stroke()}
  const px=X(now);if(px>-8&&px<W+8){if(playing){const q=g.createLinearGradient(px-46,0,px,0);q.addColorStop(0,'rgba(255,255,255,0)');q.addColorStop(1,'rgba(255,255,255,.13)');g.fillStyle=q;g.fillRect(px-46,wt,46,H-wt)}
    g.fillStyle='#fff';g.fillRect(px-.75,OV+6,1.5,H-OV);g.beginPath();g.moveTo(px-6,OV+2);g.lineTo(px+6,OV+2);g.lineTo(px+6,OV+8);g.lineTo(px,OV+14);g.lineTo(px-6,OV+8);g.fill()}
  g.fillStyle='#fff';g.fillRect(now/D.dur*W-.75,0,1.5,OV);
  const q=Math.max(0,(now-S.phase)/bt+1e-6);$('pos').textContent=`${Math.floor(q/4)+1}.${Math.floor(q%4)+1}`;$('time').textContent=`${Math.floor(now/60)}:${(now%60).toFixed(2).padStart(5,'0')}`}
function hint(){const nx=S.src=='file'?0:S.marks.filter(m=>m.k=='x'&&m.auto).length;let s;
  if(Date.now()<msgT)s=msg;else if(!ready)s=`AeBeat reads the song from the ${Host.place} you have open.`;else if(sel.size>1)s=`${sel.size} markers selected. Drag to move them, Delete to remove them.`;
  else if(hov&&hov.m)s=ghost(hov.m)?'Weak detection. Click to add it.':'Drag to move. Right-click to remove.';
  else if(hov&&hov.beat!=null)s='Drag to shift the whole beat grid. Right-click to skip this beat.';
  else if(hov&&hov.add)s=`Click to add ${hov.add=='x'?'an':'a'} ${ONE[hov.add]}. Drag to select several.`;
  else if(hov&&hov.offLane)s=`${NAMES[hov.offLane]} are off. Click to turn them on.`;
  else s=nx?`This track sounds edited: ${nx} sound-effect ${nx==1?'impact':'impacts'} found. For the best results, analyze the clean song.`:'Click a lane to add a marker, or press H, S or I while the song plays.';
  $('say').classList.toggle('msg',Date.now()<msgT);if($('say').textContent!=s)$('say').textContent=s}
setInterval(hint,700);
function ui(){ovDirty=true;let n=0;for(const k of K){const c=k=='b'?beats().filter(q=>!q.skip).length:S.marks.filter(m=>m.k==k&&(live(m)||!on[k]&&!m.off&&(m.me||(k=='x'||m.n<=sens[k])&&(!m.ex||inside)))).length;if(on[k])n+=c;$('n-'+k).textContent=c;$('mod-'+k).classList.toggle('off',!on[k]);$('on-'+k).setAttribute('aria-pressed',!!on[k])}
  for(const k of['g','s']){const v=(sens[k]-1)/4,e=$('kn-'+k),n=(135+270*v)*Math.PI/180;e.querySelector('.va').setAttribute('d',v?arc(v):'');e.querySelector('.pt').setAttribute('d',`M${21+5*Math.cos(n)} ${21+5*Math.sin(n)}L${21+10*Math.cos(n)} ${21+10*Math.sin(n)}`);e.setAttribute('aria-valuenow',sens[k]);e.setAttribute('aria-valuetext',AMT[sens[k]]);$('am-'+k).textContent=AMT[sens[k]]}
  document.querySelectorAll('#mod-b .seg button').forEach(b=>b.setAttribute('aria-checked',+b.dataset.v==S.div));$('every').textContent=S.div==.5?'Every half beat':S.div==1?'Every beat':S.div==4?'Every bar':'Every 2 beats';
  $('from').hidden=!D.cues||!ready;if(D.cues){$('from').firstElementChild.textContent=D.cues.app;document.querySelectorAll('#from button').forEach(b=>b.setAttribute('aria-checked',b.dataset.v==S.src))}document.body.classList.toggle('given',S.src=='file');
  $('inside').setAttribute('aria-checked',inside);$('go').textContent=ready?`Add ${n} ${n==1?'marker':'markers'}`:"Add markers";$("go").disabled=!n||!ready||working;$('wipe').disabled=working;$('undo').disabled=!hist.length;$('redo').disabled=!fut.length;if(document.activeElement!=$('bpm'))$('bpm').value=S.bpm.toFixed(1);hint();wake()}
function snap(t,r=.045){if(!pressed('snap'))return clamp(t,0,D.dur);let best=t,v=6;for(let d=-r;d<=r;d+=1/D.rate){const i=Math.round((t+d)*D.rate);let q=0;for(const b of D.bands)q+=Math.max(0,pk(b,i,i+5)-pk(b,i-6,i-1))*99;q-=Math.abs(d)*60;if(q>v){v=q;best=i/D.rate}}return clamp(best,0,D.dur)}
const PAD=()=>72/(W||900)*span,A=v=>clamp(v,-PAD(),Math.max(-PAD(),D.dur-span));
const at=e=>{const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,z=y>=laneTop();return{x,y,t:T(x),zone:y<OV?'over':z?'lane':'wave',k:z?K[clamp(Math.floor((y-laneTop())/LA),0,3)]:null}};
function pick(p){if(!p.k||p.k=='b'||!on[p.k])return null;let best=null,bd=9;for(const m of S.marks)if(m.k==p.k&&(live(m)||ghost(m))){const x=X(m.t);let d=p.x<x?(x-p.x)*1.5:Math.max(0,p.x-x)*.8,end=false;if(ghost(m))d+=1;
  if(m.k=='x'){const e=Math.abs(X(m.end)-p.x);if(e<7){d=e;end=true}else if(p.x>=x&&p.x<X(m.end))d=2}if(d<bd){bd=d;best={m,end}}}return best}
const pickB=p=>p.k=='b'&&on.b?beats(a-1,a+span).map(q=>({q,d:Math.abs(X(q.t)+3-p.x)})).filter(q=>q.d<9).sort((u,v)=>u.d-v.d)[0]?.q:null;
function add(k,t,r){save();t=snap(t,r);let m=S.marks.find(m=>m.k==k&&Math.abs(m.t-t)<.03);if(m){m.me=1;m.off=0}else{m={id:++uid,t,k,n:1,me:1};if(k=='x')m.end=Math.min(D.dur,t+1);S.marks.push(m)}on[k]=1;sel=new Set([m.id]);tell(`Added ${k=='x'?'an':'a'} ${ONE[k]} at ${m.t.toFixed(2)} s`);ui()}
function drop(m){if(m.auto){m.off=1;m.me=0}else S.marks=S.marks.filter(q=>q!=m);sel.delete(m.id)}
function removeSel(){const L=S.marks.filter(m=>sel.has(m.id));if(!L.length)return;save();L.forEach(drop);tell(`Removed ${L.length} ${L.length==1?'marker':'markers'}`);ui()}
function step(f,t){if(!f.length)return;const u=f==hist;t.push(keep());S=JSON.parse(f.pop());sel.clear();tell(u?'Undid the last change':'Redid the change');ui()}
const undo=()=>step(hist,fut),redo=()=>step(fut,hist);
function erase(p){const b=pickB(p),f=pick(p);if(!(b&&!b.skip)&&!(f&&live(f.m)))return;if(!drag.n){save();drag.n=0}b?S.skip.push(b.i):drop(f.m);drag.n++;tell(`Removed ${drag.n} ${drag.n==1?'marker':'markers'}`);ui()}
function setSrc(v){if(!D.cues||v==S.src||working)return;save();S=fresh(v,S.div);sel.clear();hov=null;const n=S.marks.filter(live).length;tell(v=='file'?`Back to the ${n} ${n==1?'marker':'markers'} from ${D.cues.app=='FL Studio'?'FL Studio':'the file'}`:`Found ${n} markers. Undo brings yours back.`,4000);ui()}
document.querySelectorAll('#from button').forEach(b=>b.onclick=()=>setSrc(b.dataset.v));
function setBpm(v){v=clamp(+v.toFixed(2),30,400);if(v==S.bpm)return;S.bpm=v;S.skip=[];ui()}
/* reproduccion: reloj propio corregido poco a poco, porque currentTime avanza a saltos */
let clk=0,clkP=0,raf=0,prev=0;
function seek(t){now=clk=clamp(t,0,D.dur);clkP=performance.now();au.currentTime=now;wake()}
function frame(p){raf=0;const dt=Math.min(.1,(p-(prev||p))/1000);prev=p;let more=false;
  if(!au.paused){const last=now;clk+=(p-clkP)/1000*au.playbackRate;clkP=p;const e=au.currentTime-clk;clk=Math.abs(e)>.12?au.currentTime:clk+e*Math.min(1,dt*3);now=clamp(Math.max(clk,Math.abs(e)>.12?0:last),0,D.dur);more=true;
    if(pressed('click')){for(const m of S.marks)if(live(m)&&m.t>last&&m.t<=now)beep(m.k);if(on.b)for(const q of beats(last,now))if(!q.skip&&q.t>last)beep('b')}
    if(pressed('follow')&&!aim){let r=(now-a)/span;if(r>FOLLOW)r=FOLLOW+(r-FOLLOW)*Math.exp(-dt*6);else if(r<0)r*=Math.exp(-dt*8);a=A(now-r*span)}}
  if(aim){const f=1-Math.exp(-dt*16),s0=span;span*=Math.pow(aim.span/span,f);if(aim.t!=null){const an=aim.play?now:aim.t,r=aim.play?(now-a)/s0:aim.r;a=an-r*span}else a+=(aim.a-a)*f;a=A(a);
    if(Math.abs(aim.span/span-1)<.002&&(aim.t!=null||Math.abs(aim.a-a)<span*.0005)){span=aim.span;aim=null}more=true}
  draw();if(more)raf=requestAnimationFrame(frame);else prev=0}
function wake(){if(!raf)raf=requestAnimationFrame(frame)}
function zoom(f,t){const base=aim&&aim.t!=null?aim.span:span,fl=!au.paused&&pressed('follow');if(t==null)t=now>=a&&now<=a+span?now:a+span/2;aim={span:clamp(base*f,.5,D.dur*1.1),t,r:(t-a)/span,play:fl};wake()}
function look(v,quick){v=A(v);if(!au.paused&&pressed('follow'))$('follow').setAttribute('aria-pressed',false);if(quick){a=v;aim=null}else aim={a:v,span};wake()}
const MAC=/^Mac/.test(navigator.platform);if(MAC)for(const i of['undo','redo'])$(i).title=$(i).title.replace('Ctrl','Cmd');
/* un trackpad manda decenas de avisos chiquitos: se juntan hasta completar un paso de rueda */
let roll=0,rollT=0;const notch=e=>{const n=Date.now();if(n-rollT>250||roll*e.deltaY<0)roll=0;rollT=n;roll+=e.deltaY*(e.deltaMode?33:1);if(Math.abs(roll)<30)return 0;const s=Math.sign(roll);roll=0;return s};
cv.oncontextmenu=e=>e.preventDefault();
cv.onpointerdown=e=>{if(!ready||working)return;const p=at(e);try{cv.setPointerCapture(e.pointerId)}catch(_){}cv.focus({preventScroll:true});
  if(p.zone=='over'){drag={pan:1};return look(p.x/W*D.dur-span/2)}
  if(e.button==1){drag={hand:p.x,a0:a};return}if(e.button==2||e.altKey||MAC&&e.ctrlKey){drag={erase:1};return erase(p)}if(e.button)return;
  if(p.zone=='wave'){sel.clear();drag={seek:1};seek(p.t);return ui()}
  if(!on[p.k]){on[p.k]=1;return ui()}
  if(p.k=='b'){const b=pickB(p);if(b&&b.skip){save();S.skip=S.skip.filter(i=>i!=b.i);return ui()}if(b)drag={grid:p.x,ph:S.phase};return}
  const f=pick(p);if(!f){drag={empty:p};return}
  if(ghost(f.m)){save();f.m.me=1;f.m.off=0;sel=new Set([f.m.id]);tell(`Added ${f.m.k=='x'?'an':'a'} ${ONE[f.m.k]} at ${f.m.t.toFixed(2)} s`);return ui()}
  if(e.shiftKey)sel.has(f.m.id)?sel.delete(f.m.id):sel.add(f.m.id);else if(!sel.has(f.m.id))sel=new Set([f.m.id]);
  drag={move:f,x:p.x,from:S.marks.filter(m=>sel.has(m.id)).map(m=>[m,m.t,m.end])};ui()};
cv.onpointermove=e=>{if(!ready||working)return;const p=at(e);
  if(!drag){const f=pick(p),b=pickB(p);hovK=p.k;hov=f?{m:f.m}:b?{beat:b.i}:p.k&&!on[p.k]?{offLane:p.k}:p.k&&p.k!='b'?{add:p.k,t:snap(p.t)}:null;cv.style.cursor=f?(ghost(f.m)?'pointer':'ew-resize'):b?'ew-resize':p.k&&!on[p.k]?'pointer':p.k&&p.k!='b'?'copy':p.zone=='over'?'grab':'default';hint();return wake()}
  if(drag.pan)return look(p.x/W*D.dur-span/2,1);if(drag.hand!=null)return look(drag.a0-(p.x-drag.hand)/W*span,1);if(drag.erase)return erase(p);if(drag.seek)return seek(p.t);
  if(drag.grid!=null){if(!drag.go&&Math.abs(p.x-drag.grid)<3)return;if(!drag.go){save();drag.go=1}S.phase=drag.ph+(p.x-drag.grid)/W*span;return ui()}
  if(drag.empty){const o=drag.empty;if(Math.abs(p.x-o.x)+Math.abs(p.y-o.y)<5&&!drag.box)return;const q=drag.box={x0:o.x,y0:o.y,x1:p.x,y1:clamp(p.y,laneTop(),H-1)};hov=null;
    const t0=T(Math.min(q.x0,q.x1)),t1=T(Math.max(q.x0,q.x1)),y0=Math.min(q.y0,q.y1),y1=Math.max(q.y0,q.y1);sel=new Set(S.marks.filter(m=>live(m)&&m.t>=t0&&m.t<=t1&&laneY(m.k)+LA>y0&&laneY(m.k)<y1).map(m=>m.id));hint();return wake()}
  if(drag.move){if(!drag.go&&Math.abs(p.x-drag.x)<3)return;if(!drag.go){save();drag.go=1}const dt=(p.x-drag.x)/W*span,v=drag.move;if(v.end)v.m.end=clamp(p.t,v.m.t+.1,D.dur);else for(const[m,t,en]of drag.from){m.t=clamp(t+dt,0,D.dur);if(en)m.end=Math.min(D.dur,m.t+en-t);m.me=1;m.auto=0}wake()}};
cv.onpointerup=()=>{const q=drag;drag=null;if(!q)return;if(q.empty&&!q.box)return add(q.empty.k,q.empty.t);
  if(q.grid!=null&&q.go){const e=every(),t=S.phase+Math.ceil(-S.phase/e)*e;S.phase+=snap(t)-t;tell('Shifted the beat grid')}
  if(q.go&&q.move&&!q.move.end){const l=q.move.m,d=snap(l.t)-l.t;for(const[m]of q.from){m.t=clamp(m.t+d,0,D.dur);if(m.end)m.end=Math.min(D.dur,m.end+d)}tell(q.from.length>1?`Moved ${q.from.length} markers`:`Moved to ${l.t.toFixed(2)} s`)}ui()};
cv.onpointercancel=()=>{drag=null;ui()};
cv.onpointerleave=()=>{if(!drag){hov=hovK=null;hint();wake()}};
cv.addEventListener('wheel',e=>{e.preventDefault();if(e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))look((aim&&aim.a!=null?aim.a:a)+(e.deltaX||e.deltaY)/500*span);else zoom(Math.exp(clamp(e.deltaY*(e.ctrlKey?.01:e.deltaMode?.075:.00223),-.45,.45)),at(e).t)},{passive:false});
function beep(k){try{actx=actx||new AudioContext();const o=actx.createOscillator(),v=actx.createGain(),t=actx.currentTime;o.frequency.value={g:1100,s:3000,x:420,b:1900}[k];v.gain.setValueAtTime(k=='b'?.25:.5,t);v.gain.exponentialRampToValueAtTime(.001,t+(k=='x'?.25:.05));o.connect(v).connect(actx.destination);o.start(t);o.stop(t+.3)}catch(_){}}
const icon=()=>{$('play').innerHTML=au.paused?'<svg width="18" height="18"><path d="M5.500 2.500v13l10.500-6.500z"/></svg>':'<svg width="18" height="18"><path d="M4 3h3.500v12H4zM10.500 3H14v12h-3.500z"/></svg>';$('play').setAttribute('aria-label',au.paused?'Play':'Pause')};
function play(){if(au.paused){if(now>=D.dur-.05)seek(0);au.muted=false;au.volume=.85;au.play().catch(e=>tell('Playback failed: '+e.message))}else au.pause()}
au.onplaying=()=>{icon();clk=now=au.currentTime;clkP=performance.now();wake()};au.onpause=()=>{icon();wake()};
$('play').onclick=play;$('home').onclick=()=>{seek(0);aim={a:-PAD(),span};wake()};$('undo').onclick=undo;$('redo').onclick=redo;
for(const i of['snap','click','follow'])$(i).onclick=()=>{$(i).setAttribute('aria-pressed',!pressed(i));wake()};
for(const k of K)$('on-'+k).onclick=()=>{on[k]=!on[k];ui()};$('inside').onclick=()=>{inside=!inside;ui()};
document.querySelectorAll('#mod-b .seg button').forEach(b=>b.onclick=()=>{save();S.div=+b.dataset.v;S.skip=[];on.b=1;ui()});
const vdrag=(el,get,set,px)=>{el.addEventListener('pointerdown',e=>{if(document.activeElement==el&&el.tagName=='INPUT')return;const y=e.clientY,v=get();let go=0;if(el.tagName=='INPUT')e.preventDefault();else el.focus();
  const mv=q=>{if(!go&&Math.abs(q.clientY-y)<3)return;go||(go=1,el.tagName=='INPUT'&&save());set(v+(y-q.clientY)/px)},up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(!go&&el.tagName=='INPUT'){el.focus();el.select()}};addEventListener('pointermove',mv);addEventListener('pointerup',up)})};
for(const k of['g','s']){const set=v=>{v=clamp(Math.round(v),1,5);if(v!=sens[k]){sens[k]=v;on[k]=1;ui()}};vdrag($('kn-'+k),()=>sens[k],set,16);$('kn-'+k).addEventListener('wheel',e=>{e.preventDefault();set(sens[k]-notch(e))},{passive:false});
  $('kn-'+k).onkeydown=e=>{const s={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1}[e.key];if(s){e.preventDefault();e.stopPropagation();set(sens[k]+s)}}}
const B=$('bpm');vdrag(B,()=>S.bpm,v=>setBpm(Math.round(v*10)/10),6);B.addEventListener('wheel',e=>{e.preventDefault();setBpm(S.bpm-notch(e)*.1);B.value=S.bpm.toFixed(1)},{passive:false});
B.onchange=()=>{const v=parseFloat(B.value.replace(',','.'));if(v>0){save();setBpm(v)}B.value=S.bpm.toFixed(1)};B.onkeydown=e=>{e.stopPropagation();if(e.key=='Enter'||e.key=='Escape')B.blur()};
$('half').onclick=()=>{save();setBpm(S.bpm/2)};$('dbl').onclick=()=>{save();setBpm(S.bpm*2)};
$('go').onclick=send;$('wipe').onclick=wipe;if(window.Host){$('wipe').hidden=false;$('wipe').title=`Remove AeBeat's markers from the ${Host.place}`;$('wipe').setAttribute('aria-label',$('wipe').title)}$('load').onclick=$('start').onclick=analyze;$('load').hidden=!window.Host;if(window.Host)$('e-text').textContent=Host.intro+' It finds the hits, the snares and the tempo.';
addEventListener('keydown',e=>{if($('prefs').open||!ready||working)return;const c=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
  if(mod&&c=='z'){e.preventDefault();e.shiftKey?redo():undo()}else if(mod&&c=='y'){e.preventDefault();redo()}else if(mod&&c=='a'){e.preventDefault();sel=new Set(S.marks.filter(live).map(m=>m.id));hint();wake()}else if(mod)return;
  else if(e.code=='Space'){e.preventDefault();if(!e.repeat)play()}else if(e.key=='Delete'||e.key=='Backspace')removeSel();else if(e.key=='Escape'){sel.clear();ui()}
  else if({h:1,s:1,i:1}[c]&&!e.repeat)add({h:'g',s:'s',i:'x'}[c],now,.09);
  else if((e.key=='ArrowLeft'||e.key=='ArrowRight')&&sel.size){e.preventDefault();save();const d=e.key=='ArrowLeft'?-.01:.01;S.marks.forEach(m=>{if(sel.has(m.id)){m.t=clamp(m.t+d,0,D.dur);if(m.end)m.end=clamp(m.end+d,0,D.dur);m.me=1;m.auto=0}});tell(`Nudged ${d*1000} ms`);ui()}});
addEventListener('keyup',e=>{if(e.code=='Space')e.preventDefault()});
/* el panel es una pagina por dentro, pero no debe portarse como navegador: sin menu, sin recargar (se perderia lo editado), sin imprimir ni zoom */
if(window.Host){addEventListener('contextmenu',e=>e.preventDefault());
  addEventListener('wheel',e=>{if(e.ctrlKey)e.preventDefault()},{passive:false});
  addEventListener('keydown',e=>{const mod=e.ctrlKey||e.metaKey,side=e.key=='ArrowLeft'||e.key=='ArrowRight';
    if(/^(F3|F5|F7|F12|Browser\w+)$/.test(e.key)||e.altKey&&side||mod&&/^[rpsfgujondh0+=_-]$/i.test(e.key)||mod&&e.shiftKey&&/^[icj]$/i.test(e.key))e.preventDefault()},true)}
/* soltar un archivo encima no debe sacar al panel de su pagina */
for(const n of['dragover','drop'])addEventListener(n,e=>e.preventDefault());
let told=0;addEventListener('error',()=>{if(!told++)tell('Something went wrong. Your markers are still here.')});
function fit(){const w=document.documentElement.clientWidth,z=Math.max(.75,Math.min(P.size,w/340,innerHeight/470));Z=z;const h=innerHeight/z,low=h<560,tiny=low&&w/z<=700;OV=Math.round((tiny?14:low?20:28)*z);RU=Math.round((low?17:20)*z);LA=Math.round((low?21:27)*z);document.documentElement.style.setProperty('--ui',z);
  for(const[c,q]of[['w960',960],['w700',low?790:700],['w620',low?700:620],['w400',400]])document.body.classList.toggle(c,w/z<=q);document.body.classList.toggle('short',low);ovDirty=true;wake()}
window.Panel={restyle(t){P={...t,lightRGB:t.rgb(t.light),raiseRGB:t.rgb(t.raise),wellRGB:t.rgb(t.well),mantleRGB:t.rgb(t.mantle),tick:t.mix(t.line,t.soft,.2),lowEdge:t.mix(t.accent,t.deep,.32),midEdge:t.mix(t.light,t.accent,.3),hi:t.mix(t.text,'#ffffff',.4)};
  for(const k of K){C[k]=t.lane[k];RGB[k]=t.rgb(C[k]).join();$('mod-'+k).style.setProperty('--c',C[k]);$('mod-'+k).style.setProperty('--cg',`rgba(${RGB[k]},.38)`)}fit()}};
Settings.start();addEventListener('resize',fit);if(D.audio)au.src=D.audio;title();
document.fonts.ready.then(()=>wake());icon();let born=0;new ResizeObserver(()=>{ovDirty=true;if(!born&&cv.clientWidth){born=1;W=cv.clientWidth;a=-PAD()}wake()}).observe(cv);ui();
