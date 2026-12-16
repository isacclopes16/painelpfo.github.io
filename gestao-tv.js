// Extensão do painel administrativo. Usa a sessão existente e o mapa atual.
(()=>{
"use strict";
const el=(tag,valor="",classe="")=>{const n=document.createElement(tag);n.textContent=valor;n.className=classe;return n};
const resposta=async p=>{const {data,error}=await p;if(error)throw error;return data};
const tratar=e=>e?.name==="AbortError"?"Operação cancelada.":e?.name==="NotAllowedError"?"Acesso à pasta negado. Confira a permissão do navegador.":e.message||"Não foi possível completar a operação.";
for(const b of document.querySelectorAll("[data-fechar]"))b.onclick=()=>b.closest("dialog").close();
const conta=$("minhaConta");
$("senhaPessoal").onclick=()=>{
 $("loginAtual").textContent=$("usuario").textContent;
 $("confirmarAdm").hidden=true;msg($("msgSenha"),"");conta.showModal();
};
conta.onclose=()=>$("senhaAdmin").reset();
$("senhaAdmin").onsubmit=async e=>{
 e.preventDefault();
 const senha=$("novaAdm").value,codigo=$("codigoAdm").value.trim(),feedback=$("msgSenha");
 if(senha!==$("repitaAdm").value)return msg(feedback,"As senhas não coincidem.","erro");
 if(senha.trim().length<12||new TextEncoder().encode(senha).length>72)return msg(feedback,"Use pelo menos 12 caracteres e até 72 bytes.","erro");
 $("trocarAdm").disabled=true;
 try{
  const {data:{user}}=await sb.auth.getUser();
  if(!user||user.email!==$("loginAtual").textContent||!await resposta(sb.rpc("tv_is_admin")))throw Error("A sessão mudou. Entre de novo.");
  const {error}=await sb.auth.updateUser({password:senha,...(codigo?{nonce:codigo}:{})});
  if(error?.code==="reauthentication_needed"){
   await resposta(sb.auth.reauthenticate());$("confirmarAdm").hidden=false;
   return msg(feedback,"Informe o código enviado para sua conta e salve novamente.");
  }
  if(error)throw Error(error.code==="same_password"?"Escolha uma senha diferente da anterior.":"A senha não foi alterada. Confira a sessão, a senha e o código de confirmação, se solicitado.");
  $("senhaAdmin").reset();$("confirmarAdm").hidden=true;msg(feedback,"Senha alterada. Use a nova senha no próximo acesso.","ok");
 }catch(err){msg(feedback,tratar(err),"erro")}
 finally{$("trocarAdm").disabled=false}
};

const avisoMapa=(s,erro=false)=>msg($("msgLinks"),s,erro?"erro":"ok");
let ocupada=false;
async function montarLinks(){
 const [grupos,dispositivos]=await Promise.all([resposta(sb.from("tv_blocos").select("id,codigo,nome,grade").order("id")),resposta(sb.from("tv_telas").select("id,bloco_id,posicao,codigo,visto_em"))]);
 const box=$("listaLinks");box.replaceChildren();
 for(const b of grupos){
  const g=gradeDe(b),sec=el("section"),cab=el("div","","linha-inline");
  cab.append(el("h3",b.nome),el("span",b.grade==="2x2"?"Parede 2 × 2":b.codigo==="cipa"?"3 telas em pé":g.n+(g.n===1?" posição":" posições"),"estado"));
  sec.append(cab);
  for(let n=1;n<=g.n;n++){
   const t=dispositivos.find(x=>x.bloco_id===b.id&&x.posicao===n),linha=el("div","","linhaLink");
   linha.append(el("b","TV "+n+" · "+Filmes.posicao(b,n)));
   if(t){
    const url=raiz()+"?t="+encodeURIComponent(t.codigo);
    const copiarLink=botao("Copiar link","",()=>copiar(url,copiarLink));
    copiarLink.setAttribute("aria-label","Copiar link "+b.nome+" TV "+n);
    linha.append(el("span",(ligada(t)?"Online":"Sem sinal")+" · "+t.codigo,"estado "+(ligada(t)?"ok":"off")),el("code",url),copiarLink);
   }else{
    const novo=botao("Criar link","primario",()=>operacao(async()=>{
     if(!confirm("Vincular uma nova TV em "+b.nome+" · TV "+n+"? Esta posição passará a aparecer nos destinos do RH."))return;
     const atual=await resposta(sb.from("tv_blocos").select("grade").eq("id",b.id).single());
     if(atual.grade!==b.grade)throw Error("A disposição mudou. Reabra o mapa.");
     const cod=await resposta(sb.rpc("tv_nova_tela"));
     if(!/^[A-Z0-9]{4}$/.test(cod))throw Error("Falha ao gerar o código da TV.");
     const r=await sb.from("tv_telas").update({bloco_id:b.id,posicao:n}).eq("codigo",cod).is("bloco_id",null).select("id").single();
     if(r.error)throw Error("A posição mudou. Confira os códigos em Configurar TVs antes de continuar.");
     avisoMapa(b.nome+" · TV "+n+" vinculada. Copie o link e abra na nova janela.");
    }));
    novo.setAttribute("aria-label","Criar link "+b.nome+" TV "+n);
    linha.append(el("span","Livre","estado"),el("span","Aguardando instalação","ajuda"),novo);
   }
   sec.append(linha);
  }
  if(b.codigo==="1"&&b.grade==="2x1"){
   sec.append(el("p","Instale as duas TVs superiores antes de ampliar. Na parede de quatro, as atuais ficam nas posições 3 e 4, embaixo, com os mesmos links. Os panoramas passarão a ocupar as quatro telas. Para vídeos panorâmicos do OneDrive, edite e salve novamente após vincular as quatro TVs.","ajuda"));
   sec.append(botao("Ativar parede de 4 TVs","",()=>operacao(async()=>{
    if(!confirm("Ativar a parede industrial 2 × 2 agora? As duas TVs atuais vão para a fileira de baixo e os panoramas serão redistribuídos."))return;
    await resposta(sb.rpc("tv_ativar_parede",{p_bloco:b.id}));
    avisoMapa("Parede ativada. Crie os links das posições superiores 1 e 2.");
   })));
  }
  box.append(sec);
 }
}
async function operacao(fn){
 if(ocupada)return;ocupada=true;$("listaLinks").inert=true;avisoMapa("");
 try{await fn();sinalizar();await selecionarBloco(tvCfg.id);await montarLinks()}
 catch(e){avisoMapa(tratar(e),true)}
 finally{ocupada=false;$("listaLinks").inert=false}
}
$("btnMapa").onclick=async()=>{
 $("linksTV").showModal();$("listaLinks").replaceChildren();avisoMapa("Consultando TVs…");
 try{await montarLinks();avisoMapa("")}catch(e){avisoMapa(tratar(e),true)}
};

const dialog=$("janelaFilme"),v=$("amostraFilme"),retorno=$("msgFilme");
let arquivo,info,original,origem,url,cancelar,pronto;
function encerrar(){
 v.onloadeddata=v.onerror=null;v.pause();v.removeAttribute("src");v.load();v.hidden=true;
 if(url)URL.revokeObjectURL(url);url=null;
}
dialog.onclose=()=>{encerrar();arquivo=null;info=null;original=null;pronto=null;$("filmeForm").reset()};
function abrirFilme(i=null){
 if(!donoVideo||!tvCfg.id)return;
 const g=grade();
 origem={id:tvCfg.id,grade:tvCfg.grade,nome:tvCfg.nome};
 original=i;info=i?.layout||null;arquivo=null;pronto=null;
 $("filmeForm").reset();$("setorFilme").textContent=origem.nome;
 $("tituloFilme").value=i?.titulo||"Vídeo institucional";
 $("deFilme").value=i?.data_inicio||hoje();$("ateFilme").value=i?.data_fim||somaDias(hoje(),6);
 $("vezesFilme").value=String(info?.intervalo??60);
 $("detalheFilme").textContent=info?"Arquivo atual · "+info.arquivo+" · "+Filmes.tempo(info.segundos)+". Sem escolher outro vídeo, a cópia será mantida.":"";
 $("enviarFilme").textContent=i?"Salvar programação":"Copiar para TV-PFO e programar";
 $("progressoFilme").hidden=true;
 const box=$("alvosFilme");box.replaceChildren();
 const alvos=telas.filter(t=>t.bloco_id===origem.id&&t.posicao>=1&&t.posicao<=g.n).sort((a,b)=>a.posicao-b.posicao);
 function opcao(texto,n,checked){
  const l=el("label"),c=el("input");c.type="checkbox";c.value=n;c.checked=checked;c.dataset.tv=String(alvos.find(t=>t.posicao===n)?.id||0);
  c.onchange=()=>{if(c.checked)for(const x of box.querySelectorAll("input"))if((x.value==="0")!==(n===0))x.checked=false};
  l.append(c,document.createTextNode(" "+texto));box.append(l);
 }
 for(const t of alvos)opcao("TV "+t.posicao+" · "+Filmes.posicao(origem,t.posicao),t.posicao,!!i?.telas?.includes(t.posicao));
 if(g.n>1&&alvos.length===g.n)opcao("Panorama · imagem dividida",0,!!i?.parede);
 msg(retorno,alvos.length?"":"Este setor ainda não tem TV vinculada. Abra Mapa e links.","erro");
 dialog.showModal();
}
$("btnFilme").onclick=()=>abrirFilme();
$("filmeGrande").onclick=()=>{$("edicao").close();abrirFilme()};
$("videoLocal").onchange=()=>{
 encerrar();arquivo=$("videoLocal").files[0];pronto=null;info=original?.layout||null;
 msg(retorno,"");$("detalheFilme").textContent="";
 if(!arquivo)return;
 try{Filmes.formato(arquivo)}catch(e){return msg(retorno,tratar(e),"erro")}
 v.onloadeddata=()=>{
  if(!v.videoWidth||!isFinite(v.duration)||v.duration<=0||v.duration>86400)return msg(retorno,"Não foi possível determinar a duração do vídeo.","erro");
  pronto={segundos:v.duration,largura:v.videoWidth,altura:v.videoHeight};
  $("detalheFilme").textContent=Filmes.tamanho(arquivo.size)+" · "+v.videoWidth+" × "+v.videoHeight+" · "+Filmes.tempo(v.duration)+" · cópia sem conversão";
 };
 v.onerror=()=>{pronto=null;msg(retorno,"O navegador não decodificou este arquivo. Confira o codec do drone.","erro")};
 v.hidden=false;v.src=url=URL.createObjectURL(arquivo);v.preload="auto";
};
$("cancelarFilme").onclick=()=>cancelar?.abort();
$("filmeForm").onsubmit=async e=>{
 e.preventDefault();
 if(cancelar||!donoVideo)return;
 const checks=Array.from($("alvosFilme").querySelectorAll("input:checked"));
 const parede=checks.some(c=>c.value==="0"),nums=parede?[]:checks.map(c=>+c.value);
 const titulo=$("tituloFilme").value.trim(),inicio=$("deFilme").value,fim=$("ateFilme").value;
 if(!checks.length||!titulo||fim<inicio||fim<hoje())return msg(retorno,"Confira o título, os destinos e o período.","erro");
 if(!info&&(!arquivo||!pronto))return msg(retorno,"Aguarde a prévia de um vídeo compatível.","erro");
 if(arquivo&&!pronto)return msg(retorno,"Aguarde a prévia do arquivo.","erro");
 const pendente=arquivo&&(!info||info===original?.layout);
 const intervalo=+$("vezesFilme").value;
 const trava=new AbortController();cancelar=trava;
 const progresso=$("progressoFilme");progresso.hidden=true;
 const controles=[...dialog.querySelectorAll("input,select,button:not(#cancelarFilme)")];
 controles.forEach(c=>c.disabled=true);dialog.oncancel=ev=>ev.preventDefault();v.pause();
 try{
  if(pendente){
   const dir=await Filmes.escolher(true);
   $("cancelarFilme").hidden=false;progresso.hidden=false;progresso.max=arquivo.size;progresso.value=0;
   msg(retorno,"Copiando o original…");
   const copia=await Filmes.copiar(dir,arquivo,(n,total)=>{
    progresso.value=n;msg(retorno,"Cópia local · "+Math.floor(n/total*100)+"% · "+Filmes.tamanho(n)+" de "+Filmes.tamanho(total));
   },trava.signal);
   info={...pronto,...copia};
  }
  $("cancelarFilme").hidden=true;trava.signal.throwIfAborted();
  if(!Filmes.valida(info))throw Error("Dados de vídeo inválidos.");
  const [b,atuais]=await Promise.all([resposta(sb.from("tv_blocos").select("grade").eq("id",origem.id).single()),resposta(sb.from("tv_telas").select("id,posicao").eq("bloco_id",origem.id))]);
  const escolher=parede?Array.from($("alvosFilme").querySelectorAll("input:not([value='0'])")):checks;
  if(b.grade!==origem.grade||escolher.some(c=>!atuais.some(t=>t.id===+c.dataset.tv&&t.posicao===+c.value)))throw Error("O mapa mudou. Confira as posições antes de enviar novamente.");
  const layout={...info,pfo:"filme-v6",elementos:[],intervalo,grade:origem.grade};
  const dados={titulo,bloco_id:origem.id,tipo:"montado",layout,telas:nums,parede,data_inicio:inicio,data_fim:fim,
   ativo:original?.ativo??true,ordem:original?.ordem??10,duracao_seg:Math.max(3,Math.min(300,Math.ceil(info.segundos)))};
  await resposta((original?sb.from("tv_informativos").update(dados).eq("id",original.id):sb.from("tv_informativos").insert(dados)).select("id").single());
  sinalizar();dialog.close();notificar("Programação salva. A reprodução depende da sincronização do OneDrive e da autorização no PC das TVs. Arquivo · "+info.arquivo);
  await carregar();
 }catch(err){msg(retorno,tratar(err)+(info&&info!==original?.layout?" A cópia já está na pasta. Tente salvar novamente.":""),"erro")}
 finally{cancelar=null;dialog.oncancel=null;$("cancelarFilme").hidden=true;controles.forEach(c=>c.disabled=false)}
};
window.abrirFilme=abrirFilme;
})();
