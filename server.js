import {networkInterfaces} from 'node:os'
import {Social} from './web/social.js'
import http from 'node:http'
import {randomBytes,createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {Game} from './game.js'
const token=()=>randomBytes(20).toString('hex')
const mime={png:'image/png','html':'text/html','js':'text/javascript','css':'text/css','svg':'image/svg+xml','json':'application/json'}
const assets=['social.js','props.js','touch.css','board.css','three.module.min.js','meshes.json','back.png','scene.js','qrcode.js','lobby.css','index.html','ui.js','style.css','seal.svg','cards.json']
export function createRoom(code=""){
  const host=token(),key=token(),path='/'+key+'/'
  let motion=null,invite='',version=0,game=null
  let social;const seats=[],waiting=new Set()
  const sync=()=>{version++;for(const finish of [...waiting])finish()}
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
        const src=file==='cards.json'?'data/':'web/'
        const data=readFileSync(new URL('./'+src+file,import.meta.url))
        res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]+'; charset=utf-8'})
        return res.end(data)
      }
      if(req.method!=='POST'||file!=='api'||req.headers['content-type']!=='application/json')return send({},404)
      let body=''
      for await(const b of req){body+=b;if(body.length>5000)return send({},413)}
      const {action,auth,name,rev,input}=JSON.parse(body)
      let id=seats.findIndex(s=>s.auth===auth)
      const state=()=>({rev:version,id,code,invite,motion,names:seats.map(s=>s.name),game:game?.view(id)})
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
        const timer=setTimeout(finish,15000)
        waiting.add(finish)
        res.once('close',()=>{clearTimeout(timer);waiting.delete(finish)})
        return
      }
      if(action==='join')return send(state())
      if(rev!==version)throw Error('桌面刚刚更新，请重新选择')
      if(action==='start'&&id===0&&seats.length>=2&&!game){
        social=new Social(seats.length);motion=null;game=new Game(seats.map(s=>s.name));game.begin()
      }else if(action==='again'&&id===0&&game?.result)game=null
      else if(action==='move'&&game){
        game.validate(id,input)
        motion=Array.isArray(input)?{who:id,type:'effect'}:{who:id,type:input.type,...(['build','bonus'].includes(input.type)?{card:input.card,friends:input.friends}:['join','use'].includes(input.type)?{card:input.card,target:input.target}:{})}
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
  return {server,host,path,setInvite(url){invite=url+path;sync()}}
}
export const hash='6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'
export function tunnel(origin,ready,closed){
  const bin=fileURLToPath(new URL('./tools/cloudflared.exe',import.meta.url))
  if(!existsSync(bin)||createHash('sha256').update(readFileSync(bin)).digest('hex')!==hash)
    throw Error('缺少已校验的 cloudflared，请运行联机工具安装脚本')
  const proc=spawn(bin,['tunnel','--no-autoupdate','--protocol','http2','--url',origin],{windowsHide:true})
  const read=data=>{
    const text=String(data)
    const url=text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i)?.[0]
    if(url)ready(url)
    if(/ERR|error|failed|429/i.test(text))console.error(text.trim())
  }
  proc.stdout.on('data',read);proc.stderr.on('data',read)
  proc.on('error',e=>console.error(e.message));proc.on('exit',closed)
  process.on('exit',()=>proc.kill())
  return proc
}
// Each running server can host multiple tables. Room codes are shared only by invitation.
export function createHub(){
 const rooms=new Map(),codes=new Map(),limits=new Map()
 let origin=''
 const server=http.createServer((req,res)=>{
  const path=req.url.split('?')[0]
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
   res.writeHead(200,{'Content-Type':mime[file.split('.').at(-1)]+'; charset=utf-8'})
   return res.end(readFileSync(new URL('./web/'+file,import.meta.url)))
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
 return {server,setInvite(url){origin=url;for(const room of rooms.values())room.setInvite(url)}}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const room=createHub(),online=process.argv.includes('--online')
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
    if(online){
      console.log('正在连接 Cloudflare，请等待临时邀请网址……')
      tunnel(origin,url=>{room.setInvite(url);console.log('好友大厅\n'+url+'/');open()},()=>{
        console.error('公网连接已关闭，若出现 429 请稍后再试，或使用局域网开桌。');process.exit(1)
      })
    }else{room.setInvite(origin);open()}
    console.log('请保持此窗口开启。按 Ctrl+C 关服，所有对局数据随之清空。')
  })
}
