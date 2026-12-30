(()=>{
 const cfg=window.TV_CONFIG
 const old=cfg.url
 cfg.legacy=old;cfg.url="https://br-blue-darkness-bncnhy3u-tvs.compute.c-10.us-east-2.aws.neon.tech"
 const key="pfo-sessao-17"
 const session=()=>JSON.parse(sessionStorage.getItem(key)||'null')
 async function call(path,b={},file=false){
 try{
 const token=session()?.token
 const r=await fetch(cfg.url+path,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',headers:{...(!file?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:file?b:JSON.stringify(b),signal:AbortSignal.timeout(file?120000:30000)})
 if(!r.ok){
 if(r.status===401)sessionStorage.removeItem(key)
 const e=await r.clone().json().catch(()=>({}))
 return {status:r.status,error:{message:e.erro||'Serviço indisponível.',status:r.status,context:r}}
 }
 const data=await r.json()
 if(path==='/login'||path==='/senha')sessionStorage.setItem(key,JSON.stringify(data))
 return {data,count:Array.isArray(data)?data.length:undefined}
 }catch{return {error:{message:'Confira a conexão e tente novamente.',status:503}}}
 }
 function from(table){
 const b={table,filters:[],op:'select'}
 return {select(){return this},order(){return this},eq(k,v){b.filters.push([k,v]);return this},in(k,v){return this.eq(k,v)},is(k,v){return this.eq(k,v)},insert(values){Object.assign(b,{values,op:'insert'});return this},update(values){Object.assign(b,{values,op:'update'});return this},delete(){b.op='delete';return this},single(){b.single=true;return this},then(ok,fail){return call('/table',b).then(r=>{if(!r.error&&b.single)return r.data.length===1?{data:r.data[0]}:{error:{message:'Atualize o painel.'}};return r}).then(ok,fail)}}
 }
 function channel(name){
 if(name==='pfo-tv-v3')throw Error('Atualização por versão')
 const client=supabase.createClient(old,cfg.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
 return client.channel(name,{config:{broadcast:{self:false,ack:true}}})
 }
 window.PFOApi={from,channel,removeChannel:c=>c.unsubscribe(),auth:{
 signInWithPassword:b=>call('/login',b),signOut:async()=>sessionStorage.removeItem(key),
 getSession:async()=>({data:{session:session()}}),getUser:async()=>({data:{user:session()?.user}}),
 updateUser:b=>call('/senha',{senha:b.password,atual:document.getElementById('atualAdm').value})},
 async rpc(name,b){
 if(name==='tv_nova_tela')return call('/nova')
 if(name==='tv_telas_permitidas')return call('/telas')
 if(name==='tv_ativar_parede')return call('/parede',b)
 let r=await call('/perfil');if(name==='tv_is_admin'&&!r.error)r.data=!!r.data.admin;return r
 },
 functions:{invoke:(_,o)=>call(o.body.acao==='trocar'?'/senha':'/portal',o.body)},
 storage:{from:bucket=>({upload:(p,f)=>call('/upload/'+bucket+'/'+p,f,true),uploadToSignedUrl:(p,t,f)=>call('/upload/'+bucket+'/'+p,f,true),remove:async()=>({data:[]})})}}
})()
