"use strict";
const el=id=>document.getElementById(id);
let url;
function parar(){
 const v=el("ver");v.pause();v.hidden=true;v.removeAttribute("src");v.load();
 if(url)URL.revokeObjectURL(url);url=null;
}
function avisar(){try{localStorage.setItem("pfo.filmes.pasta",Date.now())}catch{}}
function statusPasta(s,erro=false){el("situacao").className="msg "+(erro?"erro":"ok");el("situacao").textContent=s}
async function verificar(){
 parar();el("arquivosPasta").replaceChildren();
 try{
  const dir=await Filmes.memoria();el("soltar").hidden=!dir;
  if(!dir||await dir.queryPermission({mode:"read"})!=="granted")return statusPasta("Selecione a pasta sincronizada TV-PFO para liberar a leitura.",true);
  let n=0;statusPasta("Lendo pasta…");
  for await(const h of dir.values()){
   if(h.kind!=="file"||!Filmes.nomeOk(h.name))continue;
   n++;
   const b=document.createElement("button");
   b.className="btn";b.textContent="Testar "+h.name;
   b.onclick=async()=>{
    parar();const v=el("ver");
    try{
     const f=await h.getFile();
     v.onloadeddata=()=>statusPasta("Vídeo disponível neste PC · "+Filmes.tamanho(f.size)+" · "+v.videoWidth+" × "+v.videoHeight+" · "+Filmes.tempo(v.duration));
     v.onerror=()=>statusPasta("Aguarde a sincronização ou confira o formato no navegador.",true);
     v.src=url=URL.createObjectURL(f);v.hidden=false;await v.play();
    }catch{statusPasta("Aguarde o OneDrive terminar de baixar e tente novamente.",true)}
   };
   el("arquivosPasta").append(b);
  }
  statusPasta("Leitura autorizada neste perfil. "+(n?n+" arquivo(s) encontrado(s).":"Aguardando os vídeos enviados pelo painel."));
 }catch{statusPasta("Não foi possível ler a pasta. Selecione-a novamente.",true)}
}
el("autorizar").onclick=async()=>{
 try{const dir=await Filmes.escolher();await Filmes.memoria("salvar",dir);avisar();await verificar()}
 catch(e){if(e.name!=="AbortError")statusPasta(e.message,true)}
};
el("soltar").onclick=async()=>{
 if(!confirm("Interromper os vídeos deste perfil? Os arquivos serão mantidos."))return;
 await Filmes.memoria("remover");avisar();await verificar();
};
el("atualizar").onclick=verificar;
verificar();
