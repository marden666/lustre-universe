const $=s=>document.querySelector(s)
let pending=false
$('form').onsubmit=async e=>{
 e.preventDefault()
 if(pending)return
 const join=e.submitter?.id==='join'||document.activeElement.id==='code'
 const code=$('#code').value.replace(/[\s-]/g,'').toUpperCase()
 if(join&&!/^[0-9A-F]{8}$/.test(code)){$('#notice').textContent='请填写八位房间码';return}
 pending=true
 try{
  const r=await fetch(join?'/find/'+code:'/new',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
  if(!r.ok)throw Error(await r.text())
  const {path,host}=await r.json()
  if(host)localStorage.setItem(path+'host',host)
  const name=$('#nickname').value.trim()||['橘子','星云','栗子','月牙','松果','海盐'][Math.floor(Math.random()*6)]+Math.floor(Math.random()*100)
  sessionStorage.setItem(path+'name',name)
  location.assign(path)
 }catch(err){$('#notice').textContent=err.message;pending=false}
}
