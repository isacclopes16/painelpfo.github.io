/* Reprodutor temporário de vídeos locais — somente controle vai ao servidor. */
((root)=>{
"use strict";
const TIPO="video-longo-v1";
const eh=i=>i?.tipo==="montado"&&i.layout?.pfo===TIPO&&!i.parede&&!i.telas?.length;
const controle=(itens,dia)=>itens.filter(i=>eh(i)&&i.ativo!==false&&i.data_inicio<=dia&&i.data_fim>=dia&&typeof i.layout.sessao==="string")
 .sort((a,b)=>Date.parse(b.atualizado_em)-Date.parse(a.atualizado_em)||b.id-a.id)[0]||null;
const chave=(sessao,id)=>"pfo.video-longo."+sessao+"."+id;
function ler(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch{return null}}
function gravar(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
function retirar(k){try{localStorage.removeItem(k)}catch{}}
const posicoes=[1,2,3,4];
function prontas(sessao,hash,agora=Date.now()){
 return hash?posicoes.filter(n=>{const r=ler(chave(sessao,"tv"+n));return r?.hash===hash&&agora-r.ate>=-1000&&agora-r.ate<18000}):[];
}
function situacao(sessao,agora=Date.now()){
 const dados=posicoes.map(n=>ler(chave(sessao,"tv"+n)));
 const ativos=dados.filter(r=>r?.hash&&agora-r.ate>=-1000&&agora-r.ate<18000);
 return {n:ativos.length,iguais:ativos.length===4&&ativos.every(r=>r.hash===ativos[0].hash)};
}
async function assinatura(f,v){
 // Apenas amostras do arquivo para evitar combinar versões diferentes; nada é enviado.
 const n=65536, offsets=[0,Math.max(0,Math.floor((f.size-n)/2)),Math.max(0,f.size-n)];
 const metadados=new TextEncoder().encode([f.size,v.videoWidth,v.videoHeight,v.duration.toFixed(3)].join("|"));
 const data=await new Blob([metadados,...offsets.map(p=>f.slice(p,p+n))]).arrayBuffer();
 const result=await crypto.subtle.digest("SHA-256",data);
 return [...new Uint8Array(result)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function player(){
 const box=document.createElement("section");
 box.id="videoLongoLocal";box.hidden=true;
 box.style.cssText="position:fixed;inset:0;z-index:8;overflow:hidden;background:#000;color:white;cursor:auto";
 box.innerHTML='<video muted playsinline preload="auto" aria-label="Vídeo panorâmico" style="position:absolute;object-fit:contain;max-width:none;max-height:none;visibility:hidden"></video><div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(10px,2vh,25px);padding:5vw;background:#082e46;text-align:center;font:650 clamp(16px,3.2vh,36px) Segoe UI,Arial"><div data-titulo></div><button data-escolher style="background:#14694e;color:#fff;cursor:pointer">Selecionar vídeo</button><input type="file" accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov" hidden><div data-status style="font-size:.75em;white-space:pre-line;line-height:1.45;font-weight:400" role="status"></div><button data-iniciar hidden style="background:#a5edba;color:#092b26;cursor:pointer">▶ Reproduzir nas 4 TVs</button></div>';
 document.body.append(box);
 const v=box.querySelector("video"), painel=box.querySelector("div"), input=box.querySelector("input"), escolher=box.querySelector("[data-escolher]"), iniciar=box.querySelector("[data-iniciar]"), rotulo=box.querySelector("[data-titulo]"), status=box.querySelector("[data-status]");
 let sessao="",pos=0,hash="",src="",f=null,erro="",geracao=0,ultimoSeek=0,ultimoSinal=0,inicioRemoto=0;
 v.muted=true;v.loop=true;v.playsInline=true;
 box.addEventListener("click",e=>e.stopPropagation());
 escolher.onclick=()=>input.click();
 function sinalizar(agora=Date.now()){
  if(!sessao||!pos||!hash||erro||agora-ultimoSinal<1500)return;
  ultimoSinal=agora;
  if(!gravar(chave(sessao,"tv"+pos),{hash,ate:agora}))erro="O navegador bloqueou a coordenação local. Abra as quatro TVs no mesmo perfil.";
 }
 function resetArquivo(){
  geracao++;if(sessao&&pos)retirar(chave(sessao,"tv"+pos));
  hash="";erro="";f=null;ultimoSinal=ultimoSeek=0;
  v.pause();v.onloadeddata=v.onerror=null;v.removeAttribute("src");v.load();
  if(src)URL.revokeObjectURL(src);src="";input.value="";
 }
 function limpar(){
  resetArquivo();sessao="";pos=0;inicioRemoto=0;box.hidden=true;
 }
 input.onchange=()=>{
  const escolhido=input.files[0];if(!escolhido||!sessao)return;
  resetArquivo();f=escolhido;
  try{Filmes.formato(f)}catch(e){erro=e.message;return}
  const atual=geracao;
  v.onloadeddata=async()=>{
   if(atual!==geracao||!v.videoWidth||!Number.isFinite(v.duration)||v.duration<=0)return;
   try{
    const resultado=await assinatura(escolhido,v);
    if(atual!==geracao)return;
    hash=resultado;ultimoSinal=0;sinalizar();
   }catch(e){if(atual===geracao)erro="Não foi possível ler o arquivo local. Verifique a sincronização do OneDrive."}
  };
  v.onerror=()=>{if(atual===geracao){erro="Não foi possível abrir o MP4. Confira se o arquivo está disponível offline e se o navegador aceita o codec.";hash="";retirar(chave(sessao,"tv"+pos))}};
  src=URL.createObjectURL(f);v.src=src;v.load();
 };
 iniciar.onclick=()=>{
  if(!sessao||prontas(sessao,hash).length!==4)return;
  if(!gravar(chave(sessao,"inicio"),{hash,t:Date.now()+3000}))erro="Não foi possível sincronizar as quatro janelas.";
 };
 function exibir(b,n,agora){
  const item=b?.video_longo;
  if(!item||b.grade!=="2x2"||!posicoes.includes(n)){if(sessao)limpar();return false}
  if(sessao!==item.layout.sessao||pos!==n){limpar();sessao=item.layout.sessao;pos=n}
  inicioRemoto=Number(item.layout.inicio)||0;
  box.hidden=false;Object.assign(v.style,PFO.corte("2x2",pos,innerWidth,innerHeight));
  sinalizar(agora);
  const pr=prontas(sessao,hash,agora),todos=pr.length===4;
  const local=ler(chave(sessao,"inicio"));
  const inicio=Math.max(inicioRemoto,local?.hash===hash?Number(local.t)||0:0);
  if(todos&&!erro&&inicio>0&&agora>=inicio){
   painel.hidden=true;v.style.visibility="visible";box.style.cursor="none";
   const d=v.duration,alvo=((agora-inicio)/1000)%d;
   const diferenca=((alvo-v.currentTime+d/2)%d+d)%d-d/2;
   if(!v.seeking&&(v.paused||Math.abs(diferenca)>.45)&&agora-ultimoSeek>800){v.currentTime=alvo;ultimoSeek=agora}
   else if(!v.seeking&&!v.paused)v.playbackRate=Math.abs(diferenca)>.09?Math.max(.97,Math.min(1.03,1+diferenca*.12)):1;
   if(v.paused)v.play().catch(()=>{erro="O navegador bloqueou a reprodução. Selecione o vídeo novamente.";retirar(chave(sessao,"tv"+pos))});
  }else{
   v.pause();v.style.visibility="hidden";painel.hidden=false;box.style.cursor="auto";
   rotulo.textContent="Vídeo longo • TV "+pos;
   escolher.textContent=f?"Trocar vídeo":"Selecionar vídeo";
   status.textContent=erro||(hash?("Pronto · "+v.videoWidth+" × "+v.videoHeight+"\n"+pr.length+"/4 TVs com o mesmo vídeo"+(todos&&inicio>agora?" · iniciando...":pr.length<4?" · aguardando as outras telas":"")):f?"Lendo o vídeo original...":"Escolha o MP4 do OneDrive neste computador.");
   iniciar.hidden=!!erro||!todos||inicio>agora;
   iniciar.textContent=inicio>0?"▶ Reiniciar nas 4 TVs":"▶ Reproduzir nas 4 TVs";
  }
  return true;
 }
 addEventListener("pagehide",()=>{if(sessao&&pos)retirar(chave(sessao,"tv"+pos))});
 return {exibir,limpar,ativo:()=>!!sessao};
}
root.VideoLongo={TIPO,eh,controle,chave,prontas,situacao,player};
})(globalThis);
