"use strict";
const cfg=TV_CONFIG, sb=supabase.createClient(cfg.url,cfg.key,{auth:{detectSessionInUrl:false}});
const $=id=>document.getElementById(id);
const criar=(tag,classe="",txt="")=>{const e=document.createElement(tag);e.className=classe;e.textContent=txt;return e};
const botao=(txt,acao)=>{const b=criar("button","btn peq",txt);b.type="button";b.onclick=()=>executar(b,acao);return b};
const login="admin.html?v=10&gestor=1";
const dataHoje=()=>new Intl.DateTimeFormat("en-CA",{timeZone:cfg.fuso}).format(new Date());
const br=dia=>dia.split("-").reverse().join("/");
let perfil,tvs=[],pessoas=[],edicao=null,reset=false,sinal=()=>{};
const painel=()=>perfil?.admin&&location.hash==="#gestores";
const selecionadas=id=>Array.from($(id).querySelectorAll("input:checked"),el=>({id:+el.value,bloco:+el.dataset.bloco}));
const contem=(ds,t)=>ds.some(x=>x.id===t.id&&x.bloco===t.bloco);
const rotulo=t=>"TV "+String(t.posicao).padStart(2,"0")+(t.nome?" · "+t.nome:"");
function informar(s,erro=false){
  $("retorno").textContent=s;$("retorno").classList.toggle("erro",erro);
  if(s) $("retorno").scrollIntoView({block:"nearest"});
}
async function executar(btn,fn){
  btn.disabled=true;informar("");
  try{await fn()}catch(e){informar(e.message||"Falha de conexão. Tente novamente.",true)}
  finally{btn.disabled=false}
}
async function consulta(p){
  const {data,error}=await p;
  if(error)throw Error("Confira a conexão, as permissões e as TVs selecionadas. Atualize e tente novamente.");
  return data;
}
async function chamar(body){
  const {data,error}=await sb.functions.invoke("tv-painel",{body});
  if(error){
    const detalhe=await error.context?.json?.().catch(()=>null);
    throw Error(detalhe?.erro||"Não foi possível acessar o serviço de cadastro. Entre novamente.");
  }
  return data;
}
function opcoes(id,ds=[],fixo=false){
  const alvo=$(id);alvo.replaceChildren();alvo.className="alvos";
  if(!tvs.length){alvo.append(criar("p","ajuda","Nenhuma TV configurada disponível para este perfil."));return}
  const resumo=criar("div","tvResumo"),numero=criar("span","qtd");
  const todas=botao("Selecionar todas",()=>{const marcar=selecionadas(id).length!==tvs.length;alvo.querySelectorAll("input").forEach(i=>i.checked=marcar);atualizar()});
  function atualizar(){
    const n=selecionadas(id).length;
    numero.textContent=n+" de "+tvs.length+" TVs";
    todas.textContent=n===tvs.length?"Limpar seleção":"Selecionar todas";
    if(id==="destinos")$("publicar").textContent=n?"Publicar em "+n+(n===1?" TV":" TVs"):"Publicar nas TVs";
  }
  resumo.append(numero,fixo?criar("span","ajuda","RH · todos os setores"):todas);alvo.append(resumo);
  let blocoAnterior;
  for(const t of tvs){
    if(blocoAnterior!==t.bloco){alvo.append(criar("h4","",t.setor));blocoAnterior=t.bloco}
    const l=criar("label"),i=criar("input");
    i.type="checkbox";i.value=t.id;i.dataset.bloco=t.bloco;i.checked=fixo||contem(ds,t);i.disabled=fixo;i.onchange=atualizar;
    l.append(i,criar("span","",rotulo(t)),criar("span",t.online?"selo ok":"selo",t.online?"Online":"Offline"));alvo.append(l);
  }
  atualizar();
}
function preencher(p=null,redefinir=false){
  edicao=p;reset=redefinir;$("cad").reset();
  $("tituloCad").textContent=reset?"Redefinir senha":p?"Editar acesso":"Novo gestor";
  $("nomePessoa").value=p?.nome||"";$("mail").value=p?.email||"";$("mail").readOnly=!!p;
  $("papel").value=p?.todas?"rh":"gestor";$("area").value=p?.area||"";
  $("inicial").type="password";$("mostrar").textContent="Mostrar";
  $("senhaBox").hidden=$("inicial").disabled=!!p&&!reset;
  $("acessoTvs").hidden=reset;
  for(const id of ["nomePessoa","area","papel"])$(id).disabled=reset;
  $("cancelar").hidden=!p;$("salvar").textContent=reset?"Salvar senha inicial":p?"Salvar alterações":"Cadastrar gestor";
  opcoes("permissoes",p?.destinos.tvs,!!p?.todas);
  if(p)$("cad").scrollIntoView({block:"start"});
}
$("papel").onchange=()=>{
  const rh=$("papel").value==="rh";
  if(rh&&!$("area").value)$("area").value="Recursos Humanos";
  if(!rh&&$("area").value==="Recursos Humanos")$("area").value="";
  opcoes("permissoes",edicao?.destinos.tvs,rh);
};
$("cancelar").onclick=()=>preencher();
$("mostrar").onclick=()=>{let ver=$("inicial").type==="password";$("inicial").type=ver?"text":"password";$("mostrar").textContent=ver?"Ocultar":"Mostrar"};
$("gerar").onclick=()=>{
  const letras="ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@$%";
  $("inicial").value="P!8m"+Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>letras[n%letras.length]).join("");
  if($("inicial").type==="password")$("mostrar").click();
};
$("copiar").onclick=()=>executar($("copiar"),async()=>{
  const url=new URL(login,location.href).href;
  try{await navigator.clipboard.writeText(url);informar("Link de acesso copiado.")}catch{informar(url)}
});
$("cad").onsubmit=e=>{
  e.preventDefault();
  executar($("salvar"),async()=>{
    const acao=reset?"redefinir":edicao?"editar":"criar";
    const body={acao,conta:edicao?.conta,email:$("mail").value.trim(),nome:$("nomePessoa").value.trim(),area:$("area").value.trim(),perfil:$("papel").value,tvs:selecionadas("permissoes")};
    if(!reset&&body.perfil!=="rh"&&!body.tvs.length)throw Error("Marque ao menos uma TV.");
    if(acao!=="editar")body.senha=$("inicial").value;
    await chamar(body);preencher();sinal();
    informar(acao==="editar"?"Acesso atualizado.":"Acesso salvo. Compartilhe o link e o e-mail com a pessoa. Envie a senha inicial separadamente.");
    await listarPessoas();
  });
};
async function listarPessoas(){
  pessoas=await consulta(sb.from("tv_portal_perfis").select("conta,nome,email,area,todas,destinos,ativo").order("nome"));
  $("pessoas").replaceChildren();$("nPessoas").textContent=pessoas.length;
  if(!pessoas.length)$("pessoas").append(criar("p","ajuda","Nenhum gestor cadastrado. Os administradores mantêm o acesso atual."));
  for(const p of pessoas){
    const linha=criar("div","linhaPessoa"),info=criar("div"),acoes=criar("div","botoes");
    const lista=p.todas?"Todas as TVs configuradas":tvs.filter(t=>contem(p.destinos.tvs,t)).map(t=>t.setor+" · "+rotulo(t)).join(", ");
    info.append(criar("b","",p.nome),criar("span",p.ativo?"selo ok":"selo",p.ativo?(p.todas?"RH":"Gestor"):"Bloqueado"),criar("p","ajuda",p.area+" · "+p.email),criar("p","ajuda",lista||"Sem TVs disponíveis"));
    acoes.append(botao("Editar",()=>preencher(p)),botao("Redefinir senha",()=>preencher(p,true)),botao(p.ativo?"Bloquear":"Liberar",async()=>{
      if(!confirm((p.ativo?"Bloquear":"Liberar")+" acesso e comunicados de "+p.nome+"?"))return;
      await chamar({acao:p.ativo?"bloquear":"liberar",email:p.email,conta:p.conta});sinal();await listarPessoas();
    }));linha.append(info,acoes);$("pessoas").append(linha);
  }
}
async function atualizar(){
  tvs=await consulta(sb.rpc("tv_telas_permitidas"));
  opcoes("destinos",selecionadas("destinos"));
  if(perfil.admin){opcoes("permissoes",selecionadas("permissoes"),$("papel").value==="rh");await listarPessoas()}
  await historico();
}
function navegar(){
  if(!perfil||perfil.trocar)return;
  const g=painel();$("gestores").hidden=!g;$("avisos").hidden=g;
  $("tituloPortal").textContent=g?"Gestores e acessos":"Comunicados";
  $("sub").textContent=perfil.admin?"Administração da unidade":(perfil.todas?"RH":"Gestor")+" · "+perfil.area;
  $(g?"navGestores":"navAvisos").setAttribute("aria-current","page");
  $(g?"navAvisos":"navGestores").removeAttribute("aria-current");informar("");window.scrollTo(0,0);
}
onhashchange=navegar;
$("atualizar").onclick=()=>executar($("atualizar"),atualizar);
$("sair").onclick=async()=>{await sb.auth.signOut({scope:"local"});location.replace(perfil?.admin?"admin.html?v=10":login)};
$("troca").onsubmit=e=>{
  e.preventDefault();executar($("troca").querySelector("button"),async()=>{
    if($("nova").value!==$("confirmar").value)throw Error("As senhas estão diferentes.");
    await chamar({acao:"trocar",senha:$("nova").value});$("troca").reset();location.reload();
  });
};
async function entrar(){
  const {data:{session}}=await sb.auth.getSession();
  if(!session)return location.replace(location.hash==="#gestores"?"admin.html?v=10&gestao=1":login);
  perfil=await consulta(sb.rpc("tv_perfil_portal"));
  if(!perfil){informar("Acesso indisponível. Clique em Sair e fale com o administrador.",true);return}
  informar("");
  if(perfil.trocar){$("troca").hidden=false;return}
  $("identidade").textContent=perfil.nome||session.user.email;
  $("nav").hidden=!perfil.admin;$("corpo").hidden=false;
  if(perfil.admin)$("rotuloHistorico").textContent="Comunicados da unidade";
  sinal=PFO.conectar(sb);navegar();await atualizar();
}

let paginas=[],index=0,geracao=0,modoTexto=false,timerTexto,urlAtual,preparando=false;
function exibir(){
  if(urlAtual)URL.revokeObjectURL(urlAtual);
  const n=paginas.length;
  $("preview").hidden=!n;$("aguarde").hidden=!!n;$("nSlide").hidden=n<2;
  if(n){
    urlAtual=URL.createObjectURL(paginas[index]);$("preview").src=urlAtual;
    $("contagem").textContent=(index+1)+" de "+n;
  }
  $("duracao").textContent=n?n+" página(s) · "+n*Number($("segundos").value)+" segundos por apresentação.":"";
}
function limpar(){
  geracao++;clearTimeout(timerTexto);preparando=false;paginas=[];index=0;
  $("aguarde").textContent="A prévia aparecerá aqui";exibir();
}
async function converter(){
  limpar();
  const arquivos=Array.from($("arquivo").files),g=geracao;
  if(!modoTexto&&!arquivos.length)return;
  if(modoTexto&&!$("mensagem").value.trim())return;
  preparando=true;$("aguarde").textContent="Preparando prévia…";
  try{
    const mod=await import("./slides.mjs?v=9");
    const lista=modoTexto?await mod.cartaz($("assunto").value.trim(),$("mensagem").value.trim(),perfil.area||"Comunicação interna"):
      await mod.converter(arquivos,(i,n)=>{if(g===geracao)$("aguarde").textContent="Preparando página "+i+" de "+n+"…"});
    if(g!==geracao)return;
    paginas=lista;exibir();
    if(!modoTexto&&!$("assunto").value)$("assunto").value=arquivos[0].name.replace(/\.\w+$/,"").slice(0,100);
  }catch(e){if(g===geracao)$("aguarde").textContent=e.message?.match(/^(O limite|Divida|Reduza|Selecione|Escolha|Use )/)?e.message:"Falha ao abrir. Use um PDF sem senha ou imagens."}
  finally{if(g===geracao)preparando=false}
}
function formato(txt){
  modoTexto=txt;$("arquivos").hidden=txt;$("caixaTexto").hidden=!txt;$("mensagem").required=txt;
  $("txt").classList.toggle("sel",txt);$("arq").classList.toggle("sel",!txt);
  converter();
}
$("arq").onclick=()=>formato(false);$("txt").onclick=()=>formato(true);
$("mensagem").oninput=$("assunto").oninput=()=>{if(modoTexto){limpar();timerTexto=setTimeout(converter,200)}};
$("arquivo").onchange=converter;
$("antes").onclick=()=>{index=(index+paginas.length-1)%paginas.length;exibir()};
$("depois").onclick=()=>{index=(index+1)%paginas.length;exibir()};
$("segundos").oninput=exibir;
function datas(){
  const hoje=dataHoje();$("inicio").value=hoje;$("fim").min=hoje;
  $("fim").value=new Date(Date.parse(hoje+"T12:00:00Z")+6*86400000).toISOString().slice(0,10);
}
$("inicio").onchange=()=>{$("fim").min=$("inicio").value;if($("fim").value<$("inicio").value)$("fim").value=$("inicio").value};
$("envio").onsubmit=async e=>{
  e.preventDefault();
  const destino=selecionadas("destinos"),titulo=$("assunto").value.trim();
  const p=$("progresso");p.className="";
  let limparFalha=[];
  try{
    if(!destino.length||!titulo)throw Error("Informe um título e marque as TVs.");
    if(preparando||!paginas.length)throw Error("Confira a prévia antes de publicar.");
    if($("fim").value<dataHoje())throw Error("Escolha um período que ainda não terminou.");
    const lista=paginas.slice();
    const corpo={titulo,destinos:destino,segundos:+$("segundos").value,inicio:$("inicio").value,fim:$("fim").value};
    const setores=tvs.filter(t=>contem(destino,t)).map(t=>t.setor+" · "+rotulo(t));
    if(!confirm("Publicar “"+titulo+"” em "+setores.length+" TV(s)?\n\n"+setores.join("\n")+"\n\n"+lista.length+" página(s) · "+corpo.segundos+" s por página"))return;
    $("envio").inert=true;p.textContent="Preparando envio…";
    const lote=await chamar({acao:"preparar",quantidade:lista.length});
    for(let i=0;i<lista.length;i++){
      p.textContent="Enviando página "+(i+1)+" de "+lista.length+"…";
      const {path,token}=lote.paginas[i];
      await consulta(sb.storage.from("tv-slides").uploadToSignedUrl(path,token,lista[i],{contentType:"image/webp",upsert:false}));
      limparFalha.push(path);
    }
    await consulta(sb.from("tv_comunicados").insert({...corpo,paginas:limparFalha}));
    limparFalha=[];sinal();$("envio").reset();limpar();datas();formato(false);opcoes("destinos");
    p.textContent="Publicado em "+destino.length+" TV(s). Acompanhe a programação abaixo.";
    historico().catch(()=>informar("Comunicado salvo. Atualize a lista.",true));
  }catch(e){
    p.className="erro";p.textContent=e.message;
    if(limparFalha.length)await chamar({acao:"limpar",paginas:limparFalha}).catch(()=>{});
  }finally{$("envio").inert=false}
};
async function historico(){
  const lista=await consulta(sb.from("tv_comunicados").select("*").order("atualizado_em",{ascending:false}));
  $("lista").replaceChildren();
  if(!lista.length)$("lista").append(criar("p","ajuda","Ainda não há comunicados."));
  for(const item of lista){
    const pessoa=pessoas.find(p=>p.conta===item.autor);
    const destinos=tvs.filter(t=>contem(item.destinos,t)&&(!pessoa||pessoa.todas||contem(pessoa.destinos.tvs,t)));
    const estado=!item.ativo?"Pausado":item.fim<dataHoje()?"Encerrado":pessoa?.ativo===false||!destinos.length?"Sem acesso":item.inicio>dataHoje()?"Agendado":"Em programação";
    const linha=criar("div","linhaAviso"),info=criar("div"),acoes=criar("div","botoes");
    info.append(criar("b","",item.titulo),criar("span",estado==="Em programação"?"selo ok":"selo",estado),
      criar("p","ajuda",(pessoa?pessoa.nome+" · ":"")+item.paginas.length+" página(s) · "+item.segundos+" s por página · "+br(item.inicio)+" a "+br(item.fim)),
      criar("p","ajuda",destinos.map(t=>t.setor+" · "+rotulo(t)).join(", ")));
    acoes.append(botao(item.ativo?"Pausar":"Retomar",async()=>{
      await consulta(sb.from("tv_comunicados").update({ativo:!item.ativo}).eq("id",item.id).select("id").single());sinal();await historico();
    }),botao("Excluir",async()=>{
      if(!confirm("Excluir “"+item.titulo+"” e retirar das TVs?"))return;
      await consulta(sb.from("tv_comunicados").delete().eq("id",item.id).select("id").single());sinal();
      await chamar({acao:"limpar",paginas:item.paginas}).catch(()=>informar("Comunicado excluído. Arquivos privados ainda aguardam limpeza.",true));await historico();
    }));
    linha.append(info,acoes);$("lista").append(linha);
  }
}
datas();entrar().catch(e=>informar(e.message,true));
