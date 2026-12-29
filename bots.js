import {C,isM,isG} from './game.js'

// This function receives the same limited view as a player at that seat.
export function botMove(view,style=0){
 const {prompt:a,hand,players}=view
 const me=players[a.who],others=players.filter(p=>p!==me)
 const tables=players.flatMap(p=>p.tables.map(t=>({...t,owner:p})))
 const threat=p=>p.tables.length*5+p.fame+p.tables.reduce((n,t)=>n+t.friends.length,0)
 const maxEnemy=Math.max(...others.map(threat))
 const ms=hand.filter(isM),gs=hand.filter(isG)
 const need=gs.length?Math.min(...gs.map(k=>a.needs?.[k]??C[k].need)):2
 const effects={
  m2:6,m3:hand.length>=4?7:2,m5:5,m8:me.tables.length*2,m9:6-me.tables.length,
  m10:maxEnemy>=15?9:2,m13:6,m16:7,m17:me.tables.length>=Math.max(...others.map(p=>p.tables.length))?7:0,
  m22:12,m23:10,m24:7,m29:threat(me)>maxEnemy+8?8:-5,m31:gs.length?2:7,
  m32:8-me.tables.length,m34:gs.length?3:7,m37:maxEnemy>=15?9:2,m38:tables.some(t=>t.owner!==me)?10:0,
  m42:7,m48:5,m51:7,m52:5,m64:gs.length>1&&ms.length>3?9:0,m65:8
 }
 const value=k=>isG(k)?6-C[k].need:(effects[k]??1)
 ms.sort((x,y)=>value(x)-value(y))
 if(a.options){
  const {label,options,min,max}=a
  if(!max||(!min&&/参与/.test(label)&&ms.length<=need))return []
  const pick=v=>[options.find(o=>o.v===v)?.v??options[0].v]
  if(label.includes('河狸'))return pick(2+Math.floor(Math.random()*6))
  if(/支付声望|失去多少声望/.test(label))return pick(0)
  if(options.every(o=>o.label.includes('桌游 + ')))return pick(gs.length?0:1)
  if(options.every(o=>o.label===players[o.v]?.name)){
   const target=others.filter(p=>options.some(o=>o.v===p.id)).sort((x,y)=>threat(y)-threat(x))[0]
   return pick(target?.id)
  }
  const discard=/弃|交给|成为桌友/.test(label)
  const score=o=>{
   const t=tables.find(t=>t.card===o.v||t.friends.includes(o.v))
   if(t){
    if(/参与|加入/.test(label))return (t.owner===me?4:0)+(C[t.card].type==='毛线'?6:0)
    return t.owner===me?-20:threat(t.owner)+t.friends.length
   }
   if(o.card&&discard&&hand.includes(o.card)){
    if(isM(o.card)&&ms.length<=4)return -80
    if(isG(o.card)&&gs.length<=2)return -70
    return -value(o.card)+(isG(o.card)?gs.length-3:ms.length-6)
   }
   if(o.card)return (discard?-1:1)*value(o.card)
   if(o.v==='m'||o.v==='g')return o.v===(gs.length?'m':'g')?3:0
   return /再组一局|再参与|抽三张/.test(o.label)?4:Math.random()
  }
  const ranked=options.map(o=>({v:o.v,s:score(o)})).sort((x,y)=>y.s-x.s)
  return ranked.slice(0,min||Number(ranked[0].s>0)).map(o=>o.v)
 }
 const candidates=[]
 const add=(type,score,params={})=>{
  if(a.types.includes(type))candidates.push({score:score+Math.random()*1.25,input:{type,...params}})
 }
 for(const card of gs){
  const n=a.needs[card]
  if(n>ms.length)continue
  const params={card,friends:ms.slice(0,n)}
  add('bonus',card==='g22'?0:30,params)
  add('build',me.tables.length>=4?40:card==='g22'?0:10-n*.5+(style===0?2:0),params)
 }
 for(const card of ms)add('use',(view.round>85&&card==='m29'?40:value(card))+(style===1?2:0)+(card==='m24'&&me.fame>=27?25:0),{card})
 if(ms.length)for(const t of tables){
  const c=C[t.card]
  if(c.max&&t.friends.length>=c.max)continue
  const reward=c.type==='毛线'?5:0
  add('join',reward-(ms.length<=need||t.friends.length>=6?7:0)+(t.owner===me?1:0)+(style===2?2:0),{card:ms[0],target:t.card})
 }
 add('m',ms.length<need&&gs.length?6.7:ms.length<2?5:1)
 add('g',!gs.length?8:gs.length<2?3:1)
 return candidates.sort((x,y)=>y.score-x.score)[0].input
}
