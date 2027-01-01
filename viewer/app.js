// Robot viewer. The model is export/robot.glb (one named node per part); parts.js holds names, part numbers and confidence for each node id.
{
const $=i=>document.getElementById(i), T=THREE, P=window.ROBOT_PARTS||[], PH=window.ROBOT_PHOTOS||[], esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const main=document.querySelector('main'), cv=$('c');
const R=new T.WebGLRenderer({canvas:cv,antialias:true,alpha:true,preserveDrawingBuffer:true}); R.setPixelRatio(Math.min(devicePixelRatio,2)); R.outputEncoding=T.sRGBEncoding; R.toneMapping=T.ACESFilmicToneMapping; R.toneMappingExposure=.62; R.shadowMap.enabled=true; R.shadowMap.type=T.PCFSoftShadowMap; R.shadowMap.autoUpdate=false; R.localClippingEnabled=true;
const S=new T.Scene(), cam=new T.PerspectiveCamera(32,1,.02,20), ctl=new T.OrbitControls(cam,cv); ctl.enableDamping=true; ctl.dampingFactor=.12; ctl.screenSpacePanning=true; ctl.minDistance=.06; ctl.maxDistance=6;
const pm=new T.PMREMGenerator(R); S.environment=pm.fromScene(new T.RoomEnvironment(),.03).texture;
const sun=new T.DirectionalLight(0xfff6ea,1.9); sun.position.set(-.7,1.6,-.9); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048); Object.assign(sun.shadow.camera,{left:-.6,right:.6,top:.6,bottom:-.6,near:.2,far:4}); sun.shadow.bias=-.0004; sun.shadow.normalBias=.0008; S.add(sun,sun.target);
const V=(x,y,z)=>new T.Vector3(x/1000,z/1000,-y/1000);                       // robot frame (mm: right, forward, up) -> scene
const floor=new T.Mesh(new T.PlaneGeometry(8,8),new T.ShadowMaterial({opacity:.32})); floor.rotation.x=-Math.PI/2; floor.position.y=-.03495; floor.receiveShadow=true; S.add(floor);
const items=[], root=new T.Group(); S.add(root); let dirty=2, sel=[], mode='real', tool='', photo=null, spin=false, th=0, up=0, measure=[], size=null;
const redraw=(sh)=>{dirty=2; if(sh)R.shadowMap.needsUpdate=true};
// ---- loading: over http the .glb with a progress bar, from disk (file://) the same bytes from model.js
const bar=f=>{$('lb').style.width=100*f+'%'};
async function bytes(){
  if(location.protocol.startsWith('http'))try{
    const r=await fetch('robot.glb'); if(!r.ok)throw 0; const n=+r.headers.get('Content-Length')||7.4e6, rd=r.body.getReader(), ch=[]; let g=0;
    for(;;){const {done,value}=await rd.read(); if(done)break; ch.push(value); g+=value.length; bar(Math.min(1,g/n)); $('lt').textContent='Loading the model, '+(g/1e6).toFixed(1)+' MB'}
    return await new Blob(ch).arrayBuffer()
  }catch(e){}
  await new Promise((ok,no)=>{const s=document.createElement('script'); s.src='model.js'; s.onload=ok; s.onerror=no; document.head.append(s)}); bar(.7);
  const b=atob(window.ROBOT_GLB), u=new Uint8Array(b.length); for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i); window.ROBOT_GLB=null; return u.buffer
}
bytes().then(b=>new Promise((ok,no)=>new T.GLTFLoader().parse(b,'',ok,no))).then(start).catch(e=>{console.error(e); $('lt').textContent='The model could not be loaded. Keep all files of the viewer folder together and reload.'});
const HI=new T.MeshStandardMaterial({color:0x0a84ff,emissive:0x0050d0,emissiveIntensity:.5,roughness:.5});
const CONF={measured:['Seen in the photos or video, or confirmed by the builder',0xa9a59d],inferred:['Hidden: worked out from what it connects to, or mirrored',0xffb000],approx:['Shape or position is approximate',0xe0218a]};
const CM={}; for(const k in CONF)CM[k]=new T.MeshStandardMaterial({color:CONF[k][1],roughness:.55,metalness:.1});
const GX={'Drivetrain/right':[190,0,-10],'Drivetrain/left':[-190,0,-10],'Chassis bars':[0,40,-150],'Rear':[0,-60,0],'Diagonals':[0,-60,230],'Lift/layer 1 (fixed)':[0,-90,60],'Lift/layer 2':[0,-170,110],'Lift/layer 3':[0,-250,160],'Lift/carriage':[0,-330,20],'Lift/winch':[0,60,130],'Lower roller':[0,190,20],'Hood':[0,170,250],'Chute':[0,300,40],'Electronics':[-330,0,60]};
function start(g){
  const m=g.scene; root.add(m); const seen=new Set();
  m.traverse(o=>{ if(o.userData.id===undefined)return; const i=o.userData.id, d=P[i]; items[i]={id:i,d,o,p0:o.position.clone(),q0:o.quaternion.clone(),me:[],vis:true} });
  items.forEach(it=>{ it.o.traverse(x=>{ if(!x.isMesh)return; x.userData.it=it; it.me.push(x); x.userData.m=x.material; x.castShadow=!x.material.transparent; x.receiveShadow=true; if(!seen.has(x.material)){seen.add(x.material); x.material.envMapIntensity=x.material.metalness>.5?1.15:.9} }) });
  m.updateMatrixWorld(true);
  const gb={}; items.forEach(it=>{ const b=new T.Box3().setFromObject(it.o), c=b.getCenter(new T.Vector3()); it.c=new T.Vector3(c.x*1000,-c.z*1000,c.y*1000); it.b=b; (gb[it.d.g]||(gb[it.d.g]=new T.Box3())).union(b) });
  items.forEach(it=>{ const c=gb[it.d.g].getCenter(new T.Vector3()), q=new T.Vector3(c.x*1000,-c.z*1000,c.y*1000), k=it.c.clone().sub(q), dr=it.d.g.startsWith('Drive');
    const e=new T.Vector3(...(GX[it.d.g]||[0,0,0])).add(new T.Vector3(k.x*(dr?2.6:.9),k.y*(dr?.25:.6),k.z*(dr?.25:.35)));
    if(/^(screw|screwr|nylock)/.test(it.d.k)){ const a=new T.Vector3(0,0,1).applyQuaternion(it.q0); e.addScaledVector(a,it.d.k[0]=='s'?34:26) } it.e=e });
  const bb=new T.Box3(); items.forEach(it=>{if(it.d.g!='Electronics')bb.union(it.b)}); size=bb; const s=window.ROBOT_SIZE||[0,0,0], inch=v=>(v/25.4).toFixed(1);
  $('sum').textContent=`Partially built VEX V5 robot, rebuilt from photos and video. ${items.length} parts, ${inch(s[0])} in wide, ${inch(s[1])} deep, ${inch(s[2])} tall.`;
  sun.target.position.copy(bb.getCenter(new T.Vector3())); tree(); rig(); view('Hero',0); R.shadowMap.needsUpdate=true; $('load').remove(); window.VIEW={items,cam,ctl,S,R,select,view,shot,tools:TOOL,redraw,ready:true};
}
// ---- motion: every turning part gets a pivot line (robot X axis through y,z) and a ratio from the tooth counts; the winch turns with the lift, not with the wheels
const LF=window.ROBOT_LIFT||[0,0,1,0], lv=new T.Vector3(...LF.slice(0,3));
function rig(){
  const by=n=>items.filter(i=>i.d.n.startsWith(n)); const set=(l,c,r)=>l.forEach(i=>i.sp=[c.y,c.z,r]);
  items.forEach(i=>{if(i.d.t)i.sp=i.d.t});                       // drivetrain parts carry their own axis (y, z) and speed relative to the wheels
  for(const [n,r] of [['upper',1],['lower',-1]]){ const c=by(`${n} winch shaft`)[0].c, l=[...by(`${n} winch shaft`),...by(`36T HS winch gear ${n}`),...by(`winch clamp collar ${n}`)]; set(l,c,r); l.forEach(i=>i.w=1) }
  const c=by('roller shaft')[0].c; set([...by('roller shaft'),...by('sprocket '),...by('roller band'),...by('roller spacer tube'),...by('roller collar')],c,1.5);
}
const X=new T.Vector3(1,0,0), qa=new T.Quaternion(), va=new T.Vector3();
function place(){ const k=+$('ex').value, e=k*k*(3-2*k);
  for(const it of items){ const o=it.o; o.position.copy(it.p0); o.quaternion.copy(it.q0);
    const a=it.w?up/8:th; if(it.sp&&a){ const [y,z,r]=it.sp; qa.setFromAxisAngle(X,-a*r); va.set(it.p0.x,it.p0.y-y,it.p0.z-z).applyQuaternion(qa); o.position.set(va.x,va.y+y,va.z+z); o.quaternion.copy(qa).multiply(it.q0) }
    if(up&&it.d.l)o.position.addScaledVector(lv,up*it.d.l); if(e)o.position.addScaledVector(it.e,e) }
  floor.visible=e<.02&&!photo; redraw(true) }
// ---- looks
function paint(){ const on=new Set(sel); for(const it of items){ it.o.visible=it.vis; for(const x of it.me)x.material=on.has(it)?HI:mode=='conf'?CM[it.d.c]:x.userData.m } $('key').style.display=mode=='conf'?'block':'none'; redraw(true) }
$('key').innerHTML=Object.entries(CONF).map(([k,[t,c]])=>`<div><i style="background:#${c.toString(16).padStart(6,'0')}"></i>${t} (${P.filter(p=>p.c==k).length})</div>`).join('');
// ---- views
const VW={Hero:[-1.05,.85,.55],Front:[0,1,.08],Left:[-1,0,.06],Right:[1,0,.06],Rear:[0,-1,.12],Top:[0,-.001,1]}; let fly=null;
function frame(list){ const b=new T.Box3(); list.forEach(i=>b.union(new T.Box3().setFromObject(i.o))); return b }
function goto(pos,tgt,ms){ if(!ms||matchMedia('(prefers-reduced-motion:reduce)').matches){cam.position.copy(pos); ctl.target.copy(tgt); ctl.update(); redraw(); return} fly={t:performance.now(),ms,p:cam.position.clone(),g:ctl.target.clone(),pos,tgt}; redraw() }
function view(n,ms=600,list){ leave(); const l=list||items.filter(i=>i.vis), b=frame(l.length?l:items), c=b.getCenter(new T.Vector3()), r=b.getBoundingSphere(new T.Sphere()).radius, d=VW[n]?V(...VW[n].map(x=>x*1000)).normalize():cam.position.clone().sub(ctl.target).normalize(); const f=Math.min(1,cam.aspect), tall=!VW[n]?1:n=='Hero'?.97:1; if(VW[n]&&n!='Top')c.y-=r*.1; goto(c.clone().addScaledVector(d,r*tall/Math.sin(cam.fov*Math.PI/360)/f),c,ms) }
$('views').innerHTML=Object.keys(VW).slice(1).map(k=>`<button data-v="${k}">${k}</button>`).join(''); $('views').onclick=e=>{const v=e.target.dataset.v; if(v)view(v)};
// ---- photo match: put the camera where the phone was
function shot(i){ const same=photo===PH[i]; leave(); if(same||!PH[i]){view('Hero'); return} photo=PH[i]; $('ex').value=0; lower(); th=0; if(spin)TOOL.spin(); place(); $('photo').src=photo.src; $('photo').style.display='block'; $('mixbox').hidden=false; ctl.enabled=false; main.classList.add('photo'); fit(); marks() }
function fit(){ const W=main.clientWidth,H=main.clientHeight; R.setSize(W,H,false); cam.aspect=W/H;
  if(photo){ const p=photo,k=Math.min(W/p.w,H/p.h), im=$('photo'), r=p.R; Object.assign(im.style,{left:(W-p.w*k)/2+'px',top:(H-p.h*k)/2+'px',width:p.w*k+'px',height:p.h*k+'px',opacity:1-$('mix').value}); cam.fov=2*Math.atan(H/k/2/p.f)*180/Math.PI;
    const a=v=>V(...v).multiplyScalar(1000), x=a(r[0]), y=a(r[1]).negate(), z=a(r[2]).negate(); cam.position.copy(V(...p.C)); cam.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z)); cam.updateMatrixWorld() }
  else cam.fov=32; cam.updateProjectionMatrix(); redraw() }
function leave(){ if(!photo)return; photo=null; ctl.enabled=true; main.classList.remove('photo'); $('photo').style.display='none'; $('mixbox').hidden=true; cam.fov=32; cam.updateProjectionMatrix(); const f=new T.Vector3(0,0,-1).applyQuaternion(cam.quaternion), c=size.getCenter(new T.Vector3()), d=Math.max(.2,c.clone().sub(cam.position).dot(f)); ctl.target.copy(cam.position).addScaledVector(f,d); ctl.update(); place(); marks() }
$('mix').oninput=()=>{$('photo').style.opacity=1-$('mix').value}; $('shots').innerHTML=PH.map((p,i)=>`<button data-i="${i}" aria-pressed="false"><img src="${p.src}" alt="">${esc(p.n)}</button>`).join(''); $('shots').onclick=e=>{const b=e.target.closest('button'); if(b)shot(+b.dataset.i)};
// ---- tools
const TOOL={
  photos(){ const s=$('shots'), on=s.style.display!='flex'; s.style.display=on?'flex':'none'; if(on&&!photo)shot(0); else if(!on)leave(); marks() },
  section(){ const b=$('cutbox'); b.hidden=!b.hidden; slice() },
  spin(){ spin=!spin; if(!spin){th=0; place()} marks(); redraw() },
  measure(){ tool=tool=='measure'?'':'measure'; measure=[]; line(); hint(tool?'Click two points on the robot':''); marks() },
  conf(){ mode=mode=='conf'?'real':'conf'; paint(); marks() },
  reset(){ $('ex').value=0; lower(); $('cutbox').hidden=true; slice(); if(spin)TOOL.spin(); if(tool)TOOL.measure(); mode='real'; items.forEach(i=>i.vis=true); $('shots').style.display='none'; select([]); th=0; place(); view('Hero'); tree(); marks() }};
$('tools').innerHTML=[PH.length&&['photos','Match photos'],['section','Section'],['spin','Run gears'],['measure','Measure'],['conf','Certainty'],['reset','Reset']].filter(Boolean).map(([k,t])=>`<button data-t="${k}" aria-pressed="false">${t}</button>`).join(''); $('tools').onclick=e=>{const t=e.target.dataset.t; if(t)TOOL[t]()};
function marks(){ const st={photos:$('shots').style.display=='flex',section:!$('cutbox').hidden,spin,measure:tool=='measure',conf:mode=='conf'}; for(const b of $('tools').children)b.setAttribute('aria-pressed',!!st[b.dataset.t]); [...$('shots').children].forEach((b,i)=>b.setAttribute('aria-pressed',PH[i]===photo)) }
const plane=new T.Plane(); function slice(){ const on=!$('cutbox').hidden; if(on){ const a=+$('ax').value, b=frame(items.filter(i=>i.vis)), k=+$('cut').value, n=[new T.Vector3(1,0,0),new T.Vector3(0,0,1),new T.Vector3(0,-1,0)][a], lo=[b.min.x,b.min.z,-b.max.y][a], hi=[b.max.x,b.max.z,-b.min.y][a]; plane.normal.copy(n); plane.constant=-(lo+(hi-lo)*k) } const m=new Set(Object.values(CM).concat(HI)); items.forEach(i=>i.me.forEach(x=>m.add(x.userData.m))); m.forEach(x=>{x.clippingPlanes=on?[plane]:null; x.clipShadows=true; if(!x.transparent)x.side=on?T.DoubleSide:T.FrontSide; x.needsUpdate=true}); marks(); redraw(true) }
$('cut').oninput=$('ax').oninput=slice; $('ex').oninput=()=>{leave(); place(); if(tool)line()};
function lower(){ up=0; $('lf').value=0 }
$('lf').oninput=()=>{leave(); up=$('lf').value*LF[3]; place(); hint(up?`Each layer up ${(up/25.4).toFixed(1)} in, carriage up ${(3*up/25.4).toFixed(1)} in`:'')}; $('lf').onchange=()=>{hint(''); view('',500)}; $('liftbox').hidden=!LF[3];
const hint=t=>{$('hint').textContent=t; $('hint').style.display=t?'block':'none'};
// ---- measuring
const ml=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x0a84ff,depthTest:false})), md=[0,1].map(()=>new T.Mesh(new T.SphereGeometry(1,16,12),new T.MeshBasicMaterial({color:0x0a84ff,depthTest:false}))); ml.renderOrder=9; md.forEach(d=>{d.renderOrder=10; d.visible=false; S.add(d)}); ml.visible=false; S.add(ml);
function line(){ md.forEach((d,i)=>{d.visible=!!measure[i]; if(measure[i])d.position.copy(measure[i])}); ml.visible=measure.length==2; if(ml.visible){ml.geometry.setFromPoints(measure); const d=measure[0].distanceTo(measure[1])*1000; $('tag').textContent=`${d.toFixed(1)} mm  (${(d/25.4).toFixed(2)} in)`} redraw() }
// ---- picking
const rc=new T.Raycaster(), pt=new T.Vector2(); let dn=null;
function pick(e){ const r=cv.getBoundingClientRect(); pt.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2); rc.setFromCamera(pt,cam); const l=[]; items.forEach(i=>{if(i.vis)l.push(...i.me)}); return rc.intersectObjects(l,false).find(h=>$('cutbox').hidden||plane.distanceToPoint(h.point)>=0) }
cv.addEventListener('pointerdown',e=>{dn=[e.clientX,e.clientY]; fly=null});
cv.addEventListener('pointermove',e=>{if(photo&&dn&&Math.hypot(e.clientX-dn[0],e.clientY-dn[1])>4)leave()});
cv.addEventListener('wheel',()=>{fly=null; leave()},{passive:true});
cv.addEventListener('pointerup',e=>{ const d=dn; dn=null; if(!d||Math.hypot(e.clientX-d[0],e.clientY-d[1])>4||!items.length)return; const h=pick(e);
  if(tool=='measure'){ if(!h)return; if(measure.length==2)measure=[]; const q=h.point.clone(), g=h.object.geometry.attributes.position, v=new T.Vector3(); let best=.0022; for(const k of [h.face.a,h.face.b,h.face.c]){v.fromBufferAttribute(g,k).applyMatrix4(h.object.matrixWorld); const x=v.distanceTo(h.point); if(x<best){best=x; q.copy(v)}} measure.push(q); hint(measure.length==1?'Now click the second point':'Click again to start a new measurement'); line(); return }
  select(h?[h.object.userData.it]:[]) });
cv.addEventListener('dblclick',e=>{const h=pick(e); if(h){leave(); goto(cam.position.clone().sub(ctl.target).multiplyScalar(.5).add(h.point),h.point,500)}});
// ---- selection card
function select(l,scroll){ sel=l; paint(); const c=$('card'); c.hidden=!l.length; document.querySelectorAll('.r.on').forEach(x=>x.classList.remove('on')); if(!l.length)return; const i=l[0], d=i.d; if(!scroll&&tab==1&&!open.has(d.g)){open.add(d.g); tree()} const all=items.filter(x=>x.d.p==d.p), rw=document.querySelector(`.r[data-r="${CSS.escape(d.g+'|'+d.p)}"]`); if(rw){rw.classList.add('on'); if(!scroll)rw.scrollIntoView({block:'nearest'})}
  c.innerHTML=`<button class="x" data-a="close" aria-label="Close">×</button><h2>${esc(d.p)}</h2><dl><dt>${l.length>1?'Selected':'Role'}</dt><dd>${l.length>1?l.length+' parts':esc(d.n)}</dd><dt>VEX number</dt><dd>${d.v?esc(d.v):'none, modelled for this robot'}</dd><dt>In group</dt><dd>${esc(d.g)}</dd><dt>On robot</dt><dd>${all.length}</dd><dt>Certainty</dt><dd>${CONF[d.c][0]}</dd></dl><div class="act"><button data-a="zoom">Zoom to</button><button data-a="iso">Isolate</button><button data-a="hide">Hide</button>${all.length>l.length?`<button data-a="all">Select all ${all.length}</button>`:''}<button data-a="show">Show everything</button></div>` }
$('card').onclick=e=>{const a=e.target.dataset.a; if(!a)return; act(a)};
function act(a){ if(a=='close')select([]); if(a=='zoom'&&sel.length){const b=frame(sel), c=b.getCenter(new T.Vector3()), r=Math.max(.02,b.getBoundingSphere(new T.Sphere()).radius); leave(); goto(c.clone().addScaledVector(cam.position.clone().sub(ctl.target).normalize(),r*1.5/Math.sin(cam.fov*Math.PI/360)),c,500)}
  if(a=='iso'&&sel.length){const s=new Set(sel); items.forEach(i=>i.vis=s.has(i)); const k=sel; select([]); tree(); view('',500,k)} if(a=='hide'&&sel.length){sel.forEach(i=>i.vis=false); select([]); tree()} if(a=='all'&&sel.length)select(items.filter(i=>i.d.p==sel[0].d.p)); if(a=='show'){items.forEach(i=>i.vis=true); paint(); tree()} }
addEventListener('keydown',e=>{ if(/INPUT|SELECT/.test(e.target.tagName))return; const k=e.key.toLowerCase(); if(k=='escape'){if(tool)TOOL.measure(); else select([])} if(k=='h')act('hide'); if(k=='i')act('iso'); if(k=='a')act('show'); if(k=='f')sel.length?act('zoom'):view('Hero') });
// ---- side panel
const EYE='<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>'; let tab=1; const open=new Set();
function tree(){ const q=$('q').value.trim().toLowerCase(), hit=i=>!q||(i.d.p+' '+i.d.n+' '+(i.d.v||'')+' '+i.d.g).toLowerCase().includes(q), l=items.filter(hit);
  if(tab==2){ const m=new Map(); l.forEach(i=>{const k=i.d.p; m.has(k)?m.get(k).push(i):m.set(k,[i])}); $('list').innerHTML='<div id="bom">'+[...m].sort((a,b)=>!a[1][0].d.v-!b[1][0].d.v||a[0].localeCompare(b[0])).map(([k,a])=>`<div data-p="${esc(k)}"><b>${a.length}×</b><span>${esc(k)}</span><span class="n">${a[0].d.v?esc(a[0].d.v):'modelled'}</span></div>`).join('')+'</div>'; return }
  const G=new Map(Object.keys(GX).filter(g=>l.some(i=>i.d.g==g)).map(g=>[g,new Map()])); l.forEach(i=>{if(!G.has(i.d.g))G.set(i.d.g,new Map()); const m=G.get(i.d.g); m.has(i.d.p)?m.get(i.d.p).push(i):m.set(i.d.p,[i])});
  $('list').innerHTML=[...G].map(([g,m])=>{const a=[...m.values()].flat(), on=a.some(i=>i.vis); const op=q||open.has(g); return `<div class="g ${on?'':'off'}" data-g="${esc(g)}"><button class="tw" aria-expanded="${!!op}" aria-label="Open or close ${esc(g)}"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button><button><span>${esc(g.replace('/',', '))}</span><span class="n">${a.length}</span></button><button class="eye" aria-label="Show or hide ${esc(g)}">${EYE}</button></div>`+(op?[...m]:[]).map(([p,b])=>`<div class="r ${b.some(i=>i.vis)?'':'off'}" data-r="${esc(g+'|'+p)}"><button><span>${esc(p)}</span><span class="n">${b.length}</span></button><button class="eye" aria-label="Show or hide ${esc(p)}">${EYE}</button></div>`).join('')}).join('')||'<p style="padding:8px">No part matches that search.</p>' }
$('list').onclick=e=>{ const d=e.target.closest('[data-p],[data-r],[data-g]'); if(!d)return; const x=d.dataset, l=items.filter(i=>x.p!==undefined?i.d.p==x.p:x.r!==undefined?i.d.g+'|'+i.d.p==x.r:i.d.g==x.g); if(e.target.closest('.tw')){open.has(x.g)?open.delete(x.g):open.add(x.g); const s=$('list').scrollTop; tree(); $('list').scrollTop=s; return} if(e.target.closest('.eye')){const on=!l.some(i=>i.vis); l.forEach(i=>i.vis=on); paint(); const s=$('list').scrollTop; tree(); $('list').scrollTop=s} else select(l,true) };
$('q').oninput=tree; const tb=n=>{tab=n; $('t1').setAttribute('aria-selected',n==1); $('t2').setAttribute('aria-selected',n==2); tree()}; $('t1').onclick=()=>tb(1); $('t2').onclick=()=>tb(2);
// ---- render only when something changed
ctl.addEventListener('change',()=>redraw()); const ro=new ResizeObserver(fit); ro.observe(main); let last=0;
function tick(t){ requestAnimationFrame(tick); const dt=Math.min(.05,(t-last)/1000); last=t; if(!items.length)return;
  if(spin){th+=dt*1.6; place()} if(fly){ const k=Math.min(1,(performance.now()-fly.t)/fly.ms), e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2; const a=fly.p.clone().sub(fly.g), b=fly.pos.clone().sub(fly.tgt), g=fly.g.clone().lerp(fly.tgt,e), sa=new T.Spherical().setFromVector3(a), sb=new T.Spherical().setFromVector3(b); let dth=sb.theta-sa.theta; dth-=2*Math.PI*Math.round(dth/2/Math.PI); cam.position.setFromSphericalCoords(sa.radius+(sb.radius-sa.radius)*e,sa.phi+(sb.phi-sa.phi)*e,sa.theta+dth*e).add(g); ctl.target.copy(g); if(k==1)fly=null; dirty=2 }
  if(!photo)ctl.update(); if(!dirty)return; dirty--; R.render(S,cam);
  const tg=$('tag'); if(measure.length==2){ const r=measure[0].distanceTo(cam.position); md.forEach(d=>d.scale.setScalar(.0035*r)); va.copy(measure[0]).add(measure[1]).multiplyScalar(.5).project(cam); tg.style.display='block'; tg.style.left=(va.x+1)/2*main.clientWidth+'px'; tg.style.top=(1-va.y)/2*main.clientHeight+'px' } else {tg.style.display='none'; if(measure[0])md[0].scale.setScalar(.0035*measure[0].distanceTo(cam.position))} }
requestAnimationFrame(tick);
}
