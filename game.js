import bundle from './data/cards.json' with {type:'json'}
import {randomInt} from 'node:crypto'
import {standings, finalSeats} from './score.js'
import {member, joinEffect, upkeep, immediate} from './effects.js'

export const C=bundle.cards
export const title=k=>C[k].title || C[k].name
export const isM=k=>k[0]==='m'
export const isG=k=>k[0]==='g'
export const kind=t=>C[t.card].type
export const range=n=>Array.from({length:Math.max(0,n)},(_,i)=>i)
export const remove=(list,item)=>{
  const i=list.indexOf(item)
  if(i<0) throw Error('牌不在指定区域 '+item)
  return list.splice(i,1)[0]
}
export const shuffle=a=>{
  for(let i=a.length-1;i>0;i--){
    const j=randomInt(i+1)
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
export const actions={m:'招募社员',g:'寻找桌游',build:'组局',join:'参与',use:'释放自我'}
const option=(v,label,card)=>({v,label,card})

export class Game {
  constructor(names,start=randomInt(names.length)){
    this.ps=names.map((name,id)=>({id,name,hand:[],tables:[],fame:0,built:0,five:false}))
    this.start=this.turn=start
    this.round=0
    this.deck={m:shuffle(Object.keys(C).filter(isM)),g:shuffle(Object.keys(C).filter(isG))}
    this.bin={m:[],g:[]}
    this.log=[]
    this.last={}
    this.extra=0
    this.bonus=0
    this.tasks=[]
    for(const p of this.ps){this.draw(p,'g',2);this.draw(p,'m',3)}
    this.say('起始玩家 · '+this.ps[start].name)
  }
  begin(){this.loop=this.play();this.next()}
  next(value){this.prompt=this.loop.next(value).value || null}
  say(line){this.log.unshift(line);this.log.length=Math.min(50,this.log.length)}
  get all(){return this.ps.flatMap(p=>p.tables)}
  get active(){return this.ps.filter(p=>!p.asleep)}
  get field(){return this.active.flatMap(p=>p.tables).filter(t=>!t.shield)}
  owner(t){return this.ps.find(p=>p.tables.includes(t))}
  has(p,key){return !p.asleep && p.tables.some(t=>t.card===key)}
  others(p){return this.active.filter(q=>q!==p)}
  minimum(p,k){return Math.max(1,C[k].need-Number(this.has(p,'g50')))}
  open(t){return !C[t.card].max || t.friends.length<C[t.card].max}
  *pick(p,label,options,min=1,max=min){
    max=Math.min(max,options.length)
    if(!max) return []
    min=Math.min(min,max)
    return yield {who:p.id,label,options,min,max}
  }
  *one(p,label,opts){
    return (yield* this.pick(p,label,opts.map(([v,l])=>option(v,l))))[0]
  }
  *person(p,label,ps=this.active){
    const i=yield* this.one(p,label,ps.map(q=>[q.id,q.name]))
    return this.ps[i]
  }
  *cards(p,label,list,min=1,max=min){
    return yield* this.pick(p,label,list.map(k=>option(k,title(k),k)),min,max)
  }
  *table(p,label,ts=this.field,optional=false){
    const [key]=yield* this.pick(p,label,ts.map(t=>option(t.card,this.owner(t).name+' · '+title(t.card)+' · '+t.friends.length+'人',t.card)),optional?0:1,1)
    return ts.find(t=>t.card===key)
  }
  *friends(p,label,ts,min,max=min){
    return yield* this.pick(p,label,ts.flatMap(t=>t.friends.map(k=>option(k,this.owner(t).name+' · '+title(t.card)+' / '+title(k),k))),min,max)
  }
  *either(p,n,label='选择抽牌分配'){
    if(n<=0)return
    const g=yield* this.one(p,label,range(n+1).map(i=>[i,i+' 桌游 + '+(n-i)+' 社员']))
    this.draw(p,'g',g);this.draw(p,'m',n-g)
  }
  *discard(p,list,n,label='选择弃牌',min=n,recipient=null){
    const ks=yield* this.cards(p,label,list,min,n)
    for(const k of ks){
      remove(p.hand,k)
      if(recipient)recipient.hand.push(k)
      else this.drop(k)
    }
    return ks.length
  }
  *settle(){
    for(let i=0;i<30;i++){
      this.cleanup()
      const eclipse=this.active.find(p=>this.has(p,'g54'))
      const excess=eclipse && this.others(eclipse).find(p=>p.hand.length>10)
      if(excess){
        const n=excess.hand.length-10
        yield* this.discard(excess,excess.hand,n,'星蚀 · 交给'+eclipse.name,n,eclipse)
        continue
      }
      const ship=this.active.find(p=>this.has(p,'g55')&&!p.hand.some(isM))
      if(ship && (this.deck.m.length||this.bin.m.length)){this.draw(ship,'m',4);continue}
      if(this.tasks.length){yield* this.tasks.shift()();continue}
      break
    }
  }
  drop(...ks){for(const k of ks)this.bin[k[0]].push(k)}
  draw(p,type,n,bin=false){
    const out=[]
    for(let i=0;i<n;i++){
      const deck=bin?this.bin[type]:this.deck[type]
      if(!bin&&!deck.length)deck.push(...shuffle(this.bin[type].splice(0)))
      if(!deck.length)break
      const k=deck.pop()
      if(!bin)this.drawEvents?.push({who:p.id,pile:type})
      if(k==='m66' && this.cat){
        this.cat=false
        this.say(p.name+' 抽到了宇宙猫')
        this.drop(k)
        this.gain(p,-3)
        for(const q of this.others(p))this.gain(q,2)
      }else{p.hand.push(k);out.push(k)}
    }
    return out
  }
  steal(p,q,n=1,filter=()=>true){
    const list=shuffle(q.hand.filter(filter)).slice(0,n)
    for(const k of list)p.hand.push(remove(q.hand,k))
  }
  finish(p,why){
    if(this.final)return
    this.final=finalSeats(this.ps.length,this.start,p.id)
    this.reason=p.name+' · '+why
    this.say('公平轮 · '+this.reason)
    this.extra=this.bonus=0
  }
  check(p){
    if(p.tables.length>=5){p.five=true;this.finish(p,'达成五局')}
    if(p.fame>=30)this.finish(p,'声望达到 30')
  }
  gain(p,n,secret=false){
    if(p.asleep||!n)return
    if(n>0 && this.has(p,'g67'))n++
    if(n<0 && this.has(p,'g68'))n=-1
    n=Math.max(-p.fame,n)
    if(!n)return
    p.fame+=n
    if(!secret)this.say(p.name+' 声望 '+(n>0?'+':'')+n)
    this.check(p)
    if(n>0){
      if(this.has(p,'g58'))this.draw(p,'m',1)
      if(this.has(p,'g59'))this.draw(p,'g',2)
    }else{
      if(this.has(p,'g56')&&p.hand.length<5)this.tasks.push(()=>this.either(p,5-p.hand.length,'幽港迷城 · 补至五张'))
      for(const q of this.active){
        if(this.has(q,'g61')){this.gain(q,2);this.gain(p,2)}
        if(this.has(q,'g66'))this.gain(q,1)
      }
    }
  }
  dissolve(t,to){
    const owner=this.owner(t)
    if(!owner)return
    remove(owner.tables,t)
    if(to)to.hand.push(t.card,...t.friends)
    else this.drop(t.card,...t.friends)
    this.say(owner.name+' 解散了 '+title(t.card))
  }
  cleanup(){
    for(const t of this.all)
      if(t.friends.length<t.min || !this.open(t))this.dissolve(t)
  }
  takeFriends(keys,to){
    for(const k of keys){
      const t=this.all.find(t=>t.friends.includes(k))
      if(t){remove(t.friends,k);if(to)to.hand.push(k);else this.drop(k)}
    }
    this.cleanup()
  }
  *build(p,k,ks,silent=false,min=this.minimum(p,k)){
    const t={card:k,friends:ks,min}
    p.tables.push(t);p.built++
    this.say(p.name+' 组局 · '+title(k))
    this.check(p)
    if(silent)return
    if(p.reward){this.gain(p,3);p.reward=false}
    if(this.has(p,'g57'))this.draw(p,'m',2)
    if(kind(t)==='美式'){
      for(const q of this.active){
        for(const [card,type] of [['g52','g'],['g53','m']])
          if(this.has(q,card)){this.draw(q,type,1);this.draw(p,type,1)}
      }
      yield* immediate(this,p,t)
    }
    if(kind(t)==='毛线')yield* this.participate(p,t)
    this.cleanup()
  }
  *participate(p,t,times=1){
    const owner=this.owner(t)
    if(!owner||kind(t)!=='毛线')return
    for(let i=0;i<times;i++){
      if(this.has(owner,'g51')){this.draw(owner,'m',1);this.draw(p,'m',1)}
      yield* joinEffect(this,p,t)
    }
    this.cleanup()
  }
  *join(p,t,k,trigger=true){
    t.friends.push(k)
    this.say(p.name+' 参与了 '+title(t.card))
    if(trigger)yield* this.participate(p,t)
    this.cleanup()
  }
  *freeJoin(p,ts=this.field,trigger=true,optional=false){
    const ms=p.hand.filter(isM)
    if(!ms.length)return
    const t=yield* this.table(p,'选择参与的桌游',ts.filter(t=>this.open(t)),optional)
    if(!t)return
    const [k]=yield* this.cards(p,'选择成为桌友的社员',ms)
    yield* this.join(p,t,remove(p.hand,k),trigger)
  }

  moves(p,only){
    const ms=p.hand.filter(isM),gs=p.hand.filter(isG)
    const needs=Object.fromEntries(gs.map(k=>[k,this.minimum(p,k)]))
    const types=Object.keys(actions).filter(a=>
      (!only||a===only) && (a==='build'?gs.some(k=>needs[k]<=ms.length)
      :a==='join'?ms.length&&this.all.some(t=>this.open(t))
      :a==='use'?ms.length:this.deck[a].length+this.bin[a].length))
    if(!only && this.bonus && types.includes('build') && !this.final)types.push('bonus')
    return {who:p.id,types,needs,only}
  }
  validate(who,input){
    const a=this.prompt
    if(!a||a.who!==who)throw Error('请等待自己的操作')
    if(a.options){
      if(!Array.isArray(input)||input.length<a.min||input.length>a.max||new Set(input).size!==input.length||
        input.some(v=>!a.options.some(o=>o.v===v)))throw Error('请按提示选择')
    }else{
      const p=this.ps[who], {type,card,friends,target}=input||{}
      if(!a.types.includes(type))throw Error('当前行动不可用')
      if(type==='build'||type==='bonus'){
        if(!p.hand.includes(card)||!isG(card)||!Array.isArray(friends)||friends.length!==a.needs[card]||
          new Set(friends).size!==friends.length||friends.some(k=>!p.hand.includes(k)||!isM(k)))throw Error('组局人数不符')
      }
      if((type==='join'||type==='use')&&(!p.hand.includes(card)||!isM(card)))throw Error('请选择一张社员牌')
      if(type==='join'&&!this.all.some(t=>t.card===target&&this.open(t)))throw Error('请选择可参与的桌游')
    }
    this.drawEvents=[];this.next(input)
  }
  *action(p,only){
    const a=this.moves(p,only)
    if(!a.types.length){this.say(p.name+' 没有可用行动');return}
    const {type,card,friends,target}=yield a
    if(!only)this.last[p.id]=type==='bonus'?'build':type
    if(type==='m'||type==='g'){
      this.draw(p,type,1);this.say(p.name+' · '+actions[type])
    }else if(type==='build'||type==='bonus'){
      if(type==='bonus'){this.bonus--;this.extra++}
      remove(p.hand,card)
      yield* this.build(p,card,friends.map(k=>remove(p.hand,k)))
    }else if(type==='join'){
      yield* this.join(p,this.all.find(t=>t.card===target),remove(p.hand,card))
    }else{
      remove(p.hand,card)
      this.say(p.name+' 释放自我 · '+title(card))
      if(!(yield* member(this,p,card)))this.drop(card)
    }
    yield* this.settle()
  }
  *play(){
    while(true){
      const p=this.ps[this.turn]
      this.round++
      this.extra=this.bonus=0
      this.restart=false
      this.jump=null
      p.asleep=false
      p.reward=!!p.nextReward;p.nextReward=false
      this.say('第 '+this.round+' 回合 · '+p.name)
      for(const t of this.all)if(t.expire===p.id&&!t.shield)this.dissolve(t)
      if(p.skip){p.skip=false;this.say(p.name+' 跳过本回合')}
      else{
        if(p.later){p.later=false;yield* this.either(p,5,'还没醒 · 抽五张牌')}
        const wasFinal=!!this.final
        yield* upkeep(this,p)
        yield* this.settle()
        if(!this.final||wasFinal){
          do{
            yield* this.action(p)
            if(this.final||this.restart||this.jump!==null)break
            if(this.bonus>0&&!this.extra&&this.moves(p,'build').types.length){
              const more=yield* this.one(p,'伟大社长 · 剩余 '+this.bonus+' 次组局',[[1,'再组一局'],[0,'结束回合']])
              if(more){this.bonus--;yield* this.action(p,'build');if(this.bonus&&!this.final&&this.moves(p,'build').types.length){
                if(yield* this.one(p,'伟大社长',[[1,'再组一局'],[0,'结束回合']]))yield* this.action(p,'build')
              }}
            }
          }while(!this.final&&this.extra-->0)
        }
      }
      if(this.restart&&!this.final)continue
      while(p.hand.length>10){
        yield* this.discard(p,p.hand,p.hand.length-10,'回合结束 · 弃至 10 张')
        yield* this.settle()
      }
      if(this.final){
        if(!this.final.length)break
        this.turn=this.final.shift()
      }else this.turn=this.jump??(this.turn+1)%this.ps.length
    }
    this.result=standings(this.ps)
    this.say('终局 · '+this.result.filter(r=>r.win).map(r=>this.ps[r.id].name).join('、')+' 获胜')
  }
  view(id){
    const hidden=this.quiz
    return {drawEvents:this.drawEvents,turn:this.turn,start:this.start,round:this.round,reason:this.reason,final:this.final,
      players:this.ps.map(({name,id:pid,hand,tables,fame,built,five,asleep})=>
        ({name,id:pid,tables,fame,built,five,asleep,count:hidden?null:hand.length})),
      hand:hidden?[]:this.ps[id].hand,log:hidden?['河狸 · 所有人秘密作答']:this.log,
      piles:['m','g'].map(k=>[this.deck[k].length,this.bin[k].length]),
      cat:this.cat?this.deck.m.length-this.deck.m.indexOf('m66'):null,
      prompt:this.prompt?.who===id?this.prompt:null,wait:this.prompt?.who,result:this.result}
  }
}
