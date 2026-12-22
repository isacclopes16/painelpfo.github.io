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
/* Correção leve em vez de saltar o vídeo a cada diferença pequena. */
function desvio(alvo,atual,d){return ((alvo-atual+d/2)%d+d)%d-d/2}
function ajuste(delta){
 return Math.abs(delta)<=.025?1:Math.max(.92,Math.min(1.08,1+delta*.45));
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
 let alvoInicio=0,agenda=0,agulha=0,playPendente=false,geometria="",emExibicao=false,ultimoAjuste=0;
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
  clearTimeout(agenda);agenda=0;alvoInicio=agulha=0;emExibicao=false;playPendente=false;ultimoAjuste=0;
  v.pause();v.playbackRate=1;v.oncanplay=v.onerror=null;v.removeAttribute("src");v.load();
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
  v.oncanplay=async()=>{
   v.oncanplay=null;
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
  if(!gravar(chave(sessao,"inicio"),{hash,t:Date.now()+5000}))erro="Não foi possível sincronizar as quatro janelas.";
 };
 // O timer de início é independente dos ciclos de renderização da programação.
 function pronto(){return !!sessao&&!erro&&hash&&prontas(sessao,hash,Date.now()).length===4}
 function play(inicio){
  if(!pronto()||!Number.isFinite(v.duration)||v.duration<=0)return;
  const mudou=agulha!==inicio;
  if(!mudou&&!v.paused)return;
  if(playPendente)return;
  agulha=inicio;const agora=Date.now();
  if(mudou||!emExibicao){
   const t=Math.max(0,agora-inicio)/1000%v.duration;
   if(!v.seeking&&Math.abs(desvio(t,v.currentTime,v.duration))>.06){v.currentTime=t;ultimoSeek=agora}
  }
  emExibicao=true;v.playbackRate=1;
  painel.hidden=true;v.style.visibility="visible";box.style.cursor="none";
  playPendente=true;
  const rev=geracao;
  v.play().catch(()=>{if(rev===geracao){erro="O navegador bloqueou a reprodução. Selecione o vídeo novamente.";retirar(chave(sessao,"tv"+pos))}})
  .finally(()=>{if(rev===geracao)playPendente=false});
 }
 function prepararInicio(inicio,agora){
  if(alvoInicio===inicio)return;
  clearTimeout(agenda);alvoInicio=inicio;
  if(inicio>agora)agenda=setTimeout(()=>{if(alvoInicio===inicio)play(inicio)},Math.max(0,inicio-Date.now()));
  else play(inicio);
 }
 // Ajuste frequente e leve. Um salto só ocorre em atraso significativo e com dados
 // disponíveis. Evita múltiplas buscas seguidas que agravam engasgos do decodificador.
 setInterval(()=>{
  if(!emExibicao||!agulha||!sessao||erro||v.paused||v.seeking||v.readyState<3)return;
  const agora=Date.now(),d=v.duration;if(!Number.isFinite(d)||d<=0)return;
  const alvo=(Math.max(0,agora-agulha)/1000)%d,delta=desvio(alvo,v.currentTime,d);
  if(Math.abs(delta)>.32&&agora-ultimoSeek>2500){
   v.currentTime=alvo;ultimoSeek=agora;v.playbackRate=1;return;
  }
  if(agora-ultimoAjuste>=100){const rate=ajuste(delta);if(Math.abs(v.playbackRate-rate)>.008)v.playbackRate=rate;ultimoAjuste=agora}
 },80);
 function exibir(b,n,agora){
  const item=b?.video_longo;
  if(!item||b.grade!=="2x2"||!posicoes.includes(n)){if(sessao)limpar();return false}
  if(sessao!==item.layout.sessao||pos!==n){limpar();sessao=item.layout.sessao;pos=n}
  inicioRemoto=Number(item.layout.inicio)||0;
  box.hidden=false;
  const dimensoes=[pos,innerWidth,innerHeight].join("/");
  if(geometria!==dimensoes){geometria=dimensoes;Object.assign(v.style,PFO.corte("2x2",pos,innerWidth,innerHeight));}
  sinalizar(agora);
  const pr=prontas(sessao,hash,agora),todos=pr.length===4;
  const local=ler(chave(sessao,"inicio"));
  const inicio=Math.max(inicioRemoto,local?.hash===hash?Number(local.t)||0:0);
  if(todos&&!erro&&inicio>0)prepararInicio(inicio,agora);
  else if(alvoInicio){clearTimeout(agenda);alvoInicio=0}
  if(todos&&!erro&&inicio>0&&agora>=inicio){
   if(v.paused||agulha!==inicio)play(inicio);
   painel.hidden=true;v.style.visibility="visible";box.style.cursor="none";
  }else{
   emExibicao=false;v.pause();v.playbackRate=1;v.style.visibility="hidden";painel.hidden=false;box.style.cursor="auto";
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
root.VideoLongo={TIPO,eh,controle,chave,prontas,situacao,desvio,ajuste,player};
})(globalThis);
