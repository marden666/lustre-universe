import {botMove} from './bots.js'
import {gzipSync} from 'node:zlib'
import {networkInterfaces,tmpdir} from 'node:os'
import {Social} from './web/social.js'
import http from 'node:http'
import {randomBytes,createHash} from 'node:crypto'
import {readFileSync,existsSync,writeFileSync,unlinkSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {Game} from './game.js'
const token=()=>randomBytes(20).toString('hex')
const mime={png:'image/png','html':'text/html','js':'text/javascript','css':'text/css','svg':'image/svg+xml','json':'application/json'}
const assets=['social.js','props.js','touch.css','board.css','three.module.min.js','meshes.json','back.png','scene.js','qrcode.js','lobby.css','index.html','ui.js','style.css','seal.svg','cards.json']
// Only immutable game resources are shared between rooms. API responses stay private.
const resources=new Map()
function asset(req,res,file){
 let entry=resources.get(file)
 if(!entry){
  const src=file==='cards.json'?'data/':'web/'
  const data=readFileSync(new URL('./'+src+file,import.meta.url))
  const type=mime[file.split('.').at(-1)]
  entry={data,type,gzip:type!=='image/png'&&data.length>1000?gzipSync(data):null}
  resources.set(file,entry)
 }
 const zipped=entry.gzip&&/\bgzip\b/.test(req.headers['accept-encoding']||'')
 const bytes=zipped?entry.gzip:entry.data
 if(zipped)res.setHeader('Content-Encoding','gzip')
 res.setHeader('Vary','Accept-Encoding')
 res.writeHead(200,{'Content-Type':entry.type+'; charset=utf-8','Content-Length':bytes.length})
 res.end(bytes)
}
export function createRoom(code=""){
  const host=token(),key=token(),path='/'+key+'/'
  let motion=null,invite='',version=0,game=null
  let social;const seats=[],waiting=new Set()
  function play(id,input){
        game.validate(id,input)
        motion=Array.isArray(input)?{who:id,type:'effect'}:{who:id,type:input.type,...(['build','bonus'].includes(input.type)?{card:input.card,friends:input.friends}:['join','use'].includes(input.type)?{card:input.card,target:input.target}:{})}
  }
  let botTimer
  function sync(){
    version++
    for(const finish of [...waiting])finish()
    clearTimeout(botTimer)
    const id=game?.prompt?.who,bot=seats[id]?.bot
    if(!bot)return
    botTimer=setTimeout(()=>{
      const input=botMove(game.view(id),bot-1)
      play(id,input)
      sync()
    },!motion?2900:game.prompt.options?850:1700)
    botTimer.unref()
  }
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
    const send=(obj,status=200)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj))
    }
    try{
      const url=req.url.split('?')[0]
      if(!url.startsWith(path))return send({error:'无效的邀请链接'},404)
      const file=url.slice(path.length)||'index.html'
      if(req.method==='GET'&&assets.includes(file)){
        return asset(req,res,file)
      }
      if(req.method!=='POST'||file!=='api'||req.headers['content-type']!=='application/json')return send({},404)
      let body=''
      for await(const b of req){body+=b;if(body.length>5000)return send({},413)}
      const {action,auth,name,rev,input}=JSON.parse(body)
      let id=seats.findIndex(s=>s.auth===auth)
      const state=()=>({rev:version,id,code,invite,motion,bots:seats.map(s=>!!s.bot),names:seats.map(s=>s.name),game:game?.view(id)})
      if(action==='join'&&id<0){
        const nickname=String(name??'').trim().slice(0,12)
        if(!nickname||seats.some(s=>s.name===nickname))throw Error('请换一个未使用的昵称')
        if(!seats.length&&auth!==host)throw Error('房主还没入座，请稍后再试')
        if(game||seats.length>=4)throw Error('已经开局或座位已满')
        id=seats.length
        seats.push({auth:token(),name:nickname});sync()
        return send({...state(),auth:seats[id].auth})
      }
      if(id<0)return send({error:'请先入座'},401)
      if((action==='pose'||action==='interact')&&game){
        const now=Date.now(), after=JSON.parse(body).after??0
        if(action==='pose')social.pose(id,input,now)
        else social.act(id,input.kind,input.to,now)
        return send(social.view(id,after,now))
      }
      if(action==='poll'){
        if(rev!==version)return send(state())
        if(waiting.size>32)return send({error:'连接过多'},429)
        const finish=()=>{clearTimeout(timer);waiting.delete(finish);if(!res.destroyed)send(state())}
        const timer=setTimeout(finish,7000)
        waiting.add(finish)
        res.once('close',()=>{clearTimeout(timer);waiting.delete(finish)})
        return
      }
      if(action==='join')return send(state())
      if(rev!==version)throw Error('桌面刚刚更新，请重新选择')
      if(action==='bot'&&id===0&&!game&&seats.length<4){
        const bot=[1,2,3].find(b=>!seats.some(s=>s.bot===b))
        let name=['松子','阿焰','团团'][bot-1]+' · AI'
        while(seats.some(s=>s.name===name))name+='✦'
        seats.push({auth:token(),bot,name})
      }else if(action==='start'&&id===0&&seats.length>=2&&!game){
        social=new Social(seats.length);motion=null;game=new Game(seats.map(s=>s.name));game.begin()
      }else if(action==='again'&&id===0&&game?.result)game=null
      else if(action==='move'&&game){
        play(id,input)
      }
      else if(action==='leave'&&!game&&id>0){seats.splice(id,1);sync();return send({left:true})}
      else if(action==='kick'&&!game&&!id&&Number.isInteger(input)&&input>0&&input<seats.length)seats.splice(input,1)
      else throw Error('当前无法操作')
      sync();send(state())
    }catch(e){
      if(e.code||e instanceof TypeError||e instanceof SyntaxError){console.error('Invalid request:',e.name);return send({error:'请求失败，请检查房间状态'},400)}
      send({error:e.message},400)
    }
  })
  return {server,host,path,setInvite(url){invite=url?url+path:'';sync()}}
}
// Anonymous alternate tunnel. Verify the host key published at localhost.run/docs/security.
export function openAlternate(port){
  const known=tmpdir()+'/lustre-'+token()+'.hosts'
  writeFileSync(known,'localhost.run ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAILVqOuSMnyeGDVO1lG6EaG5In/dXABCchhmHKkuRU2s9\n',{flag:'wx',mode:0o600})
  const options=['BatchMode=yes','IdentitiesOnly=yes','IdentityFile=none','IdentityAgent=none','PubkeyAuthentication=no','PasswordAuthentication=no','ForwardAgent=no','StrictHostKeyChecking=yes','GlobalKnownHostsFile=none','UserKnownHostsFile="'+known.replaceAll('\\','/')+'"','HostKeyAlgorithms=ssh-ed25519','ExitOnForwardFailure=yes','ServerAliveInterval=15','ServerAliveCountMax=3','ConnectTimeout=12']
  const child=spawn('ssh',['-T','-F','none',...options.flatMap(o=>['-o',o]),'-R','80:127.0.0.1:'+port,'nokey@localhost.run','--','--output','json'],{windowsHide:true,stdio:['ignore','pipe','pipe']})
  function cleanup(){try{unlinkSync(known)}catch{}}
  const stop=()=>{child.kill();cleanup()}
  child.once('close',()=>{process.off('exit',stop);cleanup()})
  process.once('exit',stop)
  return child
}
export const hash='6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'
export function tunnel(origin,ready,closed,alternate=false){
  const bin=fileURLToPath(new URL('./tools/cloudflared.exe',import.meta.url))
  if(!alternate&&(!existsSync(bin)||createHash('sha256').update(readFileSync(bin)).digest('hex')!==hash))
    throw Error('缺少已校验的 cloudflared，请从公网开桌脚本选择 1 安装')
  const proc=alternate?openAlternate(new URL(origin).port):spawn(bin,['tunnel','--no-autoupdate','--protocol','http2','--url',origin],{windowsHide:true})
  let reason='',buf=''
  if(alternate){
    proc.stdout.on('data',chunk=>{
      buf+=chunk
      while(buf.includes('\n')){
        const line=buf.slice(0,buf.indexOf('\n'))
        buf=buf.slice(line.length+1)
        const address=alternateUrl(line)
        if(address)ready(address)
      }
      if(buf.length>65536)buf=''
    })
    proc.stderr.on('data',data=>{
      if(/host key verification failed/i.test(String(data)))reason='备用线路主机身份校验失败，已停止连接'
    })
  }else{
    const read=data=>{
      const text=String(data)
      const url=text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0]
      if(url)ready(url)
      if(/\b429\b/.test(text))reason='Cloudflare 429 · 临时网址申请被限流，尚未生成可用邀请'
    }
    proc.stdout.on('data',read);proc.stderr.on('data',read)
  }
  const stop=()=>proc.kill()
  process.once('exit',stop)
  proc.on('error',e=>{reason=e.code==='ENOENT'?'未找到联机组件，请检查 OpenSSH 客户端或 cloudflared':'无法启动联机组件'})
  proc.once('close',()=>{process.off('exit',stop);closed(reason||'公网线路已关闭')})
  return proc
}

export function alternateUrl(line){
  try{
    const data=JSON.parse(line).data
    if(!data||data.port==null||typeof data.address!=='string')return
    const address=data.address.trim().toLowerCase().replace(/^https?:\/\//,'').replace(/(:80)?\/?$/,'')
    if(/^[a-z0-9-]+\.(?:app\.)?lhr\.life$/.test(address))return 'https://'+address
  }catch{}
}

// An HTTPS landing page alone does not prove the tunnel reaches this server.
export async function checkRoute(url,nonce){
  try{
    const r=await fetch(url+'/check/'+nonce,{signal:AbortSignal.timeout(5500),redirect:'error'})
    if(!r.ok||r.headers.get('content-type')!=='text/plain')return false
    return await r.text()===nonce
  }catch{return false}
}
function connect(room,origin,open,alternate){
 let active=false,opened=false
 function tryRoute(alt){
  if(active)return
  active=true
  console.log('正在申请临时网址 · '+(alt?'localhost.run':'Cloudflare')+'，验证通过后显示邀请链接')
  let proc,current='',timeout
  const fail=why=>{
    active=false;current='';clearTimeout(timeout);room.setInvite('')
    console.error(why+'。本机牌桌保留。输入 1 重试 Cloudflare，输入 2 使用 localhost.run，回车确认，Ctrl+C 退出。')
  }
  const verify=async url=>{
    if(current===url)return
    current=url
    room.setInvite('')
    clearTimeout(timeout)
    timeout=setTimeout(()=>{console.error('公网地址未能回传测试码，请检查网络或换线路');proc.kill()},32000)
    for(let attempt=0;attempt<4;attempt++){
      await new Promise(r=>setTimeout(r,1400))
      if(current!==url)return
      const ok=await checkRoute(url,room.nonce)
      if(current!==url)return
      if(ok){
        clearTimeout(timeout)
        room.setInvite(url)
        console.log('本机公网回传通过 · 好友大厅\n'+url+'/')
        if(!opened){open();opened=true}
        return
      }
    }
    console.error('网址未通过回传验证，不生成邀请')
    proc.kill()
  }
  try{
    proc=tunnel(origin,verify,fail,alt)
    timeout=setTimeout(()=>{console.error('申请网址超时');proc.kill()},45000)
  }catch(e){fail(e.message)}
 }
 process.stdin.setEncoding('utf8')
 process.stdin.on('data',s=>{if(!active&&/^[12]$/.test(s.trim()))tryRoute(s.trim()==='2')})
 tryRoute(alternate)
}
// Each running server can host multiple tables. Room codes are shared only by invitation.
export function createHub(){
 const nonce=token()
 const rooms=new Map(),codes=new Map(),limits=new Map()
 let origin=''
 const server=http.createServer((req,res)=>{
  const path=req.url.split('?')[0]
  if(req.method==='GET'&&path==='/check/'+nonce){
   res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'})
   return res.end(nonce)
  }
  const prefix='/'+path.split('/')[1]+'/'
  const room=rooms.get(prefix)
  if(room){
   room.touched=Date.now()
   return room.server.emit('request',req,res)
  }
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
  const fail=(code,message)=>{res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8'});res.end(message)}
  if(req.method==='GET'&&['/','/home.js','/style.css','/seal.svg','/lobby.css'].includes(path)){
   const file=path==='/'?'home.html':path.slice(1)
   return asset(req,res,file)
  }
  if(req.method!=='POST'||req.headers['content-type']!=='application/json')return fail(404,'房间不存在或已关闭')
  const client=req.socket.remoteAddress
  let limit=limits.get(client)
  if(!limit||Date.now()-limit.at>60000){limit={at:Date.now(),n:0};limits.set(client,limit)}
  if(++limit.n>50)return fail(429,'操作过快，请稍后再试')
  const json=o=>{res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(o))}
  if(path==='/new'){
   if(rooms.size>=60)return fail(503,'房间已满，请稍后再试')
   let code
   do{code=randomBytes(4).toString('hex').toUpperCase()}while(codes.has(code))
   const created=createRoom(code)
   created.touched=Date.now()
   if(origin)created.setInvite(origin)
   rooms.set(created.path,created);codes.set(code,created.path)
   return json({path:created.path,host:created.host})
  }
  const code=path.split('/')[2]
  if(path.startsWith('/find/')&&codes.has(code))return json({path:codes.get(code)})
  fail(404,'找不到此桌，请核对房间码和服务器地址')
 })
 const cleanup=setInterval(()=>{
  for(const [code,path] of codes)if(Date.now()-rooms.get(path).touched>7200000){rooms.delete(path);codes.delete(code)}
  for(const [ip,item] of limits)if(Date.now()-item.at>60000)limits.delete(ip)
 },60000)
 cleanup.unref();server.on('close',()=>clearInterval(cleanup))
 return {server,nonce,setInvite(url){origin=url;for(const room of rooms.values())room.setInvite(url)}}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.includes('--route-menu')){
    console.log('辉光宇宙 · 公网开桌')
    console.log('1  Cloudflare 临时隧道')
    console.log('2  localhost.run 备用线路（遇到 429 时选这个，需要 OpenSSH 客户端）')
    console.log('Q  退出')
    console.log('公网开启后，选中的服务会中转游戏和牌库。只将邀请发给好友。')
    console.log('请输入线路编号后按回车确认。')
    process.exit(0)
  }
  const room=createHub(),alternate=process.argv.includes('--alternate'),online=alternate||process.argv.includes('--online')
  const lan=process.argv.includes('--lan')&&!online
  const addrs=Object.entries(networkInterfaces()).flatMap(([name,ips])=>ips.map(ip=>({...ip,name})))
    .filter(ip=>ip.family==='IPv4'&&!ip.internal&&/^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(ip.address))
    .sort((a,b)=>rank(b)-rank(a))
  function rank(ip){return /wi-fi|wlan|无线/i.test(ip.name)?2:/virtual|vEthernet|vmware|wsl|vpn/i.test(ip.name)?0:1}
  const addr=lan?addrs[0]?.address:'127.0.0.1'
  if(!addr)throw Error('未找到局域网地址，请连接路由器后再开桌')
  room.server.listen(0,addr,()=>{
    const origin='http://'+addr+':'+room.server.address().port
    const open=()=>{if(process.argv.includes('--open')&&process.platform==='win32')spawn('rundll32.exe',['url.dll,FileProtocolHandler',origin+'/'],{windowsHide:true})}
    console.log('辉光宇宙 · 打开大厅进入游戏\n'+origin+'/')
    if(online)connect(room,origin,open,alternate)
    else{room.setInvite(origin);open()}
    console.log('请保持此窗口开启。按 Ctrl+C 关服，所有对局数据随之清空。')
  })
}
