// Local seat coordinates are rotated around the table at quarter turns.
export const radius=3.56
export const headAt=(i,[x,y,z]=[0,0,0])=>{
 const [a,b]=[[x,z+radius],[z+radius,-x],[-x,-z-radius],[-z-radius,x]][i]
 return [a,1.12+y,b]
}
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
const zero=()=>[0,0,0]
export class Social {
 constructor(count){
  this.n=count
  this.seats=Array.from({length:count},()=>({v:zero(),time:0,lock:0,cool:0,challenge:null}))
  this.seq=0;this.events=[];this.flights=[];this.close=new Set()
 }
 emit(data,now){
  this.events.push({...data,num:++this.seq,at:now})
  this.events=this.events.slice(-48)
 }
 head(i){return headAt(i,this.seats[i].v)}
 hit(kind,from,to,now){
  const p=this.seats[to]
  this.emit({kind,from,to,point:this.head(to)},now)
  p.v=zero();p.lock=now+(kind==='slap'?1000:480)
  for(const s of this.seats)if(s.challenge?.from===to||s===p)s.challenge=null
 }
 advance(now){
  for(const s of this.seats){
   if(now-s.time>3500)s.v=zero()
   if(s.challenge?.until<=now)s.challenge=null
  }
  this.flights=this.flights.filter(e=>{
   if(e.at+550>now)return true
   if(dist(e.point,this.head(e.to))<.86)this.hit('crack',e.from,e.to,now)
   return false
  })
  for(const pair of this.close){
   const [a,b]=pair.split(':').map(Number)
   if(dist(this.head(a),this.head(b))>1.85){this.close.delete(pair);if(this.seats[a].challenge?.from===b)this.seats[a].challenge=null;if(this.seats[b].challenge?.from===a)this.seats[b].challenge=null}
  }
 }
 pose(id,v,now){
  if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw Error('无效姿态')
  this.advance(now)
  const s=this.seats[id],old=this.head(id)
  s.time=now
  if(s.lock>now)return
  s.v=v.slice()
  for(const [j,other] of this.seats.entries()){
   if(j===id||other.lock>now||other.challenge)continue
   const key=[Math.min(id,j),Math.max(id,j)].join(':')
   const d=dist(this.head(j),this.head(id))
   if(d<1.52&&d<dist(old,this.head(j))&&Math.hypot(...v)>.15&&!this.close.has(key)){
    this.close.add(key)
    other.challenge={from:id,until:now+2300}
   }
  }
 }
 act(id,kind,to,now){
  this.advance(now)
  const s=this.seats[id]
  if(!Number.isInteger(to)||to===id||!this.seats[to]||s.lock>now)throw Error('目标不可用')
  if(kind==='slap'){
   if(s.challenge?.from!==to||dist(this.head(id),this.head(to))>1.85)throw Error('反击时机已过')
   this.hit(kind,id,to,now)
  }else if(kind==='egg'){
   if(s.cool>now)throw Error('请稍后再投')
   const flight={kind,from:id,to,start:this.head(id),point:this.head(to),at:now}
   this.emit(flight,now);this.flights.push(flight);s.cool=now+1800
  }else throw Error('未知互动')
 }
 view(id,after,now){
  this.advance(now)
  const q=this.seats[id].challenge
  return {poses:this.seats.map(s=>s.v),events:this.events.filter(e=>e.num>after&&now-e.at<2400).map(e=>({...e,age:now-e.at})),
   seq:this.seq,challenge:q&&{from:q.from,ms:q.until-now},locked:this.seats[id].lock>now}
 }
}
