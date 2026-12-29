import {C,title,isM,isG,kind,remove,shuffle,range} from './game.js'
const half=n=>Math.floor(n/2)
const wool=t=>kind(t)==='毛线'
const german=t=>kind(t)==='德式'
const american=t=>kind(t)==='美式'
const types=[['德式','德式'],['毛线','毛线'],['美式','美式']]
const yn=[[1,'是'],[0,'否']]
const maxTables=ps=>Math.max(0,...ps.map(q=>q.tables.length))
const target=(g,p,k,cond=()=>true)=>g.table(p,title(k),g.field.filter(cond))
function* loseFriends(g,p,ts,n,label,optional=false){
  const ks=yield* g.friends(p,label,ts,optional?0:n,n)
  g.takeFriends(ks)
  return ks.length
}
function* balance(g,p,n){
  if(p.hand.length>n)yield* g.discard(p,p.hand,p.hand.length-n,'弃至 '+n+' 张')
  else yield* g.either(p,n-p.hand.length)
}
export function* immediate(g,p,t){
  const others=g.others(p)
  switch(t.card){
    case 'g62':g.dissolve(yield* target(g,p,t.card));break
    case 'g63':for(const q of others)if(q.hand.length>3)yield* balance(g,q,3);break
    case 'g64':for(const q of others)g.steal(p,q,3);break
    case 'g65':{
      const q=yield* g.person(p,'选择桌游局最多的对手',others.filter(q=>q.tables.length===maxTables(others)))
      if(q)g.steal(p,q,half(q.hand.length))
    }
  }
}

export function* joinEffect(g,p,t){
  const k=t.card, label=title(k), others=g.others(p)
  const ms=p.hand.filter(isM),gs=p.hand.filter(isG)
  switch(k){
    case 'g26':g.gain(p,yield* g.discard(p,ms,ms.length,label+' · 每弃一张得 1 声望',0));break
    case 'g27':g.draw(p,'g',1);g.draw(p,'m',2);break
    case 'g28':g.draw(p,'m',3);break
    case 'g29':{
      g.draw(p,'m',1)
      const ps=g.active, gifts=[]
      for(const q of ps)gifts.push(q.hand.length>=2?yield* g.cards(q,'翻滚路易 · 向左传两张牌',q.hand,2):[])
      ps.forEach((q,i)=>gifts[i].forEach(c=>ps[(i+1)%ps.length].hand.push(remove(q.hand,c))))
      break
    }
    case 'g30':for(const q of others)g.steal(p,q);break
    case 'g31':g.gain(p,2);break
    case 'g32':{
      const n=p.hand.length
      g.drop(...p.hand.splice(0));g.draw(p,'m',n);break
    }
    case 'g33':if(gs.length>=2){yield* g.discard(p,gs,2,label);g.gain(p,4)}break
    case 'g34':g.draw(p,'m',2);break
    case 'g35':g.draw(p,'g',2);break
    case 'g36':{
      const a=yield* g.one(p,label,[['m','社员弃牌区'],['g','桌游弃牌区']])
      g.draw(p,a,2,true);break
    }
    case 'g37':g.gain(p,half(p.hand.length));break
    case 'g38':g.gain(p,1);yield* g.action(p,'build');break
    case 'g39':g.gain(p,1);yield* g.freeJoin(p,g.field.filter(o=>o!==t&&wool(o)));break
    case 'g40':g.gain(p,half(ms.length));break
    case 'g41':g.gain(p,half(gs.length));break
    case 'g42':{
      const q=yield* g.person(p,'情书 · 选择玩家',others)
      if(q){
        const guess=yield* g.one(p,'秘密猜测一张桌游的类型',types)
        if(q.hand.some(c=>C[c].type===guess))g.gain(p,3,true)
      }
      break
    }
    case 'g43':g.gain(p,-2);yield* loseFriends(g,p,g.field,1,label);break
    case 'g44':g.gain(p,-2);g.draw(p,'m',1);g.draw(p,'g',1);break
    case 'g45':g.gain(p,-1);g.draw(p,'m',1);break
    case 'g46':g.gain(p,-t.friends.length);g.draw(p,'m',t.friends.length);break
    case 'g47':g.gain(p,yield* g.discard(p,ms.length>gs.length?ms:gs,Math.abs(ms.length-gs.length),label));break
    case 'g48':{
      const type=yield* g.one(p,'眠羊时间 · 宣言类型',types)
      const drawn=g.draw(p,'g',5)
      g.say(type+' · 展示 '+drawn.map(title).join('、'))
      for(const c of drawn)if(C[c].type!==type)g.drop(remove(p.hand,c))
      break
    }
    case 'g49':{
      const n=yield* g.one(p,'现代艺术 · 支付声望',range(p.fame+1).map(i=>[i,String(i)]))
      const old=p.fame
      const amount=g.has(p,'g68')?Math.min(n,1):Math.min(old,n)
      g.gain(p,-amount);yield* g.either(p,amount);break
    }
  }
}

// 先记录桌面与手牌数量，避免较早结算的摸牌或掉人改变其余德式牌的计数。
export function* upkeep(g,p){
  const ps=g.active, others=g.others(p), own=[...p.tables], n=own.length, h=p.hand.length
  const counts=ps.map(q=>q.tables.length), least=ps.filter(q=>q.tables.length===Math.min(...counts))
  const points={
    g2:ps.filter(q=>q.tables.some(german)).length,
    g3:counts.filter(i=>i<=n).length,g4:counts.filter(i=>!i).length,
    g5:others.filter(q=>q.hand.length<=h).length,g6:n,g9:half(g.all.filter(german).length),
    g11:1,g14:new Set(own.map(kind)).size,g15:Math.max(...counts),g17:half(n),g24:Math.max(0,5-h)
  }
  for(const t of own){
    const k=t.card,label=title(k)
    if(k in points){g.gain(p,points[k]);continue}
    switch(k){
      case 'g7':case 'g8':{
        const list=p.hand.filter(k==='g7'?isG:isM)
        if(list.length>=2 && (yield* g.one(p,label+' · 弃两张换 3 声望？',yn))){
          yield* g.discard(p,list,2,label);g.gain(p,3)
        }
        break
      }
      case 'g10':case 'g20':
        if(!t.shield&&t.friends.length){
          yield* loseFriends(g,p,[t],1,label)
          if(k==='g10')g.gain(p,3)
          else{g.draw(p,'g',2);g.draw(p,'m',3)}
        }break
      case 'g12':g.draw(p,'g',1);break
      case 'g13':g.draw(p,'m',1);break
      case 'g16':{
        const q=yield* g.person(p,label+' · 选择手牌来源',least)
        if(q)g.steal(p,q);break
      }
      case 'g18':{
        let draws=0
        for(const q of ps)if(yield* g.one(q,label+' · 抽一张社员牌并让 '+p.name+' 得 1 声望？',yn)){g.draw(q,'m',1);draws++}
        g.gain(p,draws);break
      }
      case 'g19':case 'm65':g.draw(p,'g',1);g.draw(p,'m',k==='m65'?2:1);break
      case 'g21':g.draw(p,'g',1,true);g.draw(p,'m',1,true);break
      case 'g22':yield* g.freeJoin(p,g.field.filter(t=>p.tables.includes(t)),false);break
      case 'g23':{
        const ms=p.hand.filter(isM)
        if(ms.length>=2&&(yield* g.one(p,'辉光 · 弃一张社员牌再参与？',yn))){
          yield* g.discard(p,ms,1,label);yield* g.freeJoin(p)
        }break
      }
      case 'g25':if(!t.shield)yield* g.freeJoin(p,[t],true,true);break
      case 'g60':if(n<Math.max(...counts))yield* loseFriends(g,p,g.field,1,label);break
    }
  }
}
// 返回 true 表示这张社员牌已移入其他区域，无须再入弃牌堆。
export function* member(g,p,k){
  const ps=g.active,others=g.others(p),label=title(k)
  const ms=p.hand.filter(isM),gs=p.hand.filter(isG),own=p.tables,n=own.length
  const m=i=>g.draw(p,'m',i),b=i=>g.draw(p,'g',i),score=i=>g.gain(p,i)
  const choose=qs=>g.person(p,label,qs)
  const chooseTable=cond=>target(g,p,k,cond)
  const mine=q=>g.field.filter(t=>q.tables.includes(t))
  switch(k){
    case 'm2':
      for(let i=0;i<3;i++){
        const zones=[['m','社员牌堆'],['g','桌游牌堆'],['dm','社员弃牌区'],['dg','桌游弃牌区']].filter(([s])=>s.length===1?g.deck[s].length+g.bin[s].length:g.bin[s[1]].length)
        for(const q of others)if(q.hand.length)zones.push([q.id,q.name+' · 随机手牌'])
        if(g.field.length)zones.push(['f','场上桌友'],['t','场上桌游'])
        const a=yield* g.one(p,label+' · 第 '+(i+1)+' 张',zones)
        if(a===undefined)break
        if(typeof a==='number')g.steal(p,g.ps[a])
        else if(a==='f')g.takeFriends(yield* g.friends(p,label,g.field,1),p)
        else if(a==='t'){
          const t=yield* chooseTable()
          remove(g.owner(t).tables,t);p.hand.push(t.card);g.drop(...t.friends)
        }else g.draw(p,a.at(-1),1,a.length>1)
      }break
    case 'm3':b(p.hand.length);break
    case 'm4':case 'm40':{
      const [card]=yield* g.cards(p,label,gs.filter(c=>C[c].type===(k==='m4'?'毛线':'德式')))
      if(card){
        remove(p.hand,card)
        if(k==='m40'){
          const count=g.minimum(p,card),cards=m(count)
          yield* g.build(p,card,cards.map(c=>remove(p.hand,c)))
        }else{
          const t={card,friends:[],min:g.minimum(p,card)}
          const entries=[]
          for(const q of ps)if(q.hand.some(isM)){
            const dest=yield* g.one(q,'都给我来玩桌游 · 选择桌游', [t,...g.field].filter(o=>!C[o.card].max||o.friends.length+entries.filter(e=>e.dest===o).length<C[o.card].max).map(o=>[o.card,(g.owner(o)||p).name+' · '+title(o.card)]))
            if(dest){
              const [c]=yield* g.cards(q,'强制参与',q.hand.filter(isM))
              entries.push({dest:[t,...g.field].find(o=>o.card===dest),q,c:remove(q.hand,c)})
            }
          }
          for(const e of entries)e.dest.friends.push(e.c)
          p.tables.push(t)
          if(t.friends.length>=t.min){p.built++;g.check(p)}
          for(const e of entries)if(g.owner(e.dest))yield* g.participate(e.q,e.dest)
          g.cleanup()
        }
      }break
    }
    case 'm5':p.later=true;break
    case 'm6':{
      const q=yield* choose(ps.filter(q=>q.hand.length))
      if(q){const [c]=yield* g.cards(p,'查看 '+q.name+' 的手牌并弃置一张',q.hand);g.drop(remove(q.hand,c))}
      break
    }
    case 'm7':m(own.reduce((s,t)=>s+t.friends.length,0));break
    case 'm8':score(n);break
    case 'm9':m(6-n);break
    case 'm10':case 'm37':g.dissolve(yield* chooseTable());break
    case 'm11':for(const q of ps)g.dissolve(yield* g.table(q,label,mine(q)));break
    case 'm12':b(2+(yield* g.discard(p,gs,gs.length,label,0)));break
    case 'm13':b(1);m(2);break
    case 'm14':g.dissolve(yield* chooseTable(american),p);break
    case 'm15':{
      let points=0
      for(const t of g.field.filter(german)){if(own.includes(t))points+=t.friends.length;g.dissolve(t)}
      score(points);break
    }
    case 'm16':case 'm51':m(3);break
    case 'm17':if(n===maxTables(ps))score(4);break
    case 'm18':case 'm50':case 'm67':case 'm70':{
      const t=yield* chooseTable(t=>g.open(t)&&(k!=='m67'||wool(t)))
      if(!t)break
      t.friends.push(k)
      if(k==='m18')t.shield=true
      if(k==='m50')t.expire=p.id
      yield* g.participate(p,t,k==='m67'?2:1)
      if(k==='m70')g.restart=true
      return true
    }
    case 'm19':{const num=ps.filter(q=>q.hand.length>=p.hand.length).length;b(num);m(num);break}
    case 'm20':{
      const q=yield* choose(others)
      if(q){g.drop(...q.hand.splice(0),...p.hand.splice(0));yield* g.either(p,3);yield* g.either(q,3)}
      break
    }
    case 'm21':{
      g.quiz=true
      const wins=[]
      for(const [i,q] of ps.entries()){
        const left=ps[(i+1)%ps.length]
        const guess=yield* g.one(q,'河狸 · '+left.name+' 有几张手牌？',range(138).map(i=>[i,''+i]))
        if(guess===left.hand.length)wins.push(q)
      }
      g.quiz=false
      for(const q of wins)g.gain(q,3)
      break
    }
    case 'm22':g.extra+=2;break
    case 'm23':m(10);break
    case 'm24':score(3);break
    case 'm25':{
      if(ms.length<2||g.field.flatMap(t=>t.friends).length<2)break
      const give=yield* g.cards(p,'选两张社员牌',ms,2)
      const take=yield* g.friends(p,'交换两张桌友',g.field,2)
      take.forEach((c,i)=>{
        const list=g.field.find(t=>t.friends.includes(c)).friends
        list[list.indexOf(c)]=remove(p.hand,give[i]);p.hand.push(c)
      });break
    }
    case 'm26':score(yield* g.discard(p,gs.filter(c=>C[c].type==='美式'),gs.length,label,0));break
    case 'm27':if(ms.length){yield* g.discard(p,ms,1,label);b(4)}break
    case 'm28':for(const q of ps)yield* balance(g,q,3);break
    case 'm29':g.finish(p,label);break
    case 'm30':{const top=maxTables(ps);for(const q of ps)if(q.tables.length===top)g.gain(q,-3);break}
    case 'm31':case 'm34':b(3);break
    case 'm32':score(Math.max(0,5-n));break
    case 'm33':{
      const type=yield* g.one(p,label,[['g','桌游牌堆'],['m','社员牌堆']])
      const shown=g.draw(p,type,5)
      const keep=yield* g.cards(p,'选择保留两张，其余放回牌堆底',shown,2)
      for(const c of shown)if(!keep.includes(c))g.deck[type].unshift(remove(p.hand,c))
      break
    }
    case 'm35':if(g.all.some(t=>t.friends.length===2)){score(1);m(2)}break
    case 'm36':{
      const q=yield* choose(ps.filter(q=>mine(q).length))
      if(q)g.takeFriends(mine(q).map(t=>shuffle([...t.friends])[0]),p)
      break
    }
    case 'm38':{
      const t=yield* chooseTable(t=>!own.includes(t))
      if(t){own.push(remove(g.owner(t).tables,t));g.check(p)}
      break
    }
    case 'm39':{
      const t=yield* chooseTable(t=>german(t)&&t.friends.length>=2)
      if(t)yield* loseFriends(g,p,[t],2,label);break
    }
    case 'm41':if(own.some(german))b(3);if(own.some(wool))m(4);break
    case 'm42':
      yield* g.either(p,4)
      for(const q of others)yield* g.discard(p,p.hand,1,'交给 '+q.name,1,q)
      break
    case 'm43':{
      const q=yield* choose(ps.filter(q=>mine(q).length))
      if(q)yield* loseFriends(g,p,mine(q),5,label,true);break
    }
    case 'm44':g.draw(p,'g',3,true);break
    case 'm45':if(!n)yield* g.either(p,10-p.hand.length);break
    case 'm46':if(ps.every(q=>q.tables.length===n))score(3);break
    case 'm47':p.nextReward=true;break
    case 'm48':for(const q of others)g.steal(p,q,1,isM);break
    case 'm49':{
      let count=0
      for(const q of ps)count+=yield* loseFriends(g,p,mine(q),1,label)
      score(count);break
    }
    case 'm52':p.skip=true;score(4);break
    case 'm53':case 'm54':{const count=own.filter(k==='m53'?german:wool).length;m(count);score(count);break}
    case 'm55':
      if(!p.hand.length&&!p.fame&&!n){
        const cards=b(5)
        for(const c of cards){
          const need=C[c].need
          yield* g.build(p,remove(p.hand,c),m(need).map(v=>remove(p.hand,v)),true,need)
        }
        g.cleanup();g.extra=g.bonus=0
      }break
    case 'm56':
      if(g.ps.length%2===0){
        const q=yield* choose(others)
        if(q){yield* g.either(p,3);yield* g.either(q,3)}
      }break
    case 'm57':{
      const [c]=b(1)
      const t=yield* g.table(p,label,mine(p))
      if(c&&t){g.drop(t.card);t.card=remove(p.hand,c);t.min=g.minimum(p,c);g.cleanup()}break
    }
    case 'm58':score(ps.filter(q=>!q.tables.length).length);break
    case 'm59':{
      const ts=g.field.filter(wool)
      const cs=yield* g.pick(p,label,ts.map(t=>({v:t.card,label:title(t.card),card:t.card})),0,2)
      for(const c of cs)yield* g.participate(p,ts.find(t=>t.card===c))
      break
    }
    case 'm60':case 'm61':
      if(yield* g.one(p,label,[[1,'全员抽三张社员牌'],[0,'全员弃两名桌友']]))for(const q of ps)g.draw(q,'m',3)
      else for(const q of ps)yield* loseFriends(g,q,mine(q),2,label)
      break
    case 'm62':{
      const count=yield* g.one(p,'失去多少声望？',range((g.has(p,'g68')?Math.min(p.fame,1):p.fame)+1).map(i=>[i,String(i)]))
      score(-count)
      for(const q of others)yield* g.discard(q,q.hand,half(count),label)
      break
    }
    case 'm63':p.asleep=true;break
    case 'm64':g.bonus+=2;break
    case 'm65':m(3);yield* g.build(p,k,[],false,0);return true
    case 'm66':{
      const at=yield* g.one(p,'宇宙猫 · 放入社员牌堆',range(g.deck.m.length+1).map(i=>[i,'第 '+(i+1)+' 张']))
      g.deck.m.splice(g.deck.m.length-at,0,k);g.cat=true;return true
    }
    case 'm68':{
      const q=yield* choose(ps)
      g.start=q.id
      if(!g.final)g.jump=q.id
      g.say(q.name+' 成为起始玩家');break
    }
    case 'm69':for(const t of g.field.filter(wool))yield* g.participate(p,t);break
    case 'm71':{
      const prev=g.last[(p.id+g.ps.length-1)%g.ps.length]
      if(prev)for(let i=0;i<2;i++)yield* g.action(p,prev)
      break
    }
  }
  return false
}
