import {props} from './props.js'
import {radius} from './social.js'
import * as T from './three.module.min.js'
const V=(...v)=>new T.Vector3(...v),up=V(0,1,0),pi=Math.PI
const meshes=await (await fetch('meshes.json')).json()
const geometry={}
for(const [part,colors] of Object.entries(meshes)){
 geometry[part]=Object.entries(colors).map(([color,points])=>{
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.computeVertexNormals()
  return [color,g]
 })
}
const matCache=new Map()
function mat(color){
 if(!matCache.has(color))matCache.set(color,new T.MeshStandardMaterial({color,roughness:.86}))
 return matCache.get(color)
}
function model(name,parent,color){
 const group=new T.Group()
 for(const [c,g] of geometry[name]){
  const m=new T.Mesh(g,mat(c==='ee6745'?color:'#'+c))
  m.castShadow=m.receiveShadow=true;group.add(m)
 }
 parent.add(group);return group
}
const smooth=x=>x*x*(3-2*x),clamp=x=>Math.max(0,Math.min(1,x))
// The club seal is already on the page. Avoid another large texture transfer on phones and tunnels.
function cardBack(){
 if(location.protocol!=='https:'&&!matchMedia('(pointer:coarse)').matches)return new T.TextureLoader().load('back.png')
 const el=document.createElement('canvas');el.width=256;el.height=368
 const x=el.getContext('2d'),stamp=document.querySelector('.brand img')
 const gold=x.createLinearGradient(0,0,245,360)
 gold.addColorStop(0,'#efad46');gold.addColorStop(.5,'#b86318');gold.addColorStop(1,'#edaa3f')
 x.fillStyle=gold;x.fillRect(0,0,256,368)
 x.strokeStyle='#ffe8ae';x.lineWidth=3
 x.strokeRect(8,8,240,352);x.strokeRect(14,14,228,340)
 x.fillStyle='#fff0bf';x.beginPath();x.arc(128,184,100,0,2*pi);x.fill()
 x.textAlign='center';x.font='32px serif'
 for(const y of [58,330])x.fillText('✧  ✦  ✧',128,y)
 const texture=new T.CanvasTexture(el)
 const apply=()=>{if(stamp.naturalWidth){x.drawImage(stamp,32,88,192,192);texture.needsUpdate=true}}
 if(stamp.complete)apply();else stamp.addEventListener('load',apply,{once:true})
 return texture
}
const back=cardBack();back.colorSpace=T.SRGBColorSpace
const faceMat=new T.MeshBasicMaterial({map:back})
const box=new T.BoxGeometry(.47,.018,.68),edge=mat('#ffefcb')
const faces={}
function texture(k,C){
 if(faces[k])return faces[k]
 const c=C[k],el=document.createElement('canvas');el.width=256;el.height=368
 const x=el.getContext('2d'),tone=({德式:'#af6128',美式:'#65578b',毛线:'#258279'})[c.type]||'#ad4337'
 x.fillStyle='#fff2cc';x.fillRect(0,0,256,368)
 x.strokeStyle=tone;x.lineWidth=7;x.strokeRect(9,9,238,350)
 x.fillStyle=tone;x.fillRect(18,18,220,67);x.textAlign='center';x.font='bold 37px sans-serif'
 x.fillStyle='white';x.fillText(c.type||'社员',128,66)
 x.fillStyle=tone;x.font='88px serif';x.fillText(c.type?'✦':'♟',128,189)
 x.font='bold 40px sans-serif';x.fillText(c.title||c.name,128,251,209)
 x.font='32px sans-serif';x.fillText(c.need?c.need+' 人组局':c.name,128,319,209)
 const map=new T.CanvasTexture(el);map.anisotropy=8;map.colorSpace=T.SRGBColorSpace
 return faces[k]=new T.MeshBasicMaterial({map})
}
const seat=(i,x,y,z)=>V(x,y,z).applyAxisAngle(up,i*pi/2)
function link(group,a,b){
 const delta=b.clone().sub(a)
 group.position.lerpVectors(a,b,.5);group.scale.y=delta.length()+.04
 group.quaternion.setFromUnitVectors(up,delta.normalize())
}
export function stage(canvas,C,onPick){
 const r=new T.WebGLRenderer({canvas,antialias:true,alpha:false})
 const mobile=matchMedia('(pointer:coarse)').matches
 r.setPixelRatio(Math.min(devicePixelRatio,mobile?1.35:1.65));r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap
 const world=new T.Scene(),camera=new T.PerspectiveCamera(40,1,.035,80)
 world.background=new T.Color('#e4b683')
 world.add(new T.HemisphereLight(0xfff6e2,0xffc8ac,1.95))
 const sun=new T.DirectionalLight(0xffeed0,2.3)
 sun.position.set(-4,9,4);sun.castShadow=true;sun.shadow.mapSize.setScalar(mobile?768:1536)
 Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6});sun.shadow.normalBias=.016
 world.add(sun);model('desk',world).scale.set(1.28,1,1.28)
 const extras=props(world)
 function ring(radius,y,width){
  const m=new T.Mesh(new T.RingGeometry(radius-width,radius,64),mat('#ffce72'))
  m.rotation.x=-pi/2;m.position.y=y;world.add(m)
 }
 ring(.86,.005,.013);ring(.91,.005,.008)
 const people=[],staticCards=new T.Group(),motion=new T.Group()
 world.add(staticCards,motion)
 let state,opts,idx,queue=[],current=null,oldTime=0,elapsed=0,offset=0,drag=null,angle=0,lastPreview=''
 let audio,noise
 function wake(){
  if(!window.AudioContext)return
  if(!audio){
   audio=new AudioContext()
   noise=audio.createBuffer(1,Math.round(.2*audio.sampleRate),audio.sampleRate)
   const samples=noise.getChannelData(0)
   for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  }
  if(audio.state==='suspended')audio.resume().catch(()=>{})
 }
 window.addEventListener('pointerdown',wake,{once:true})
 function paper(hit=false){
  if(!audio||!opts.volume)return
  const start=audio.currentTime
  for(const freq of hit?[215,1820]:[3400]){
   const src=audio.createBufferSource(),filter=audio.createBiquadFilter(),amp=audio.createGain()
   src.buffer=noise;filter.type='bandpass';filter.frequency.value=freq
   filter.frequency.exponentialRampToValueAtTime(freq*.52,start+.11)
   amp.gain.setValueAtTime(0,start)
   amp.gain.linearRampToValueAtTime(opts.volume*(freq<400?1.1:.24),start+(hit?.003:.031))
   amp.gain.exponentialRampToValueAtTime(.0001,start+(hit?.087:.17))
   src.connect(filter).connect(amp).connect(audio.destination);src.start()
  }
 }
 const neckGeo=new T.CylinderGeometry(.83,1,1,14),keys=new Set(),eyeOffset=V()
 let peers=[],picked=null,inspectT=0,look=0
 const held=new T.Group();world.add(held)
 function inspect(k){
  if(k===picked)return
  picked=k;inspectT=0;held.clear()
  if(k&&state?.hand.includes(k)){paper();card(k,rack(idx),idx,false,held)}
 }
 function home(){
  center.set(0,0,0);keys.clear();angle=look=0;opts.pose=[0,0,0]
 }
 window.addEventListener('keydown',e=>{
  if(!opts||!canvas.clientWidth||e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||e.target.closest('input:not([type=range]),textarea,select,[contenteditable]'))return
  if(e.code==='KeyR')home()
  if(opts.view!=='first')return
  if(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE'].includes(e.code)){keys.add(e.code);e.preventDefault()}
 })
 window.addEventListener('keyup',e=>keys.delete(e.code))
 window.addEventListener('blur',()=>keys.clear())
 function controls(dt){
  if(document.querySelector('dialog[open]'))keys.clear()
  const axis=(a,b)=>Number(keys.has('Key'+a))-Number(keys.has('Key'+b))
  const delta=V(axis('D','A'),axis('E','Q'),axis('S','W')).applyAxisAngle(up,angle)
  const dest=V(...opts.pose).addScaledVector(delta.normalize(),dt*opts.walk)
  dest.y=Math.max(.76-opts.eye,dest.y)
  opts.pose=dest.toArray()
  eyeOffset.lerp(dest,1-Math.exp(-dt*opts.spring))
 }
 function makePeople(){
  for(const p of people)world.remove(p.root)
  people.length=0
  for(let id=0;id<4;id++){
   const root=new T.Group(),{hat,color,size}=opts.actors[id]
   root.position.copy(seat(id,0,0,radius));root.rotation.y=id*pi/2;world.add(root)
   model('seat',root);const body=model('body',root,color)
   const head=model('head',root,color);model(hat,head,color)
   const neck=new T.Mesh(neckGeo,mat('#ffba87'));neck.castShadow=true;root.add(neck)
   head.scale.setScalar(size)
   body.scale.setScalar(size)
   const arms=[-1,1].map(s=>({s,upper:model('sleeve',root,color),lower:model('arm',root),palm:model('hand',root)}))
   people.push({root,body,arms,size,head,neck,shift:V()})
  }
 }
 function card(k,pos,i,down=false,group=staticCards){
  const front=k?texture(k,C):faceMat
  const obj=new T.Mesh(box,[edge,edge,front,faceMat,edge,edge])
  obj.position.copy(pos);obj.rotation.order='YXZ';obj.rotation.y=i*pi/2;obj.rotation.z=down?pi:0
  obj.castShadow=obj.receiveShadow=true;obj.userData.key=k;group.add(obj);return obj
 }
 function place(i,j,layer=0){
  return seat(i,((j%5)-2)*.59+Math.floor(j/5)*.13,.035+Math.floor(j/5)*.21+layer*.021,1.98+Math.floor(j/5)*.15+Math.min(.64,layer*opts.gap))
 }
 const rack=i=>seat(i,-.12,opts.handY+.06,radius-.6)
 const pile=(type,n)=>V(type==='m'?-.31:.31,.016+Math.min(18,n)*.013,0)
 let preview,viewSeat=0,paused=false
 function rebuild(){
  staticCards.clear()
  state.piles.forEach(([n],j)=>{
   for(let h=0;h<Math.min(n,18);h++){
    const o=card(null,pile(j?'g':'m',h),0,true);o.userData.deck=j?'g':'m';o.rotation.y=Math.sin(h)*.026
   }
  })
  for(const p of state.players){
   const i=p.id
   for(let j=0;j<Math.min(10,p.count??3);j++){
    const o=card(i===idx?state.hand[j]:null,seat(i,(j-(Math.min(10,p.count??3)-1)/2)*opts.spread,opts.handY+Math.cos(j)*.012,radius-.59+j*.021),i,i!==idx)
    o.userData.rack=true;o.userData.owner=i;o.userData.slot=j;o.rotation.x=1.22;o.rotateY((j-2)*.06)
   }
   p.tables.forEach((t,j)=>{
    for(const [h,k] of t.friends.entries()){
     const o=card(k,place(i,j,h),i);o.userData.key=t.card;o.userData.child=k
    }
    const pos=place(i,j,t.friends.length);pos.add(seat(i,0,0,-Math.min(.64,t.friends.length*opts.gap)-.05))
    card(t.card,pos,i)
   })
  }
  if(preview)card(preview,place(idx,state.players[idx].tables.length),idx,true)
 }
 // One staggered wave per starting card. Only this viewer's cards have faces.
 const flights=new T.Group()
 world.add(flights)
 let dealing=null
 function stopDeal(){
  flights.clear();dealing=null
 }
 function deal(start,step,duration){
  stopDeal()
  dealing={start,step,duration}
  for(const p of state.players){
   for(let j=0;j<5;j++){
    const i=p.id,slot=staticCards.children.find(o=>o.userData.owner===i&&o.userData.slot===j)
    if(!slot)continue
    const a=pile(j<2?'g':'m',18),obj=card(i===idx?state.hand[j]:null,a,i,true,flights)
    obj.userData={slot,i,a,delay:j*step+((i-state.start+state.players.length)%state.players.length)*65}
   }
  }
 }
 function dealFrame(now){
  const reaches=[]
  if(!dealing)return reaches
  const {start,duration}=dealing
  for(const o of flights.children){
   const {slot,i,a,delay}=o.userData,t=(now-start-delay)/duration
   o.visible=t>=0&&t<1
   slot.userData.arriving=t<1
   if(!o.visible)continue
   if(!o.userData.sounded&&i===idx){paper();o.userData.sounded=true}
   const f=smooth(t),arc=Math.sin(pi*t)
   o.position.lerpVectors(a,slot.position,f)
   o.position.y+=arc*.54
   o.position.addScaledVector(seat(i,1,0,0),-.17*arc)
   o.rotation.set(1.22*f-.18*arc,i*pi/2+.19*arc,pi-(i===idx?pi*smooth(clamp((t-.26)/.64)):0)+.12*arc,'YXZ')
   const target=o.position.clone().applyAxisAngle(up,-i*pi/2).add(V(.19,.09,.12-radius))
   reaches[i]=V(.71,.16,-.72).lerp(target,smooth(clamp(t*5))*smooth(clamp((1-t)*5)))
  }
  return reaches
 }
 function enqueue(i,k,a,b,flip=false,down=false,fromDeck=false){
  queue.push({i,k,a,b,flip,down,fromDeck})
 }
 function update(next,id,settings,move,staged){
  const prev=state
  opts=settings;idx=id
  if(!current&&!queue.length)viewSeat=idx
  if(move&&prev)viewSeat=id
  if(!move&&!staged&&lastPreview){queue=[];current=null;motion.clear()}
  if(move||staged!==lastPreview||id!==viewSeat)inspect(null)
  if(!people.length)makePeople()
  state=next
  if(prev&&prev.players.length===next.players.length){
   for(const p of next.players){
    const amount=p.fame-prev.players[p.id].fame
    if(amount>0)extras.transfer(p.id,amount)
   }
  }
  extras.layout(next.players)
  if(move&&prev){
   const i=move.who, t=move.type
   if(t==='m'||t==='g'){
    const k=move.drawn||(id===i?next.hand.find(k=>!prev.hand.includes(k)):null)
    enqueue(i,k,pile(t,prev.piles[t==='m'?0:1][0]),rack(i),!!k,true,true)
   }else if(t==='build'||t==='bonus'){
    const j=prev.players[i].tables.length,spot=place(i,j)
    if(!lastPreview)enqueue(i,move.card,rack(i),spot,false,true)
    for(const [n,k] of move.friends.entries())enqueue(i,k,rack(i),place(i,j,n),false,false)
    enqueue(i,move.card,spot,place(i,j,move.friends.length).add(seat(i,0,0,-Math.min(.64,move.friends.length*opts.gap)-.05)),true,true)
   }else if(t==='join'||t==='use'){
    const target=prev.players.find(p=>p.tables.some(t=>t.card===move.target))
    enqueue(i,move.card,rack(i),target?place(target.id,target.tables.findIndex(t=>t.card===move.target),1):V(.02,.32,.6),true,true)
   }
   const draws=(next.drawEvents||[]).slice(t==='m'||t==='g'?1:0)
    for(const [n,event] of draws.entries()){
     const from=pile(event.pile,prev.piles[event.pile==='m'?0:1][0]-n)
     enqueue(event.who,null,from,rack(event.who),false,true,true)
     queue.at(-1).quick=true
    }
  }else if(staged&&staged!==lastPreview)enqueue(id,staged,rack(id),place(id,next.players[id].tables.length),false,true)
  preview=lastPreview=staged
  if(!queue.length&&!current)rebuild()
 }
 function tick(now){
  requestAnimationFrame(tick)
  const dt=Math.min(.08,(now-oldTime)/1000);oldTime=now
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h||!state)return
  if(camera.aspect!==w/h||canvas.width!==Math.floor(w*r.getPixelRatio())){
   r.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()
  }
  if(!current&&queue.length){
   current=queue.shift();elapsed=0
   const {k,a,i,down}=current
   current.o=card(k,a,i,down,motion)
   current.inHand=a.distanceTo(rack(i))<.1
   if(current.inHand){
    current.o.rotation.x=1.22
    const src=staticCards.children.find(x=>x.userData.rack&&x.userData.key===k)
    if(src){current.a=src.position.clone();src.userData.played=true}
   }
   if(current.fromDeck){
    const stack=staticCards.children.filter(x=>x.visible&&x.userData.deck===(a.x<0?'m':'g'))
    if(stack.length)stack.at(-1).visible=false
   }
   if(current.flip&&!current.fromDeck&&a.distanceTo(rack(i))>.1){
    const old=[...staticCards.children,...motion.children].find(x=>x!==current.o&&x.userData.key===k&&x.position.distanceTo(a)<.08)
    if(old)old.visible=false
   }
  }
  let hand=null
  if(current){
   const {a,b,i,o,flip,down,fromDeck}=current
   if(!paused)elapsed+=dt*opts.speed
   const t=clamp(elapsed/(current.quick?.62:fromDeck?1.35:1.14))
   const u=clamp((t-.21)/.55),f=smooth(u),swing=Math.sin(pi*u)
   if(t>=.21&&!current.lifted){paper();current.lifted=true}
   if(t>=.76&&!current.landed&&!fromDeck){paper(true);current.landed=true}
   const settle=clamp((t-.76)/.17),impact=Math.sin(settle*pi)*(1-settle)
   const forward=seat(i,0,0,1)
   o.position.lerpVectors(a,b,f)
   o.position.addScaledVector(forward,fromDeck?0:-.058*impact)
   o.position.addScaledVector(seat(i,1,0,0),opts.tilt*swing*.62)
   o.position.y+=swing*opts.arc+(fromDeck?0:opts.bounce*impact)
   o.rotation.z=(down?pi:0)+(flip?-pi*smooth(clamp((u-.08)/.79)):0)+opts.tilt*swing
   o.rotation.y=i*pi/2+opts.tilt*Math.sin(u*2*pi)+impact*.04
   o.rotation.x=(current.inHand?1.22*(1-f):0)+(fromDeck?f*1.22:0)-.16*swing+.035*impact
   hand=o.position.clone().applyAxisAngle(up,-i*pi/2);hand.z-=radius
   hand.x+=.19;hand.y+=.085;hand.z+=.12
   hand.clampLength(0,3.8)
   hand.lerp(V(.71,.16,-.72),1-smooth(clamp(t/.21))*smooth(clamp((1-t)/.24)))
   if(t>=1){if(fromDeck)motion.remove(o);current=null;hand=null;if(!queue.length){motion.clear();viewSeat=idx;rebuild()}}
  }
  const dealingHands=dealFrame(now)
  const first=opts.view==='first'
  if(first)controls(dt)
  sun.intensity=opts.light
  world.background.set(first?'#e4b683':'#253234')
  for(const o of staticCards.children)if(o.userData.rack)o.visible=first&&!(dealing&&o.userData.arriving)&&!o.userData.played&&!(picked&&picked===o.userData.key)
  held.visible=first
  if(held.children.length&&!current){
   inspectT=clamp(inspectT+dt*opts.speed*2.1)
   const f=smooth(inspectT),obj=held.children[0]
   const point=V(.31,opts.handY+.57,radius-1.22).add(eyeOffset)
   obj.position.lerpVectors(rack(idx),point.applyAxisAngle(up,idx*pi/2),f)
   obj.position.y+=.11*Math.sin(pi*f)
   obj.rotation.x=1.22-.28*f;obj.rotation.z=-.12*f
   hand=obj.position.clone().applyAxisAngle(up,-idx*pi/2).add(V(.29,-.18,.12-radius))
  }
  const gestures=extras.tick(now)
  people.forEach(({root,body,head,neck,shift,arms,size},i)=>{
   root.visible=first&&i<state.players.length
   if(!first)return
   let reach=dealingHands[i]||((current?current.i===i:i===viewSeat)&&hand)
   const action=gestures[i]
   if(action){
    const local=action.pos.clone().applyAxisAngle(up,-i*pi/2);local.z-=radius
    reach=V(.71,.16,-.72).lerp(local,action.weight)
   }
   const lean=reach?clamp((-reach.z-.9)/1.95):0
   body.visible=head.visible=neck.visible=i!==viewSeat
   body.rotation.x=-.51*lean-.055
   body.position.set(0,.016*Math.sin(now*.002+i)-lean*.15,-lean*.69)
   const remote=peers[i]

   const wanted=i===viewSeat?eyeOffset:remote?V(...remote):V()
   shift.lerp(wanted,1-Math.exp(-dt*opts.spring))
   head.position.copy(body.position).add(shift)
   head.rotation.x=-.11-.19*lean
   const base=body.position.clone().add(V(0,.44*size,-.07))
   const chin=head.position.clone().add(V(0,.83*size,-.08))
   link(neck,base,chin);neck.scale.x=neck.scale.z=opts.width*size
   for(const {s,upper,lower,palm} of arms){
    const a=V(s*.51*size,.32*size-lean*.21,-.1-lean*.85)
    const b=s===1&&reach?reach:V(s*(s===1?.71:.51),s===1?.16:opts.handY,s===1?-.72:-.57)
    const d=b.clone().sub(a),joint=a.clone().lerp(b,.5)
    const bend=V(s,-.34,.05).projectOnPlane(d.clone().normalize()).normalize()
    joint.addScaledVector(bend,Math.sqrt(Math.max(.025,opts.elbow**2-d.lengthSq()/4)))
    joint.y=Math.max(.14,joint.y)
    link(upper,a,joint);link(lower,joint,b);palm.position.copy(b);palm.rotation.z=s*(reach?.38:.07);palm.rotation.x=s===1&&reach?-.55*clamp(b.y):0
   }
  })
const cam=first?camera:over
  if(first){
   const pitch=Math.max(.06,Math.min(1.53,opts.pitch+look))
   const pos=V(0,opts.eye,radius-.2).add(eyeOffset).applyAxisAngle(up,viewSeat*pi/2)
   camera.position.copy(pos)
   camera.far=Math.max(85,pos.length()+30)
   camera.rotation.order='YXZ';camera.rotation.set(-pitch,viewSeat*pi/2+angle,0)
   camera.fov=Math.min(108,(camera.aspect<1?91:76)/opts.zoom)
   camera.updateProjectionMatrix()
  }else positionOver()
  r.render(world,cam)
 }
 const ray=new T.Raycaster(),plane=new T.Plane(up,0),center=V(),points=new Map()
 const over=new T.OrthographicCamera(-4,4,4,-4,.1,55)
 function positionOver(){
  const aspect=canvas.clientWidth/canvas.clientHeight
  const yaw=viewSeat*pi/2+angle
  const span=3.46*(Math.abs(Math.sin(yaw))+Math.abs(Math.cos(yaw)))*Math.max(1,1/aspect)/opts.zoom
  Object.assign(over,{left:-span*aspect,right:span*aspect,top:span,bottom:-span})
  over.rotation.order='YXZ';over.rotation.set(look-pi/2,yaw,0)
  over.position.copy(center).add(V(0,0,14).applyQuaternion(over.quaternion))
  over.updateProjectionMatrix();over.updateMatrixWorld()
 }
 function aim(x,y){
  const b=canvas.getBoundingClientRect(),cam=opts.view==='top'?over:camera
  if(cam===over)positionOver()
  cam.updateMatrixWorld()
  ray.setFromCamera(new T.Vector2((x-b.left)/b.width*2-1,1-(y-b.top)/b.height*2),cam)
  return ray.ray.intersectPlane(plane,V())
 }
 function zoom(f,x,y,dx=0,dy=0){
  const top=opts.view==='top',before=top&&aim(x-dx,y-dy)
  opts.zoom=Math.max(.72,Math.min(top?4.5:1.85,opts.zoom*f))
  if(before){
   center.add(before.sub(aim(x,y))).clamp(V(-3,0,-3),V(3,0,3))
   positionOver()
  }
  canvas.dispatchEvent(new Event('zoomchange'))
 }
 function pinch(){
  const [a,b]=[...points.values()]
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,len:Math.max(4,Math.hypot(a.x-b.x,a.y-b.y))}
 }
 let multi
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
  if(!opts)return
  const x=e.clientX,y=e.clientY
  points.set(e.pointerId,{x,y});canvas.setPointerCapture(e.pointerId)
  if(points.size>=2){multi=pinch();drag=null;return}
  drag={x,y,angle,look,pan:e.shiftKey||e.button===2,moved:false,lastX:x,lastY:y}
 }
 canvas.onpointermove=e=>{
  if(!points.has(e.pointerId))return
  const x=e.clientX,y=e.clientY
  points.set(e.pointerId,{x,y})
  if(points.size>=2){
   const next=pinch()
   zoom(next.len/multi.len,next.x,next.y,next.x-multi.x,next.y-multi.y)
   multi=next;return
  }
  if(!drag)return
  const dx=x-drag.x,dy=y-drag.y
  if(Math.hypot(dx,dy)>5)drag.moved=true
  if(!drag.moved)return
  if(opts.view==='top'&&drag.pan)zoom(1,x,y,x-drag.lastX,y-drag.lastY)
  else{
   angle=drag.angle-dx*(opts.view==='top'?.009:.005)
   look=opts.view==='top'?Math.max(0,Math.min(.86,drag.look+dy*.005)):Math.max(-.8,Math.min(1,drag.look+dy*.004))
  }
  drag.lastX=x;drag.lastY=y
 }
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(points.delete(e.pointerId))drag=null}
 canvas.onpointerup=e=>{
  points.delete(e.pointerId)
  if(!drag)return
  const d=drag;drag=null
  if(d.moved||d.pan||Math.hypot(e.clientX-d.x,e.clientY-d.y)>6)return
  aim(e.clientX,e.clientY)
  const hit=ray.intersectObjects(staticCards.children.filter(o=>o.visible&&!o.userData.played))[0]?.object
  if(hit)onPick(hit.userData)
 }
 canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0014),e.clientX,e.clientY)}
 requestAnimationFrame(tick)
 return {update,inspect,home,deal,stopDeal,peers(v){peers=v},event(e){extras.event(e)},key(k,on){if(on)keys.add(k);else keys.delete(k)},
  recenter(){home();eyeOffset.set(0,0,0);inspect(null)},
  zoom(f){const b=canvas.getBoundingClientRect();zoom(f,b.left+b.width/2,b.top+b.height/2)},

  reset(){stopDeal();extras.reset();paused=false;inspect(null);eyeOffset.set(0,0,0);keys.clear();angle=look=0;center.set(0,0,0);motion.clear();current=null;queue=[];lastPreview='';state=null},
  get angle(){return angle},set angle(v){angle=v}}
}
