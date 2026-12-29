"use strict";
const cfg = window.TV_CONFIG;
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const codigo = (params.get("t") || "").toUpperCase();
const blocoURL = (params.get("b") || params.get("bloco") || "").toLowerCase();
const posURL = Number(params.get("tela") || 0);
const previa = params.has("previa");
if (previa) document.body.classList.add("previa");
const chaveInicial = new URLSearchParams(location.hash.slice(1)).get("chave");
if (chaveInicial) history.replaceState(null,"",location.pathname + location.search);
const urlImg = p => cfg.url + "/storage/v1/object/public/" + cfg.bucket + "/" + p.split("/").map(encodeURIComponent).join("/");
const formatoHora = new Intl.DateTimeFormat("pt-BR",{hour:"2-digit",minute:"2-digit",timeZone:cfg.fuso});
const formatoData = new Intl.DateTimeFormat("pt-BR",{weekday:"long",day:"numeric",month:"long",timeZone:cfg.fuso});
const formatoDia = new Intl.DateTimeFormat("en-CA",{timeZone:cfg.fuso});
let versao="", bloco=null, pos=0, lista=[], zonas=[], pano=null, timer, consultando=false, repetir=false;
let aguardarAte=0, ultimoInicio=0;
let direto=false, testePrevia=0, ultimoSinal=0;
let recebida=false, falhas=0, ultimaData="", ultimaLista=[], ultimaHora=0, identificando=false;
let chavePendente=chaveInicial;
let receptor=null;
const avisos=AvisosTV.player(cfg,codigo,previa);
const filmes=codigo&&!previa&&window===top?Filmes.iniciarPlayer():null;
const longos=codigo&&!previa&&window===top?VideoLongo.player():null;
let emLongo=false;
const texto = (tag,classe,valor) => {
  const n=document.createElement(tag); n.className=classe; n.textContent=valor; return n;
};
function entrada(titulo, cod, dica, rotulo="Informativos") {
  $("titulo").textContent=titulo;
  $("rotulo").textContent=rotulo.toUpperCase();
  $("codigo").textContent=cod;
  $("dica").textContent=dica;
  $("entrada").hidden=false;
  document.body.classList.remove("reproduzindo");
}
function iniciar() {
  entrada("Conectar esta TV","","Digite o código indicado no painel administrativo para esta posição.");
  $("usar").hidden=false;
  $("controle").hidden=false;
}
function navegar(c) { location.replace("./?t="+encodeURIComponent(c.toUpperCase())); }
$("usar").onsubmit=e=>{ e.preventDefault(); navegar($("digitar").value.trim()); };
$("nova").onclick=async()=>{
  $("nova").disabled=true;
  try { navegar(await rpc("tv_nova_tela",{})); }
  catch { $("dica").textContent="Não foi possível gerar o código. Confira a conexão com o Supabase e tente novamente."; }
  finally { $("nova").disabled=false; }
};
// Só a chave pública do projeto. Nenhum token da sessão do painel é usado pelas TVs.
async function requisicao(rota, dados) {
  const ac=new AbortController();
  const timeout=setTimeout(()=>ac.abort(),12000);
  try {
    const r=await fetch(cfg.url+"/rest/v1/"+rota,{
      method:dados?"POST":"GET",cache:"no-store",credentials:"omit",signal:ac.signal,
      headers:{apikey:cfg.key,...(dados?{"Content-Type":"application/json"}:{})},
      body:dados?JSON.stringify(dados):undefined
    });
    if(r.status===402||r.status===429){
      aguardarAte=Date.now()+(r.status===402?600000:120000);
    }
    if (!r.ok) throw new Error("HTTP "+r.status);
    return await r.json();
  } finally { clearTimeout(timeout); }
}
const rpc=(nome,args)=>requisicao("rpc/"+nome,args);
function acessarChave(id) {
  if (previa) return null;
  const nome="pfo.relatorio."+id;
  let s=null;
  try { s=localStorage.getItem(nome); } catch {}
  if (chavePendente && /^[\w-]{43}$/.test(chavePendente)) {
    s=chavePendente;
    try { localStorage.setItem(nome,s); chavePendente=null; } catch {}
  }
  return s;
}
async function conteudo(b,dados) {
  const segredo=acessarChave(b.id);
  return Promise.all(dados.map(async i=>{
    if (i.tipo==="web" && !previa) {
      try { i.endereco=PFO.endereco(await PFO.decifrar(segredo,i.url)); } catch { i.endereco=null; }
    }
    i.cache=JSON.stringify([i.id,i.titulo,i.tipo,i.imagem_path,i.atualizado_em,i.texto,i.cor,i.layout,i.url,!!i.endereco,i.recarregar_min]);
    return i;
  }));
}
function limpar() {
  for(const z of [...zonas,pano])z?.depurar(new Set());
  avisos.limpar();filmes?.limpar();longos?.limpar();emLongo=false;
  receptor?.encerrar();
  $("telas").replaceChildren(); $("painel").replaceChildren();
  $("teste").hidden=$("painel").hidden=true;
  bloco=pano=null; pos=0; versao=""; lista=[]; zonas=[]; ultimaLista=[];
}
function online(ok) {
  if (ok) { falhas=0; $("alerta").hidden=true; return; }
  falhas++;
  if (!bloco) {
    if(aguardarAte>Date.now())entrada("Serviço temporariamente limitado",codigo,"Mantenha a tela aberta. A conexão será tentada automaticamente em alguns minutos.");
    else entrada("Sem conexão",codigo,"Confira a rede. Tentando reconectar automaticamente.");
    $("voltar").hidden=false;
  } else {
    $("alerta").textContent="Sem conexão • Última programação recebida às "+formatoHora.format(ultimaHora);
    $("alerta").hidden=false;
  }
}
async function buscar(ref) {
  const campos="id,titulo,tipo,imagem_path,texto,cor,duracao_seg,ordem,criado_em,atualizado_em,layout,url,telas,parede,recarregar_min,data_inicio,data_fim";
  const col="id,codigo,nome,grade,parede_min,relogio,parede_agora_ate,tv_informativos("+campos+")";
  const [b]=await requisicao("tv_blocos?select="+col+(ref?"&codigo=eq."+encodeURIComponent(ref):"")+
    "&order=id&limit=1&tv_informativos.order=ordem.asc,criado_em.desc,id.asc");
  return b;
}
async function sincronizar() {
  if (consultando) { repetir=true; return; }
  clearTimeout(timer);
  const espera=Math.max(aguardarAte,ultimoInicio+2000)-Date.now();
  if(espera>0){timer=setTimeout(sincronizar,espera+20);return}
  ultimoInicio=Date.now();
  consultando=true;
  try {
    const refAnterior=bloco?.codigo || blocoURL;
    // Ao receber o aviso, buscar a programação e a identificação em paralelo.
    const adiantada=ultimoSinal && refAnterior ? buscar(refAnterior).catch(()=>null) : null;
    ultimoSinal=0;
    let ref=blocoURL, numero=posURL, nova;
    if (codigo) {
      const t=await rpc("tv_tela",{p_codigo:codigo});
      if (!t?.existe || !t.bloco || !t.posicao) {
        limpar(); online(true);
        entrada(t?.existe?"Aguardando posição":"Código não cadastrado",codigo,
          t?.existe?"No painel, abra Configurar TVs e escolha este código na posição correta.":"Confira o código no painel ou conecte esta TV novamente.");
        $("voltar").hidden=false; return;
      }
      identificando=!!t.identificar; ref=t.bloco;numero=t.posicao;nova=t.versao;
      if (bloco && (bloco.codigo!==ref || numero!==pos)) limpar();
    } else {
      nova=await requisicao("rpc/tv_versao"+(ref?"?p_bloco="+encodeURIComponent(ref):""));
    }
    const assinatura=[ref,numero,nova,formatoDia.format(Date.now())].join("/");
    const forcarAvisos=!bloco||assinatura!==versao||!!adiantada;
    if (!bloco || assinatura!==versao || adiantada || Date.now()-ultimaHora>900000) {
      let b=ref===refAnterior && adiantada ? await adiantada : null;
      if (!b) b=await buscar(ref);
      if (!b || !Number.isInteger(numero) || numero<0 || numero>PFO.grade(b.grade).n) {
        limpar(); online(true);
        entrada("Posição indisponível",codigo,"Confira o bloco e a quantidade de TVs no painel.");
        $("voltar").hidden=false; return;
      }
      const dados=b.tv_informativos; delete b.tv_informativos;
      b.modo_exibicao=PFO.modo(dados);
      b.video_longo=VideoLongo.controle(dados,formatoDia.format(Date.now()));
      const itens=await conteudo(b,dados.filter(i=>!PFO.controle(i) && !AcessoTV.ehPedido(i) && !VideoLongo.eh(i)));
      const mudou=!bloco || b.grade!==bloco.grade || b.id!==bloco.id || pos!==numero;
      bloco=b; lista=itens; pos=numero; ultimaData="";
      receptor?.verificar(dados,b.id,numero);
      document.title=(pos?"TV "+pos:"Prévia")+" • "+b.nome;
      if (mudou) montar();
      tique();
      // Nunca confirmar uma revisão com um resultado adiantado anterior à leitura da revisão.
      versao=adiantada && assinatura!==versao ? "" : assinatura;
      ultimaHora=Date.now(); recebida=true;
    }
    avisos.ler(bloco,forcarAvisos);
    $("teste").hidden=!(identificando || (previa && testePrevia>Date.now()));
    $("entrada").hidden=true; document.body.classList.add("reproduzindo");
    online(true);
  } catch (e) { online(false); }
  finally {
    consultando=false;
    const atraso=Math.max(aguardarAte-Date.now(),
      falhas?Math.min(120000,3000*2**Math.min(falhas-1,6)):
      repetir?600:identificando?4000:!bloco?8000:previa?45000:direto?18000:16000);
    repetir=false;timer=setTimeout(sincronizar,atraso);
  }
}
// Somente fotos e vídeos do bucket público. Nunca guardar tokens ou slides privados aqui.
const midiaPFO=(()=>{
  const nome='pfo-publica-v1', max=128*1024*1024, arquivo=48*1024*1024;
  const emCurso=new Map();
  async function obter(url,rev,tipo){
    if(!url.startsWith(cfg.url+'/storage/v1/object/public/'+cfg.bucket+'/')||url.includes('?')||url.includes('#'))throw Error('Origem');
    const id=url+'?rev='+encodeURIComponent(rev);
    if(emCurso.has(id))return emCurso.get(id);
    async function ler(){
      let cache;
      try{
        cache=await caches.open(nome);
        const r=await cache.match(id);
        if(r&&Number(r.headers.get('x-expira'))>Date.now()&&r.headers.get('content-type')?.startsWith(tipo+'/'))return await r.blob()
      }catch{}
      const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-cache',redirect:'error',signal:AbortSignal.timeout(90000)});
      if([402,429].includes(r.status))aguardarAte=Math.max(aguardarAte,Date.now()+600000);
      if(r.status!==200||!r.headers.get('content-type')?.toLowerCase().startsWith(tipo+'/'))throw Error('Arquivo indisponível');
      if(Number(r.headers.get('content-length'))>arquivo){await r.body?.cancel();return null}
      const blob=await r.blob();if(!blob.size)throw Error('Vazio');
      if(cache&&blob.size<=arquivo)try{
        let total=blob.size;
        const antigas=[];
        for(const k of await cache.keys()){
          const obj=await cache.match(k);if(!obj)continue;
          const fim=Number(obj.headers.get('x-expira')),n=Number(obj.headers.get('x-tamanho'));
          if(!n||!(fim>Date.now())){await cache.delete(k);continue}
          total+=n;antigas.push({k,fim,n})
        }
        for(const a of antigas.sort((a,b)=>a.fim-b.fim)){
          if(total<=max)break;
          await cache.delete(a.k);total-=a.n
        }
        await cache.put(id,new Response(blob,{headers:{'Content-Type':blob.type,'X-Expira':String(Date.now()+24*3600000),'X-Tamanho':String(blob.size)}}))
      }catch{}
      return blob
    }
    const job=typeof navigator!=='undefined'&&navigator.locks?.request?navigator.locks.request(nome,ler):ler();
    emCurso.set(id,job);
    try{return await job}finally{emCurso.delete(id)}
  }
  return {obter}
})();
function anexarMidia(el,item){
  const video=item.tipo==='video',url=urlImg(item.imagem_path);
  let temporizador,local,encerrado=false,erros=0;
  function liberar(){if(local){URL.revokeObjectURL(local);local=null}}
  el._encerrar=()=>{encerrado=true;clearTimeout(temporizador);liberar()};
  async function carregar(){
    if(encerrado)return;
    const m=document.createElement(video?'video':'img');
    if(video){m.muted=true;m.loop=true;m.playsInline=true;m.preload='auto'}
    else{m.className='foto';m.alt=item.titulo}
    let pendente=false;
    const falha=()=>{
      if(encerrado||pendente)return;
      pendente=true;liberar();
      aviso(el,'Mídia indisponível','Tentando novamente em alguns minutos.');
      temporizador=setTimeout(carregar,Math.max(aguardarAte-Date.now(),Math.min(900000,120000*2**erros++)))
    };
    try{
      const b=await midiaPFO.obter(url,item.atualizado_em||item.criado_em||item.id,video?'video':'image');
      if(encerrado)return;
      m.onerror=falha;el.replaceChildren(m);m.src=b?(local=URL.createObjectURL(b)):url;
    }catch{falha()}
  }
  carregar()
}

function aviso(el,titulo,detalhe) {
  const caixa=document.createElement("div"); caixa.className="mensagem";
  caixa.append(texto("h1","",titulo),texto("p","",detalhe)); el.replaceChildren(caixa);
}
function web(item) {
  const f=document.createElement("iframe"); f.src=item.endereco;
  f.referrerPolicy="no-referrer"; f.allow="fullscreen; autoplay";
  f.title=item.titulo;
  return f;
}
function renovar(el) {
  if (!el._web || el._esperando || !el._web.recarregar_min || !navigator.onLine) return;
  if (Date.now()-el._em<el._web.recarregar_min*60000) return;
  const velho=el.querySelector("iframe"), novo=web(el._web);
  novo.style.visibility="hidden"; el._esperando=true;
  let pronto;
  const fim=setTimeout(()=>{
    clearTimeout(pronto); novo.onload=null; novo.remove(); el._esperando=false; el._em=Date.now();
  },60000);
  novo.onload=()=>{
    clearTimeout(pronto);
    pronto=setTimeout(()=>{
      clearTimeout(fim); novo.onload=null; novo.style.visibility=""; velho.remove(); el._esperando=false; el._em=Date.now();
    },8000);
  };
  el.append(novo);
}
function criar(item) {
  const el=document.createElement("div");
  el.className="item"; el.dataset.item=item.id;
  if (item.tipo==="web") {
    if (previa) {
      const app=({bi:"Power BI",pi:"PI Vision",site:"Site"})[item.layout?.app]||"Relatório";
      aviso(el,item.titulo,app+"  ·  Verifique o acesso no PC das TVs");
    }
    else if (!item.url?.startsWith("pfo1.")) aviso(el,"Link antigo","Edite o relatório no painel para configurar o acesso protegido.");
    else if (!item.endereco) aviso(el,"Relatório protegido","No painel administrativo, clique em Liberar TVs e informe o PIN que aparecer aqui.");
    else { el._web=item; el._em=Date.now(); el.append(web(item)); }
  } else if (item.tipo==="montado" && item.layout?.pfo==="trizy-v1") {
    if(previa) aviso(el,item.titulo,"Trizy  ·  Confira a fila no PC das TVs");
    else {
      const f=document.createElement("iframe");
      f.src=TrizyFonte.url(localStorage);f.title="Trizy · Fila de caminhões";
      f.style.background="#f3f5f7";f.style.pointerEvents="none";el.append(f);
    }
  } else if (item.tipo==="montado") {
    el.style.backgroundColor=item.layout?.bg || "#0b5d3b";
    const caixa=document.createElement("div");
    caixa.className="tv-caixa"; caixa.dataset.aspecto=item.layout?.aspecto || 16/9;
    TVRender.montar(caixa,item.layout,urlImg);
    el.append(caixa);
  } else if (item.tipo==="imagem" || item.tipo==="video") {
    anexarMidia(el,item);
  } else {
    el.classList.add("comunicado");
    el.style.backgroundColor=item.cor || "#0b5d3b";
    el.append(texto("div","etiqueta","Comunicado   /   Porto Franco"),texto("h1","",item.titulo),texto("p","",item.texto || ""));
  }
  return el;
}
function ajustar(no) {
  const caixa=no.querySelector(".tv-caixa");
  if (caixa) {
    const a=Number(caixa.dataset.aspecto)||16/9, w=no.clientWidth,h=no.clientHeight;
    const largura=Math.min(w,h*a), altura=largura/a;
    Object.assign(caixa.style,{width:largura+"px",height:altura+"px",left:(w-largura)/2+"px",top:(h-altura)/2+"px"});
    TVRender.fonte(caixa);
  } else if (no.classList.contains("comunicado")) {
    let h=no.clientHeight;
    no.style.setProperty("--h",h+"px");
    for (let j=0;j<30 && no.scrollHeight>no.clientHeight+1;j++) {
      h*=.93; no.style.setProperty("--h",h+"px");
    }
  }
}
function sincronizarVideo(v,tempo) {
  if (!v || !isFinite(v.duration) || !v.duration || v.readyState<1 || v.seeking) return;
  const alvo=(tempo/1000)%v.duration;
  if (Math.abs(v.currentTime-alvo)>.32) v.currentTime=alvo;
  if (v.paused) v.play().catch(()=>{});
}
class Zona {
  constructor(el,n) {
    this.n=n; this.el=el; this.cache=new Map();
    el.innerHTML='<div class="camadas"></div><div class="mini" hidden></div><div class="barra" hidden></div>';
    this.camadas=el.firstChild; this.mini=el.children[1]; this.barra=el.children[2];
    if (n) {
      this.vazio=document.createElement("div"); this.vazio.className="relogio fundo"; this.vazio.hidden=true;
      this.vazio.innerHTML='<div class="marca"><img src="marca/adm-branco.webp" alt="ADM"> <span>Porto Franco</span></div><div class="hora"></div><div class="data"></div><div class="pos"></div>';
      el.prepend(this.vazio);
    }
  }
  ocultar() {
    if (!this.atual) return;
    this.atual.classList.remove("ativo");
    this.atual.querySelector("video")?.pause();
    this.atual=null;
  }
  exibir(sel,agora) {
    if (!sel) {
      this.ocultar(); this.barra.hidden=this.mini.hidden=true;
      if (!this.vazio) return;
      this.vazio.hidden=false;
      this.vazio.querySelector(".hora").textContent=formatoHora.format(agora);
      const data=formatoData.format(agora);
      this.vazio.querySelector(".data").textContent=data[0].toUpperCase()+data.slice(1);
      const lado=bloco.grade==="2x1"?(this.n===1?"Esquerda":"Direita"):bloco.nome;
      this.vazio.querySelector(".pos").textContent="TV "+this.n+"   ·   "+lado+"   ·   Aguardando conteúdo";
      return;
    }
    if (this.vazio) this.vazio.hidden=true;
    const i=sel.item;
    if (!this.cache.has(i.cache)) {
      const el=criar(i); this.cache.set(i.cache,el); this.camadas.append(el);
    }
    const proximo=this.cache.get(i.cache);
    if (this.atual!==proximo) {
      if (proximo._web && !this.el.hidden) renovar(proximo);
      this.ocultar(); this.atual=proximo; proximo.classList.add("ativo"); ajustar(proximo);
    }
    sincronizarVideo(proximo.querySelector("video"),sel.ms);
    this.mini.hidden=!this.n || !bloco.relogio || i.tipo==="web" || i.layout?.pfo==="trizy-v1";
    if (!this.mini.hidden) this.mini.textContent=formatoHora.format(agora);
    this.barra.hidden=!this.n || !sel.progresso;
    if (!this.barra.hidden) this.barra.style.transform="scaleX("+sel.progresso+")";
  }
  depurar(validas) {
    this.cache.forEach((el,k)=>{ if (!validas.has(k)) { el._encerrar?.(); el.remove(); this.cache.delete(k); } });
  }
}
function montar() {
  for(const z of [...zonas,pano])z?.depurar(new Set());
  const {c,r,n}=PFO.grade(bloco.grade);
  const raiz=$("telas"),g=$("gradeTeste");
  raiz.replaceChildren(); g.replaceChildren(); zonas=[];
  raiz.style.gridTemplateColumns="repeat("+(pos?1:c)+",1fr)"; raiz.style.gridTemplateRows="repeat("+(pos?1:r)+",1fr)";
  g.style.gridTemplateColumns="repeat("+c+",1fr)"; g.style.gridTemplateRows="repeat("+r+",1fr)";
  $("teste").classList.toggle("impar",!!(c%2));
  for (let i=1;i<=n;i++) {
    if (!pos || pos===i) {
      const el=document.createElement("div"); el.className="zona"; raiz.append(el);
      zonas.push(new Zona(el,i));
    }
    const marca=document.createElement("div");
    const lado=n===2?(i===1?"Esquerda":"Direita"):"Posição "+i;
    marca.append(texto("span","",lado),texto("b","","TV "+String(i).padStart(2,"0")),texto("small","",bloco.nome+"   ·   "+(codigo||"Teste de alinhamento")));
    g.append(marca);
  }
  pano=new Zona($("painel"),0); medir();
}
function medir() {
  if (!bloco) return;
  const {r}=PFO.grade(bloco.grade), h=pos?innerHeight:innerHeight/r;
  $("telas").style.setProperty("--h",h+"px");
  for (const id of ["painel","teste"]) {
    const el=$(id);
    Object.assign(el.style,PFO.corte(bloco.grade,pos,innerWidth,innerHeight));
    el.style.setProperty("--h",h*(id==="teste"?1:r)+"px");
  }
  document.querySelectorAll(".item.ativo").forEach(ajustar);
}
function tique() {
  if (!bloco || !pano) return;
  const agora=Date.now(), hoje=formatoDia.format(agora);
  if (ultimaData!==hoje) {
    ultimaData=hoje;
    ultimaLista=lista.filter(i=>i.data_inicio<=hoje && i.data_fim>=hoje);
    const validas=new Set(ultimaLista.map(i=>i.cache));
    [...zonas,pano].forEach(z=>z.depurar(validas));
  }
  if(bloco.video_longo && bloco.video_longo.data_fim<hoje)bloco.video_longo=null;
  if(longos?.exibir(bloco,pos,agora)){
    if(!emLongo){filmes?.limpar();avisos.limpar();zonas.forEach(z=>z.ocultar());pano.ocultar();emLongo=true;}
    return;
  }
  emLongo=false;
  const normais=ultimaLista.filter(i=>!Filmes.eh(i));
  const p=PFO.plano(bloco,normais,agora);
  const temBase=n=>normais.some(i=>i.parede?["auto","panorama"].includes(bloco.modo_exibicao):
    bloco.modo_exibicao!=="panorama"&&i.telas?.includes(bloco.modo_exibicao==="espelho"?1:n));
  filmes?.exibir(bloco,pos,ultimaLista,agora,temBase(pos),
    normais.length>0||ultimaLista.some(i=>Filmes.eh(i)&&!i.parede));
  $("teste").hidden=!(identificando || (previa && testePrevia>agora));
  $("painel").hidden=!p.conjunto;
  avisos.exibir(bloco,pos,zonas,agora,hoje,n=>temBase(n)||ultimaLista.some(i=>Filmes.destino(i,n,bloco.grade)));
  if (p.conjunto) {
    zonas.forEach(z=>z.ocultar()); pano.exibir(p.conjunto,agora);
  } else {
    pano.ocultar(); zonas.forEach(z=>z.exibir(p.individual(z.n),agora));
  }
}
let lock=null;
// O HTML do GitHub Pages muda em outro ritmo que a programação do Supabase.
// Só trocar de versão quando os arquivos da próxima publicação já estiverem acessíveis.
const buildAtual=Number(document.querySelector('meta[name="pfo-build"]')?.content);
let verificandoBuild=false;
async function verificarPublicacao(){
  if (!buildAtual || verificandoBuild || !navigator.onLine || (recebida && falhas) || longos?.ativo()) return;
  verificandoBuild=true;
  try {
    const url=new URL("./index.html",location.href);
    url.searchParams.set("versao-tv",String(Math.floor(Date.now()/60000)));
    const opcoes={cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)};
    const r=await fetch(url,opcoes);
    if (!r.ok || r.redirected) return;
    const pagina=await r.text();
    const proxima=Number(pagina.match(/<meta name="pfo-build" content="(\d+)"/)?.[1]);
    if (!Number.isSafeInteger(proxima) || proxima<=buildAtual) return;
    const arquivos=[...pagina.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)].map(m=>new URL(m[1],url));
    if (!arquivos.length || arquivos.some(u=>u.origin!==location.origin)) return;
    const respostas=await Promise.all(arquivos.map(u=>fetch(u,{...opcoes,cache:"reload"})));
    if (respostas.some(r=>!r.ok || r.redirected || /text\/html/i.test(r.headers.get("content-type")))) return;
    await Promise.all(respostas.map(r=>r.arrayBuffer()));
    const destino=new URL(location.href);
    destino.searchParams.set("v",String(proxima));
    if (destino.href!==location.href && (!falhas||!recebida)) location.replace(destino.href);
  } catch {
    // Não interrompa o conteúdo se o Pages estiver fora do ar.
  } finally { verificandoBuild=false; }
}
async function manterLigada() {
  if (previa || document.hidden || (lock && !lock.released)) return;
  try { lock=await navigator.wakeLock?.request("screen"); } catch {}
}
addEventListener("resize",medir);
if (!codigo && !blocoURL && !params.has("tela")) iniciar();
else {
  sincronizar(); manterLigada();
  if (window.supabase) {
    const cliente=supabase.createClient(cfg.url,cfg.key,{auth:{
      storageKey:"pfo_tv_visitante",persistSession:false,autoRefreshToken:false,detectSessionInUrl:false
    }});
    if(codigo && !previa && window===top){
      receptor=CriarReceptorTV(cliente,codigo,()=>{
        chavePendente=null;versao="";ultimoSinal=Date.now();sincronizar();
      });
    }
    PFO.conectar(cliente,()=>{ultimoSinal=Date.now();sincronizar();},ok=>{
      const caiu=direto&&!ok;
      direto=ok;
      document.documentElement.dataset.canal=ok?"direto":"reserva";
      if (caiu) sincronizar();
    });
  }
  if (previa) addEventListener("message",e=>{
    if (e.origin!==location.origin || e.source!==parent || e.data?.tipo!=="testePFO") return;
    testePrevia=Number(e.data.ate)||0; tique();
  });
  setInterval(tique,140);
  if (!previa) setInterval(verificarPublicacao,60000);
  setInterval(()=>document.querySelectorAll(".item.ativo").forEach(renovar),15000);
  addEventListener("online",sincronizar);
  addEventListener("offline",()=>online(false));
  addEventListener("hashchange",()=>{
    const nova=new URLSearchParams(location.hash.slice(1)).get("chave");
    if (!nova) return;
    history.replaceState(null,"",location.pathname+location.search);
    chavePendente=nova;versao="";ultimoSinal=Date.now();sincronizar();
  });
  addEventListener("storage",e=>{ if (e.key?.startsWith("pfo.relatorio.")) { versao=""; sincronizar(); } });
  document.addEventListener("visibilitychange",()=>{if (!document.hidden){manterLigada();sincronizar();tique();}});
  document.addEventListener("click",()=>{
    if (!previa && recebida && $("entrada").hidden && !document.fullscreenElement)
      document.documentElement.requestFullscreen?.().catch(()=>{});
  });
}
