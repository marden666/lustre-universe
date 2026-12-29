let stage,loading3D=false,failed3D=false
function loadScene(){
 if(stage||loading3D||failed3D)return
 loading3D=true
 import('./scene.js').then(m=>{
  stage=m.stage
  if(state?.game&&$('#deal').hidden)render()
 },()=>{failed3D=true;if(state?.game&&$('#deal').hidden)render()})
}
const hats=['cap','beanie','bun','phones']
const settings=()=>({actors:['#e8663c','#368ac1','#efac27','#8271bf'].map((color,i)=>({color,size:1,hat:hats[i]})),view:'first',zoom:1,gap:.089,speed:1.08,eye:1.58,walk:1.45,width:.19,spring:9,arc:.42,tilt:.17,volume:.24,bounce:.032,spread:.115,handY:.38,light:2.3,elbow:.59,pitch:.62,pose:[0,0,0]})
let scene,motion,opts=settings()
const $=s=>document.querySelector(s)
const main=$('main'),dialog=$('dialog'),inside=$('#inside')
const {cards:C,rules,terms}=await (await fetch('cards.json')).json()
const key=location.pathname
const host=location.hash.slice(1)
if(host){localStorage.setItem(key+'host',host);history.replaceState(null,'',key)}
let auth=localStorage.getItem(key)||localStorage.getItem(key+'host')
let state,mode='',chosen=[],values=[],busy=false,timer,polling=false
const titles={m:'招募社员',g:'寻找桌游',build:'组局',join:'参与',use:'释放自我',bonus:'额外组局'}
const glyph={德式:'☀',毛线:'✦',美式:'☾',社员:'✧'}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const button=(a,text,v='',cls='',disabled=false)=>`<button data-a="${a}" data-v="${esc(v)}" class="${cls}" ${disabled?'disabled':''}>${text}</button>`
function toast(s){clearTimeout(timer);$('output').hidden=false;$('output').textContent=s;timer=setTimeout(()=>$('output').hidden=true,3200)}
function show(html){inside.innerHTML=html;if(!dialog.open)dialog.showModal();dialog.scrollTop=0}
async function call(action,data={}){
  const res=await fetch('api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,auth,rev:state?.rev,...data})})
  const r=await res.json()
  if(res.status===401){localStorage.removeItem(key);auth=localStorage.getItem(key+'host');state=null;render()}
  if(!res.ok)throw Error(r.error)
  return r
}
function update(r){
  if(r.left){localStorage.removeItem(key);location.assign('/');return}
  if(r.auth){localStorage.setItem(key,r.auth);auth=r.auth}
  if(state&&r.rev<=state.rev)return
  const opening=state&&!state.game&&r.game&&!r.motion&&r.game.hand.length===5
  if(state&&state.invite!==r.invite&&dialog.open&&dialog.querySelector('.ticket,#link'))dialog.close()
  finishDeal()
  motion=state?.game?r.motion:null;state=r;mode='';chosen=[];values=[]
  if(state.game?.players[state.id].count===null||state.game?.prompt?.options||state.game?.result)dialog.close()
  render()
  if(opening)startDeal()
}
async function poll(){
  if(polling)return
  polling=true
  while(state){
    try{update(await call('poll'))}
    catch(e){if(!state)break;toast('连接中断，正在重连…');await new Promise(r=>setTimeout(r,2500))}
  }
  polling=false
}
async function act(action,data){
  if(busy)return
  busy=true
  try{update(await call(action,data));poll()}
  catch(e){toast(e.message)}
  finally{busy=false}
}
const label=k=>C[k].title||C[k].name
function tag(k){
  const c=C[k],type=c.type||'社员'
  return `<span class="tag ${type}">${glyph[type]} ${type} ${c.need?c.need+(c.max?'–'+c.max:'')+'人':''}</span>`
}
const nameOf=k=>C[k].type?C[k].name:(C[k].name?C[k].name+' · ':'')+C[k].title
function detail(k){
  const c=C[k],type=c.type||'社员'
  return `<article class="portrait ${type}">${tag(k)}<div class="emblem"><b>${glyph[type]}</b></div><h3>${nameOf(k)}</h3><p>${c.text}</p><footer>✦　辉光宇宙　✦</footer></article>`
}
function invitation(){
 const {invite,code}=state
 if(!invite)return '<p>邀请暂不可用。请房主检查开桌窗口，等待公网验证或切换线路。</p>'
 const local=invite.startsWith('http://127.')
 const qr=qrcode(0,'M')
 qr.addData(invite);qr.make()
 return `<div class="ticket">${local?'':qr.createSvgTag(3,12)}
 <div><small>${local?'本机试玩 · 其他浏览器入座':invite.startsWith('http:')?'同一 Wi-Fi · 扫码入座':'扫码入座'}</small>
 <b>${esc(code||'好友邀请')}</b>${button('copy','复制邀请链接')}${!local&&navigator.share?button('native','分享'):''}</div></div>`
}
function lobby(){
 const local=!!localStorage.getItem(key+'host')
 if(state){
  const {names,id}=state
  main.innerHTML=`<section class="room"><div class="hero"><h1>辉光宇宙</h1>
   <div class="seatmap"><div class="felt"><img src="seal.svg" alt=""></div>
    ${[0,1,2,3].map(i=>`<div class="chair seat${i} ${names[i]?'occupied':''}">${names[i]?'<b>'+['☀','☾','✦','✿'][i]+'</b><strong>'+esc(names[i])+'</strong><small>'+(i===0?'房主':'已入座')+(i===id?' · 我':'')+'</small>':'<button data-a="share">＋ 邀请</button>'}</div>`).join('')}
   </div></div>
   <aside><small>✦　等待好友入座　✦</small><h2>好友牌桌　<em>${names.length} / 4</em></h2>
   <div class="seats">${names.map((name,i)=>`<div class="sat"><i>${i+1}</i>${esc(name)}${!i?' · 房主':''}${i===id?'（我）':''}${i&&!id?button('kick','移出',i):''}</div>`).join('')}</div>
   ${invitation()}
   ${!id?button('start',names.length<2?'还需一位好友':'开始游戏 →','','wide primary',names.length<2):button('leave','离开房间','','wide')}
   ${id?'<small>等待房主开始游戏</small>':''}</aside></section>`
  return
 }
 main.innerHTML=`<section class="lobby"><div class="hero"><div class="art"><img src="seal.svg" alt=""></div>
  <h1>辉光宇宙</h1><div class="en">LUSTRE UNIVERSE</div><p>2 – 4 人　 ·　15 – 25 分钟</p></div>
  <aside><small>✦　${local?'房主席':'好友邀请'}　✦</small><h2>${local?'开一桌':'加入牌桌'}</h2>
  <form><label for="nickname">你的昵称</label><input id="nickname" required maxlength="12" placeholder="输入社员昵称" autocomplete="off"><button class="primary wide">${local?'创建房间':'入座'}　→</button></form></aside></section>`
}
function slots(g,a){
 const hand=g.hand,ms=chosen.filter(k=>hand.includes(k)&&k[0]==='m')
 const board=chosen.find(k=>k[0]==='g'||!hand.includes(k))
 const join=mode==='join'
 const available=join?g.players.flatMap(p=>p.tables.map(t=>({k:t.card,name:p.name+' · '+t.friends.length+'人'}))):hand.filter(k=>k[0]==='g').map(k=>({k,name:a.needs[k]+' 人组局'}))
 const count=join?1:a.needs[board]||0
 const handCount=hand.filter(k=>k[0]==='m').length
 return '<div class="picker">'+available.map(({k,name})=>button('choose','<b>'+label(k)+'</b><small>'+esc(name)+'</small>',k,'destination '+(C[k].type||'德式')+(board===k?' selected':''),!join&&a.needs[k]>handCount)).join('')+
 (count?'<div class="spots">'+Array.from({length:count},(_,i)=>ms[i]?button('choose',label(ms[i])+' ×',ms[i],'filled'):'<span>＋</span>').join('')+'</div>':'')+
 (!join&&board&&ms.length<count?button('fill','补齐社员'):'')+'</div>'
}

function table(t){
  const c=C[t.card],type=c.type||'德式'
  const marked=chosen.includes(t.card), choosing=mode==='join'
  return button(choosing?'choose':'table',`<small>${glyph[type]} ${type} · ${t.friends.length}${c.max?'/'+c.max:''} 人</small><strong>${label(t.card)}</strong><span>${t.shield?'守护 · ':''}${t.expire!=null?'待解散 · ':''}最低 ${t.min} 人</span>`,t.card,'table '+type+(marked?' selected':''))
}
function handcard(k){
  const c=C[k],chosenNow=chosen.includes(k)
  return button(mode?'choose':'info',`${tag(k)}<strong>${c.name||c.title}</strong>${c.title&&c.name?'<b>'+c.title+'</b>':''}<span>${c.text}</span>`,k,'card '+(c.type||'社员')+(chosenNow?' selected':''))
}
function work(g,a){
  if(!a)return actionBar(g,null)
  if(a.options){
    const many=a.max>1
    let choices=a.options.map(({label,card},i)=>button('value',card?miniCard(card)+'<span>'+C[card].text+'</span>':esc(label),i,(card?'smallCard '+(C[card].type||'社员')+' ':'')+(values.includes(i)?'selected':''))).join('')
    if(a.options.length>30&&!a.options[0].card)choices=`<input type="number" id="num" min="${a.options[0].v+(a.label.includes('宇宙猫')?1:0)}" max="${a.options.at(-1).v+(a.label.includes('宇宙猫')?1:0)}" placeholder="输入数字" inputmode="numeric">`
    return `<div class="prompt"><b>${esc(a.label)}</b>　${many?'已选 '+values.length+' / '+a.max:''}
    <div class="choices">${choices}</div>${button('confirm','确认选择','','primary',values.length<a.min&&!choices.includes('id="num"'))}${!a.min?button('skip','跳过'):''}</div>`
  }
  if(mode){
    const ms=chosen.filter(k=>k.startsWith('m')&&g.hand.includes(k)),card=chosen.find(k=>k.startsWith('g')||!g.hand.includes(k))
    let text,ok
    if(mode==='join'){text='选一张社员牌和场上的一局桌游';ok=ms.length&&card}
    else if(mode==='use'){text=ms.length?C[ms[0]].text:'选择要释放的社员牌';ok=ms.length}
    else {text=card?label(card)+' · 已选 '+ms.length+' / '+a.needs[card]+' 名社员':'选择手中的桌游牌和社员牌';ok=card&&ms.length===a.needs[card]}
    return `${mode==='use'?'':slots(g,a)}<div class="actions"><b>${text}</b>${button('cancel','取消')}${button('submit','确认'+titles[mode],'','primary',!ok)}</div>`
  }
  return actionBar(g,a)
}
function actionBar(g,a){
 const status=a?(a.only?'追加行动':'轮到你了'):'等待 '+esc(g.players[g.wait]?.name||'其他玩家')
 const buttons=Object.keys(titles).filter(t=>t!=='bonus'||a?.types.includes(t))
 return '<div class="actions regular"><b>'+status+'</b>'+buttons.map(t=>button('action',titles[t],t,t==='build'?'primary':'',!a?.types.includes(t))).join('')+'</div>'
}
let dealTimer
function finishDeal(){
 clearTimeout(dealTimer)
 scene?.stopDeal()
 $('#deal').hidden=true
 document.body.classList.remove('dealing')
 document.querySelectorAll('.arriving').forEach(el=>el.classList.remove('arriving'))
}
function startDeal(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const step=410,duration=395,start=performance.now()+100
 const offset=((state.id-state.game.start+state.names.length)%state.names.length)*65
 document.body.classList.add('dealing')
 $('#deal').hidden=false
 scene?.deal(start,step,duration)
 const cards=[...document.querySelectorAll('.hand .card')]
 cards.forEach(el=>el.classList.add('arriving'))
 let n=0
 function next(){
  $('#deal span').textContent='发牌中　'+n+' / 5'
  dealTimer=setTimeout(()=>{
   const el=cards[n++]
   el.classList.remove('arriving')
   el.animate([{opacity:0,transform:'perspective(420px) translateY(-22px) rotateY(85deg)'},{opacity:1,transform:'perspective(420px) translateY(-2px) rotateY(-5deg)',offset:.78},{transform:'none'}],{duration:250})
   if(n<cards.length)next()
   else{ $('#deal span').textContent='起手牌　5 / 5';dealTimer=setTimeout(()=>{finishDeal();if(!scene)render()},300) }
  },Math.max(0,start+offset+n*step+duration-65-performance.now()))
 }
 next()
}
function pickWorld({key,deck,child}){
 finishDeal()
 if(deck&&state.game.prompt?.types?.includes(deck))move({type:deck})
 if(key){
  if(state.game.hand.includes(key)){if(mode)choose(key);else inspect(key)}
  else if(mode==='join')choose(key)
  else gallery(key,child)
 }
}
function render(){
  $('#invite').hidden=!state?.invite
  $('#stage').hidden=!state?.game
  document.body.classList.toggle('playing',!!state?.game)
  if(state)loadScene()
  if(!state?.game){finishDeal();scene?.reset();resetSocial();dismiss();lobby();return}
  const {id,game:g}=state,a=g.prompt
  if(!scene&&stage&&!failed3D){
   try{scene=stage($('#world'),C,pickWorld)}
   catch{failed3D=true}
   finishDeal()
  }
  $('#stage').classList.toggle('flat',!scene)
  $('#flat').hidden=!!scene
  if(!scene)$('#flat').textContent=failed3D?'简易牌桌 · 3D 不可用':'3D 加载中 · 可以先出牌'
  const staged=['build','bonus'].includes(mode)?chosen.find(k=>k[0]==='g'):null

  $('#stage').classList.toggle('top',opts.view==='top')
  if(motion||(inspected&&!g.hand.includes(inspected)))dismiss()
  scene?.update(g,id,opts,motion,staged);motion=null
  for(const b of document.querySelectorAll('#cam [data-v]'))b.classList.toggle('selected',b.dataset.v===opts.view)
  const rows=g.players.map(p=>`<section class="area ${p.id===g.turn?'active':''}"><div class="person">
    <div><i>${p.id+1}</i><b>${esc(p.name)}${p.id===id?' · 我':''}</b> ${p.id===g.start?'✦':''}</div>
    <small>${p.five?'已达五局':p.tables.length+' / 5 局'}　${p.count??'?'} 手牌${p.asleep?' · 睡眠':''}</small><em><span class="coin">✦</span> ${p.fame} 声望</em></div>
    <div class="tables">${p.tables.map(table).join('')||'<span class="empty">◇　尚未组局</span>'}</div></section>`).join('')
  $('#seats').innerHTML=rows
  const results=g.result?`<section class="results"><small>终局 · ${esc(g.reason)}</small><h2>${g.result.filter(r=>r.win).map(r=>esc(state.names[r.id])).join('、')} 获胜</h2>
    ${g.result.map(r=>`<p>${esc(state.names[r.id])}　${r.five?'✦ 五局资格 · ':''}${r.fame} 声望 + ${r.friends} 桌友 = ${r.score} 分　累计 ${r.built} 局</p>`).join('')}
    ${id===0?button('again','再开一局','','primary'):''}</section>`:''
  const scroll=$('.hand')?.scrollLeft||0
  main.innerHTML=`<div class="board">${results}<div class="bar"><b>辉光宇宙　·　第 ${g.round} 回合</b>
    <span>社员 ${g.piles[0][0]}　桌游 ${g.piles[1][0]}${g.cat?'　宇宙猫在第 '+g.cat+' 张':''}</span>${button('history','牌局记录')}</div>
    ${g.reason?'<div class="reason">公平轮 · '+esc(g.reason)+'</div>':''}
    <div class="news">✦　${esc(g.log[0])}</div>
    ${g.result?'':work(g,a)}<div class="hand">${g.hand.map(handcard).join('')}</div></div>`
  $('.hand').scrollLeft=scroll
  main.scrollTop=0
}

function choose(k){
  const g=state.game
  if(chosen.includes(k)){chosen=chosen.filter(c=>c!==k);scene?.inspect(null)}
  else{
    const game=k.startsWith('g')||!g.hand.includes(k)
    if(!game&&['build','bonus'].includes(mode)&&!chosen.some(c=>c[0]==='g'))return toast('先盖放一张桌游牌')
    if(game&&mode==='use'||mode==='join'&&game&&g.hand.includes(k))return toast('请选社员牌')
    if(game||['join','use'].includes(mode))chosen=chosen.filter(c=>(c[0]==='g'||!g.hand.includes(c))!==game)
    if(['build','bonus'].includes(mode)){
     if(game){
      const need=g.prompt.needs[k]
      if(need>g.hand.filter(c=>c[0]==='m').length)return toast('社员不足，先招募更多社员')
      chosen=chosen.slice(0,need)
     }else if(chosen.filter(c=>c[0]==='m').length>=g.prompt.needs[chosen.find(c=>c[0]==='g')])return toast('人数已齐，可先点选要换下的社员')
    }
    chosen.push(k);if(!game&&opts.view==='first')scene?.inspect(k)
  }
  render()
}
function move(input){
 dismiss()
 return act('move',{input})
}
document.addEventListener('submit',e=>{e.preventDefault();act('join',{name:$('#nickname').value})})
document.addEventListener('click',async e=>{
  const btn=e.target.closest('[data-a]')
  if(!btn)return
  const {a,v}=btn.dataset,g=state?.game,q=g?.prompt
  if(!$('#deal').hidden)finishDeal()
  switch(a){
    case 'skipDeal':if(!scene)render();break
    case 'fullscreen':{
     if(document.fullscreenElement){await document.exitFullscreen();break}
     try{await document.documentElement.requestFullscreen?.({navigationUI:'hide'})}catch{}
     try{await screen.orientation.lock('landscape')}catch{
      if(matchMedia('(orientation:portrait)').matches)toast('请关闭系统方向锁定，将手机横过来')
     }
     break
    }
    case 'lobby':window.open('/','_blank','noopener');break
    case 'share':show('<h2>邀请好友</h2>'+invitation());break
    case 'native':try{await navigator.share({title:'辉光宇宙',url:state.invite})}catch{}break
    case 'audio':opts.volume=opts.volume?0:.24;btn.textContent=opts.volume?'音效开':'音效关';break
    case 'fill':{
      const board=chosen.find(k=>k[0]==='g')
      if(board&&q?.needs?.[board])chosen.push(...g.hand.filter(k=>k[0]==='m'&&!chosen.includes(k)).slice(0,q.needs[board]-chosen.length+1))
      render();break
    }
    case 'participate':dismiss();mode='join';chosen=[v];render();break
    case 'targets':targets();break
    case 'egg':$('#targets').hidden=true;interact('egg',+v);break
    case 'slap':interact('slap',+v);break
    case 'focusCard':gallery(...v.split(':'));break
    case 'zin':scene.zoom(1.25);break
    case 'zout':scene.zoom(.8);break
    case 'home':opts.zoom=1;scene.home();break
    case 'dismiss':dismiss();break
    case 'camera':$('#targets').hidden=true;dismiss();opts.view=v;opts.zoom=1;scene.home();render();break
    case 'close':dialog.close();break
    case 'copy':
      if(!state.invite){dialog.close();toast('邀请已失效，请检查开桌窗口');break}
      try{await navigator.clipboard.writeText(state.invite);toast('已复制邀请链接')}
      catch{show('<h2>邀请链接</h2><input id="link" readonly value="'+esc(state.invite)+'"><p>可长按或按 Ctrl+C 复制。</p>');$('#link').select();try{if(document.execCommand('copy')){dialog.close();toast('已复制邀请链接')}}catch{}}
      break
    case 'kick':act(a,{input:+v});break
    case 'again':    case 'start':case 'leave':act(a);break
    case 'rules':{
      const sections={...rules,'无桌友弃置':'桌友少于本局组局时所需人数就自动解散。ROOT 的减员效果在组局时锁定。毛线达到人数上限后先结算参与效果，再解散。','判例':'声望最低为零，除法向下取整。座次按编号循环，下一位为左手边。桌友分归桌主。'}
      show('<h2>玩法说明</h2>'+Object.entries(sections).slice(1).map(([k,t])=>'<h3>'+k+'</h3><p>'+t+'</p>').join(''));break
    }
    case 'history':show('<h2>牌局记录</h2><p>社员弃牌 '+g.piles[0][1]+'　桌游弃牌 '+g.piles[1][1]+'</p>'+g.log.map(s=>'<p>'+esc(s)+'</p>').join(''));break
    case 'library':{
      show('<h2>牌库 · 137</h2><input id="search" placeholder="搜索牌名、类型或效果"><div id="list"></div>')
      const search=$('#search')
      search.oninput=()=>$('#list').innerHTML=Object.keys(C).filter(k=>[nameOf(k),C[k].type||'社员',C[k].text].join('').toLowerCase().includes(search.value.trim().toLowerCase())).map(detail).join('')
      search.oninput();break
    }
    case 'table':gallery(v);break
    case 'info':inspect(v);break
    case 'from':{dismiss();dialog.close();const [t,c]=v.split(':');mode=t;choose(c);break}
    case 'action':dismiss();if(['m','g'].includes(v))move({type:v});else{mode=v;render()}break
    case 'choose':choose(v);break
    case 'cancel':dismiss();mode='';chosen=[];render();break
    case 'submit':{
      const ms=chosen.filter(k=>k[0]==='m'&&g.hand.includes(k)),card=chosen.find(k=>k[0]==='g'||!g.hand.includes(k))
      move(['build','bonus'].includes(mode)?{type:mode,card,friends:ms}:{type:mode,card:ms[0],target:card});break
    }
    case 'value':
      if(values.includes(+v))values=values.filter(i=>i!==+v)
      else if(q.max===1)values=[+v]
      else if(values.length<q.max)values.push(+v)
      render();break
    case 'skip':move([]);break
    case 'confirm':{
      const num=$('#num')
      if(num){
        if(!num.value||!num.checkValidity())return toast('请输入范围内的整数')
        move([+num.value-(q.label.includes('宇宙猫')?1:0)])
      }else move(values.map(i=>q.options[i].v))
      break
    }
  }
})
let inspected=null,posePending=false
function dismiss(){$('#gallery').hidden=true;inspected=null;$('#peek').hidden=true;scene?.inspect(null)}
function inspect(k){
 $('#gallery').hidden=true
 if(inspected===k)return dismiss()
 inspected=k
 scene?.inspect(k)
 const actions=k.startsWith('m')?['use','join']:['build','bonus']
 $('#peek').innerHTML=button('dismiss','×','','close')+detail(k)+actions.filter(t=>state.game.prompt?.types?.includes(t)).map(t=>button('from',titles[t],t+':'+k,'primary')).join('')
 $('#peek').hidden=false
}
window.addEventListener('keydown',e=>{if(e.key==='Escape')dismiss()})
let seq=0,lockUntil=0,qteTimer,greyTimer,splatTimer,liveQ=null
function resetSocial(){
 seq=lockUntil=0;liveQ=null
 $('#qte').hidden=true;$('#targets').hidden=true
}
function showGameEvent(e){
 scene.event(e)
 if(e.kind==='egg')return
 if(e.to!==state.id)return
 scene.recenter();dismiss()
 lockUntil=performance.now()+(e.kind==='slap'?1000:480)
 if(e.kind==='slap'){
  document.body.classList.add('stunned');clearTimeout(greyTimer)
  greyTimer=setTimeout(()=>document.body.classList.remove('stunned'),1000)
 }else{
  const el=$('#splat');el.removeAttribute('hidden')
  clearTimeout(splatTimer);splatTimer=setTimeout(()=>el.setAttribute('hidden',''),900)
 }
}
function receive(data){
 if(!data||!state?.game||data.seq<seq)return
 scene.peers(data.poses)
 for(const event of data.events)if(event.num>seq)showGameEvent(event)
 seq=data.seq
 const q=data.challenge,el=$('#qte')
 if(q&&q.ms>0){
  if(liveQ!==q.from){
   liveQ=q.from;el.hidden=false;el.dataset.v=String(q.from)
   el.querySelector('span').textContent=state.names[q.from]+' 靠得太近'
   el.querySelector('i').animate([{transform:'scaleX(1)'},{transform:'scaleX(0)'}],{duration:q.ms,fill:'forwards'})
   if(dialog.open)dialog.close()
  }
  clearTimeout(qteTimer);qteTimer=setTimeout(()=>{el.hidden=true;liveQ=null},q.ms)
 }else{el.hidden=true;liveQ=null}
}
async function interact(kind,to){
 try{
  receive(await call('interact',{input:{kind,to},after:seq}))
 }catch(e){toast(e.message)}
}
function targets(){
 const el=$('#targets')
 el.hidden=!el.hidden
 if(!el.hidden)el.innerHTML=state.game.players.filter(p=>p.id!==state.id).map(p=>button('egg','🥚 '+esc(p.name),p.id)).join('')
}
setInterval(async()=>{
 if(!scene||!state?.game||posePending||document.hidden)return
 const id=state.id,now=performance.now()
 const pose=opts.view==='first'&&now>lockUntil?opts.pose:[0,0,0]
 if(now<lockUntil)scene.recenter()
 posePending=true
 try{
  const start=performance.now()
  const r=await call('pose',{input:pose,after:seq})
  if(state?.game&&state.id===id){
   receive(r)
   $('#network').textContent=Math.round(performance.now()-start)+' ms'
  }
 }catch{$('#network').textContent='重连中'}finally{posePending=false}
},110)
function gallery(k,child){
 const t=state.game.players.flatMap(p=>p.tables).find(t=>t.card===k)
 if(!t)return
 dismiss()
 const current=child&&t.friends.includes(child)?child:k
 const el=$('#gallery')
 el.innerHTML=button('dismiss','×','','close')+
 '<div class="heroCard">'+detail(current)+(state.game.prompt?.types?.includes('join')?button('participate','加入本桌',k,'primary wide'):'')+'</div><div class="fan">'+[k,...t.friends].map(c=>button('focusCard',miniCard(c),k+':'+c,'smallCard '+(C[c].type||'社员')+(c===current?' selected':''))).join('')+'</div>'
 el.hidden=false
}
function miniCard(k){
 const c=C[k],type=c.type||'社员'
 return '<span class="sigil">'+glyph[type]+'</span><strong>'+label(k)+'</strong><small>'+(c.type?c.type+' · '+c.need+'人':c.name||'社员')+'</small>'
}
function installPad(){
 const pad=$('#pad')
 for(const b of pad.querySelectorAll('[data-key]')){
  const up=()=>scene?.key(b.dataset.key,false)
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);scene?.key(b.dataset.key,true)}
  b.onlostpointercapture=b.onpointerup=b.onpointercancel=up
 }
}
function screenLabel(){
 $('#screen').textContent=document.fullscreenElement?'退出全屏':matchMedia('(orientation:portrait)').matches?'横屏':document.fullscreenEnabled?'全屏':''
 $('#screen').hidden=!$('#screen').textContent
}
document.addEventListener('fullscreenchange',screenLabel)
window.addEventListener('resize',screenLabel)
screenLabel()
installPad()

const pendingName=sessionStorage.getItem(key+'name')
sessionStorage.removeItem(key+'name')
if(localStorage.getItem(key))act('poll')
else{
 render()
 if(pendingName){$('#nickname').value=pendingName;act('join',{name:pendingName})}
}
