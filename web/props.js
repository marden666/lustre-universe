import * as T from './three.module.min.js'
const V=(...a)=>new T.Vector3(...a),up=V(0,1,0),pi=Math.PI
const seat=(i,x,y,z)=>V(x,y,z).applyAxisAngle(up,i*pi/2)
const disk=new T.CylinderGeometry(.15,.15,.045,24)
const ball=new T.SphereGeometry(1,12,8)
const gold=new T.MeshStandardMaterial({color:0xe29a2f,metalness:.35})
const white=new T.MeshStandardMaterial({color:0xfff5dd})
const yolk=new T.MeshStandardMaterial({color:0xffa500})
const faces=new Map()
function badge(n){
 if(!faces.has(n)){
  const c=document.createElement('canvas');c.width=c.height=128
  const x=c.getContext('2d')
  x.translate(64,64);x.fillStyle='#ffd15e';x.fillRect(-64,-64,128,128)
  for(const r of [58,47]){x.beginPath();x.arc(0,0,r,0,pi*2);x.lineWidth=4;x.strokeStyle='#b66019';x.stroke()}
  x.font='bold 64px sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillStyle='#8a421b';x.fillText(n||'✦',0,4)
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace
  faces.set(n,new T.MeshBasicMaterial({map:tex}))
 }
 const o=new T.Mesh(disk,[gold,faces.get(n),gold]);o.castShadow=true;return o
}
const bank=V(0,.19,.65)
const goal=i=>seat(i,1.46,.14,2.22)
function sphere(material,scale){
 const o=new T.Mesh(ball,material);o.scale.set(...scale);return o
}
export function props(world){
 const tokens=new T.Group(),effects=new T.Group()
 world.add(tokens,effects)
 const animations=[]
 function reset(){effects.clear();animations.length=0;tokens.clear()}
 function anim(o,ms,step,age=0){
  effects.add(o);animations.push({o,start:performance.now()-age,ms,step})
 }
 function layout(players){
  tokens.clear()
  for(let j=0;j<4;j++){
   const o=badge(0);o.position.copy(bank);o.position.y=.03+.045*j;tokens.add(o)
  }
  for(const p of players){
   for(let j=0;j<Math.min(p.fame,5);j++){
    const o=badge(j===Math.min(p.fame,5)-1?p.fame:0)
    o.position.copy(goal(p.id));o.position.y=.03+.045*j;o.rotation.y=p.id*pi/2;o.scale.set(1.3,1,1.3)
    tokens.add(o)
   }
  }
 }
 function transfer(i,n){
  const o=badge(n)
  o.rotation.y=i*pi/2
  anim(o,1100,t=>{
   const f=Math.min(1,Math.max(0,(t-.28)/.54))
   o.position.lerpVectors(bank,goal(i),f*f*(3-2*f));o.position.y+=Math.sin(pi*f)*.64+.12*f
   o.rotation.x=.56*Math.sin(pi*f);o.scale.setScalar(1+.6*Math.sin(t*pi))
   const pos=o.position.clone().add(seat(i,.14,.09,.11))
   return {id:i,pos,weight:Math.min(1,t/.28,(1-t)/.18)}
  })
 }
 function event(e){
  const dest=V(...e.point)
  if(e.kind==='egg'){
   const o=sphere(white,[.125,.175,.125]),src=V(...e.start).add(seat(e.from,.4,-.18,-.45))
   anim(o,550,t=>{
    o.position.lerpVectors(src,dest,t);o.position.y+=4*t*(1-t)*1.22
    o.rotation.z=t*9
    return {id:e.from,pos:o.position,weight:Math.max(0,1-t*5)}
   },Math.min(e.age,390))
  }else if(e.kind==='slap'){
   anim(new T.Group(),410,t=>{
    const pos=dest.clone().add(seat(e.from,(.39-t)*2.7,.1,.26))
    return {id:e.from,pos,weight:Math.sin(Math.PI*t)}
   })
  }else{
   const group=new T.Group()
   group.position.copy(dest)
   const pieces=[]
   for(let j=0;j<19;j++){
    const o=sphere(j%4?white:yolk,[.11,.08,.1])
    const a=j*2.4
    group.add(o);pieces.push([o,V(Math.cos(a),Math.sin(a)*.9+.6,Math.sin(a*3)).multiplyScalar(.65+j%3*.25)])
   }
   anim(group,780,t=>{
    for(const [o,dir] of pieces){o.position.copy(dir).multiplyScalar(t);o.position.y-=2.1*t*t;o.scale.setScalar(.12*(1-t))}
   })
  }
 }
 function tick(now){
  const hands={}
  for(let i=animations.length-1;i>=0;i--){
   const {o,start,ms,step}=animations[i],t=Math.max(0,(now-start)/ms)
   if(t>=1){effects.remove(o);animations.splice(i,1);continue}
   const reach=step(t)
   if(reach?.weight>0)hands[reach.id]=reach
  }
  return hands
 }
 return {tick,layout,transfer,event,reset}
}
