// Arquivos privados. Somente as informações necessárias à programação saem do PC.
((root)=>{
"use strict";
const pasta="TV-PFO", limite=8*1024**3, lote=8*1024**2;
const eh=i=>i?.tipo==="montado"&&i.layout?.pfo==="filme-v6";
const nomeOk=n=>/^pfo-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.(mp4|webm|mov)$/.test(n);
const valida=m=>nomeOk(m?.arquivo)&&Number.isSafeInteger(m.bytes)&&m.bytes>0&&m.bytes<=limite&&
 Number.isFinite(m.segundos)&&m.segundos>0&&m.segundos<=86400&&/^[a-f0-9]{64}$/.test(m.selo);
const tempo=s=>[Math.floor(s/3600),Math.floor(s%3600/60),Math.floor(s%60)].map(n=>String(n).padStart(2,"0")).join(":");
const tamanho=b=>(b>=1024**3?(b/1024**3).toFixed(2)+" GB":(b/1024**2).toFixed(1)+" MB").replace(".",",");
function formato(f){
 const ext=f?.name.match(/\.(mp4|webm|mov)$/i)?.[1]?.toLowerCase();
 if(!ext||!(f.size>0&&f.size<=limite))throw Error("Use MP4, WebM ou MOV de até 8 GB, compatível com o navegador.");
 return ext;
}
// O identificador evita abrir outra versão do arquivo com o mesmo nome e tamanho.
async function selo(f){
 const n=65536, partes=[0,Math.max(0,Math.floor((f.size-n)/2)),Math.max(0,f.size-n)];
 const amostra=new Blob(partes.map(p=>f.slice(p,p+n)));
 const hash=await crypto.subtle.digest("SHA-256",await amostra.arrayBuffer());
 return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,"0")).join("");
}
async function validar(f,m){
 if(f.size!==m.bytes||await selo(f)!==m.selo)throw Error("O arquivo ainda não corresponde ao original.");
 return f;
}
async function copiar(dir,f,progresso=()=>{},signal){
 const ext=formato(f),arquivo="pfo-"+crypto.randomUUID()+"."+ext;
 const info={arquivo,bytes:f.size,selo:await selo(f)};
 const destino=await dir.getFileHandle(arquivo,{create:true});
 const out=await destino.createWritable();
 try{
  for(let p=0;p<f.size;p+=lote){
   signal?.throwIfAborted();
   const fim=Math.min(f.size,p+lote);
   await out.write(f.slice(p,fim));
   progresso(fim,f.size);
  }
  signal?.throwIfAborted();
  await out.close();
 }catch(e){
  await out.abort().catch(()=>{});
  throw e;
 }
 await validar(await destino.getFile(),info);
 return info;
}
async function escolher(escrita=false){
 if(!root.showDirectoryPicker)throw Error("Abra no Chrome ou Edge atualizado, em uma janela normal no Windows.");
 const dir=await root.showDirectoryPicker({id:escrita?"pfo-origem":"pfo-tv",mode:escrita?"readwrite":"read"});
 if(dir.name.toUpperCase()!==pasta)throw Error("Por segurança, selecione somente a pasta dedicada TV-PFO dentro do OneDrive da ADM.");
 return dir;
}
function memoria(acao="ler",dir){
 return new Promise((ok,erro)=>{
  const req=indexedDB.open("adm-pfo-videos",1);
  req.onupgradeneeded=()=>req.result.createObjectStore("videos");
  req.onerror=()=>erro(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction("videos",acao==="ler"?"readonly":"readwrite"),s=tx.objectStore("videos");
   const r=acao==="ler"?s.get(pasta):acao==="salvar"?s.put(dir,pasta):s.delete(pasta);
   tx.oncomplete=()=>{db.close();ok(r.result)};
   tx.onabort=()=>{db.close();erro(tx.error)};
  };
 });
}
function posicao(b,n){
 if(b.grade==="2x2")return ["Superior esquerda","Superior direita","Inferior esquerda","Inferior direita"][n-1];
 if(b.grade==="2x1")return n===1?"Esquerda":"Direita";
 if(b.grade==="3x1")return ["Esquerda","Centro","Direita"][n-1];
 return b.grade==="1x1"?"Única":"Posição "+n;
}
function destino(item,n,grade){
 return eh(item)&&valida(item.layout)&&n>0&&(item.parede?grade===item.layout.grade:item.telas?.includes(n));
}
function plano(fila,agora,comBase){
 if(!fila.length)return null;
 const pausa=i=>comBase?(i.layout.intervalo===0?0:60000):0;
 const dur=i=>Math.round(i.layout.segundos*1000);
 const total=fila.reduce((t,i)=>t+dur(i)+pausa(i),0);
 let ms=(agora-fila[0].inicioLocal)%total;
 if(ms<0)return null;
 for(const i of fila){
  if(ms<dur(i))return {i,ms};
  if(ms<dur(i)+pausa(i))return null;
  ms-=dur(i)+pausa(i);
 }
 return null;
}
function iniciarPlayer(){
 const prontos=new Map(),tentando=new Set();
 let fila=[],chave="",proxima=0,visivel=null,rev=0;
 const camada=document.createElement("div");
 camada.id="filmeLocal";camada.hidden=true;document.body.append(camada);
 function ocultar(){
  if(visivel)visivel.pause();
  visivel=null;camada.hidden=true;camada.replaceChildren();
 }
 function liberar(id){
  const v=prontos.get(id);
  if(!v)return;
  if(v===visivel)ocultar();
  prontos.delete(id);v.onerror=v.onloadeddata=null;v.pause();URL.revokeObjectURL(v.src);v.removeAttribute("src");v.load();
 }
 function limpar(){
  rev++;fila=[];chave="";proxima=0;ocultar();
  for(const id of prontos.keys())liberar(id);
 }
 addEventListener("storage",e=>{if(e.key==="pfo.filmes.pasta")limpar()});
 async function preparar(item,versao){
  const m=item.layout,id=m.arquivo;
  if(prontos.has(id)||tentando.has(id))return;
  tentando.add(id);
  let v;
  try{
   const dir=await memoria();
   if(!dir||await dir.queryPermission({mode:"read"})!=="granted")return;
   const f=await validar(await (await dir.getFileHandle(id)).getFile(),m);
   if(versao!==rev)return;
   v=document.createElement("video");v.muted=true;v.playsInline=true;v.preload="auto";v.loop=true;
   await new Promise((resolve,reject)=>{
    const t=setTimeout(()=>reject(Error("Aguardando OneDrive")),45000);
    v.onloadeddata=()=>{clearTimeout(t);resolve()};
    v.onerror=()=>{clearTimeout(t);reject(Error("Vídeo indisponível"))};
    v.src=URL.createObjectURL(f);
   });
   if(versao!==rev||!v.videoWidth||!Number.isFinite(v.duration))return;
   v.onerror=()=>{if(prontos.get(id)===v)liberar(id)};
   prontos.set(id,v);
  }catch{}finally{
   tentando.delete(id);
   if(v&&prontos.get(id)!==v)URL.revokeObjectURL(v.src);
  }
 }
 // O mesmo perfil do PC compartilha a referência de tempo entre as janelas da parede.
 function inicio(i){
  const nome="pfo.filme."+i.id,agora=Date.now();
  try{
   const salvo=JSON.parse(localStorage.getItem(nome)||"null");
   if(salvo&&salvo.rev===i.atualizado_em&&Number.isFinite(salvo.t))return salvo.t;
   const t=Math.ceil(agora/1000)*1000+1500;
   localStorage.setItem(nome,JSON.stringify({rev:i.atualizado_em,t}));return t;
  }catch{return agora}
 }
 function exibir(b,n,itens,agora,base,baseParede){
  const alvo=itens.filter(i=>destino(i,n,b.grade)).sort((a,b)=>Date.parse(b.atualizado_em)-Date.parse(a.atualizado_em)||a.id-b.id);
  const assinatura=alvo.map(i=>i.id+"/"+i.atualizado_em).join(",");
  if(assinatura!==chave){
   limpar();chave=assinatura;
  }
  if(!alvo.length)return;
  if(agora>=proxima){
   proxima=agora+15000;
   for(const i of alvo)preparar(i,rev);
  }
  const disponiveis=alvo.filter(i=>prontos.has(i.layout.arquivo));
  if(disponiveis.length!==fila.length||disponiveis.some((i,k)=>i.id!==fila[k]?.id)){
   fila=disponiveis.map(i=>({...i,inicioLocal:inicio(i)}));
  }
  // A parede compartilha um relógio, mesmo com grades individuais diferentes.
  const atual=plano(fila.filter(i=>i.parede),agora,baseParede)
   ||plano(fila.filter(i=>!i.parede),agora,base);
  if(!atual){if(visivel)ocultar();return}
  const {i,ms}=atual,v=prontos.get(i.layout.arquivo);
  if(v!==visivel){
   ocultar();visivel=v;camada.replaceChildren(v);camada.hidden=false;
  }
  Object.assign(v.style,PFO.corte(b.grade,i.parede?n:0,innerWidth,innerHeight));
  if(!v.seeking&&Math.abs(v.currentTime-ms/1000)>.4)v.currentTime=ms/1000;
  if(v.paused)v.play().catch(()=>liberar(i.layout.arquivo));
 }
 return {limpar,exibir};
}
root.Filmes={eh,nomeOk,valida,validar,formato,tempo,tamanho,copiar,escolher,memoria,posicao,destino,plano,iniciarPlayer};
})(globalThis);
