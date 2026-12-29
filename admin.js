"use strict";
const cfg = window.TV_CONFIG;
const sb=supabase.createClient(cfg.url,cfg.key,{auth:{detectSessionInUrl:false}});
const $ = id => document.getElementById(id);

const CORES = ["#0b5d3b", "#1e3a8a", "#7c2d12", "#991b1b", "#6b21a8", "#0f766e", "#1f2937", "#b45309"];
let donoVideo=false;
let itens = [], filtro = "todos", filtroOnde = "", editando = null, arquivoNovo = null, videoNovo = null, corSel = CORES[0];
let lay = { bg: CORES[0], elementos: [] }, sel = null;
let tvCfg = { grade: "2x1", parede_min: 10, relogio: true, pos_x: 0, pos_y: 0, res_w: 1920, res_h: 1080 };   // = bloco atual
let blocos = [], telas = [], todosItens = [];
let onde = { telas: [1], parede: false };

const urlImg = p => `${cfg.url}/storage/v1/object/public/${cfg.bucket}/${p.split("/").map(encodeURIComponent).join("/")}`;
const hoje = () => new Intl.DateTimeFormat("en-CA", { timeZone: cfg.fuso }).format(new Date());
const somaDias = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const br = iso => iso.split("-").reverse().slice(0, 2).join("/");
const grade = () => { const m = (tvCfg.grade || "2x1").match(/(\d+)x(\d+)/); return { c: +m[1], r: +m[2], n: +m[1] * +m[2] }; };
const aspectoParede = () => { const g = grade(); return (g.c * 16 / 9) / g.r; };
const aspectoAtual = () => onde.parede ? aspectoParede() : 16 / 9;

function status(it) {
  const h = hoje();
  if (!it.ativo) return "pausado";
  if (it.data_fim < h) return "vencido";
  if (it.data_inicio > h) return "agendado";
  return "noar";
}
const NOMES = { noar: "No ar", agendado: "Agendado", pausado: "Pausado", vencido: "Vencido" };
function msg(el, texto, tipo = "") { el.textContent = texto; el.className = "msg " + tipo; }
const appAtual=()=>document.querySelector("input[name=tipo]:checked")?.dataset.app;
function tipoWeb(u,app) {
  return ({bi:"Power BI",pi:"PI Vision",site:"Site"})[app] || (/powerbi\.com/i.test(u)?"Power BI":/pivision/i.test(u)?"PI Vision":"Site");
}
function configurarWeb(){
  const app=appAtual();
  $("url").disabled=!app;
  $("kioskOpcao").hidden=app!=="pi";
  $("infoLink").textContent="";
  if (!app) return;
  $("tituloLink").textContent="Endereço do "+tipoWeb("",app);
  $("url").placeholder=app==="bi"?"https://app.powerbi.com/reportEmbed?reportId=…":app==="pi"?"https://servidor/PIVision/#/Displays/…":"https://";
  $("instrucoesLink").textContent=app==="bi"?"No Power BI, use Arquivo → Inserir relatório → Site ou portal. Também aceitamos o endereço direto de um relatório. A conta da TV precisa de acesso.":
    app==="pi"?"Abra a tela de KPIs na rede da ADM e cole o endereço HTTPS. Mantenha o fim do período em * para acompanhar o tempo atual.":"Cole o endereço HTTPS de uma página que permita exibição em outro site.";
  if (!editando) $("recarregar").value=app==="pi"?0:15;
}
function urlPronta() {
  const valor=$("url").value.trim();
  if (!/^https:\/\//i.test(valor)) throw new Error("Informe um endereço HTTPS.");
  const u=new URL(valor);
  if (/[?&#](access_token|password|token|sig|secret|api_key|apikey|refresh_token)=/i.test(u.href))
    throw new Error("Use o link da página sem credenciais ou tokens de acesso.");
  if (appAtual()==="bi" || u.hostname==="app.powerbi.com") {
    if (u.hostname!=="app.powerbi.com") throw new Error("Use o link seguro do Power BI em app.powerbi.com.");
    const r=u.pathname.match(/^\/groups\/([^/]+)\/(?:apps\/[^/]+\/)?reports\/([0-9a-f-]{36})(?:\/([^/]+))?\/?$/i);
    if (r) {
      u.pathname="/reportEmbed"; u.searchParams.set("reportId",r[2]);
      if (r[1]!=="me") u.searchParams.set("groupId",r[1]);
      if (r[3]) u.searchParams.set("pageName",r[3]);
    }
    if (!/^\/reportEmbed\/?$/i.test(u.pathname) || !u.searchParams.get("reportId"))
      throw new Error("Use o link de Site ou portal com reportId. Links públicos e atalhos de compartilhamento não servem para relatórios internos.");
  }
  if (appAtual()==="pi") {
    const hash=u.hash.slice(1), parte=hash.split("?")[0];
    const args=hash?new URLSearchParams(hash.slice(parte.length+1)):u.searchParams;
    for (const k of [...args.keys()]) if (k.toLowerCase()==="mode") args.delete(k);
    if ($("kiosk").checked) args.set("mode","kiosk");
    if (hash) u.hash=parte+(args.size?"?"+args.toString():"");
  }
  return PFO.endereco(u.href);
}
function testarLink(novaJanela) {
  clearTimeout(tempoUrl);
  try {
    const url=urlPronta();
    if (novaJanela) window.open(url,"_blank","noopener,noreferrer");
    else {
      const f=document.createElement("iframe");f.referrerPolicy="no-referrer";f.src=url;
      f.title="Teste do relatório";$("previa").replaceChildren(f);
    }
    $("infoLink").textContent="Confirme se os dados aparecem. Se abrir direto e falhar na prévia, verifique o login e a permissão de incorporação com o TI. Teste também no PC das TVs.";
  } catch(e) { $("infoLink").textContent=e.message; }
}
$("btnTestar").onclick=()=>testarLink(false);
$("btnExterno").onclick=()=>testarLink(true);
$("kiosk").onchange=()=>previa();
$("btnImportar").onclick=async()=>{
  const s=prompt("Cole o link privado de uma TV deste bloco. Ele ficará salvo somente neste perfil.");
  if (!s) return;
  try {
    const u=new URL(s), chave=new URLSearchParams(u.hash.slice(1)).get("chave");
    if (u.origin!==location.origin || !chave || !/^[\w-]{43}$/.test(chave)) throw new Error();
    const teste=itens.find(i=>i.tipo==="web" && i.url?.startsWith("pfo1."));
    if (!teste) throw new Error();
    await PFO.decifrar(chave,teste.url);
    localStorage.setItem(chaveNome(tvCfg.id),chave);
    if (editando?.tipo==="web") $("url").value=await PFO.decifrar(chave,editando.url);
    painelAtual();msg($("msgForm"),"Acesso restaurado neste perfil.","ok");
  } catch {msg($("msgForm"),"Este link não corresponde aos relatórios do bloco.","erro");}
};

/* ---------- LOGIN ---------- */
let modoGestor;
function erroDeAcesso(codigo,padrao){
 const ajuda=$("localTV");
 if(Number(codigo)===402){
   msg($("msgLogin"),"O serviço online atingiu a cota de tráfego. O login está bloqueado pelo provedor. Use o modo local para exibir os arquivos deste computador.","erro");
   ajuda.hidden=false;
 }else if(Number(codigo)===429){
   msg($("msgLogin"),"Há muitas tentativas. Aguarde alguns minutos ou use o modo local.","erro");
   ajuda.hidden=false;
 }else msg($("msgLogin"),padrao,"erro");
}
function perfilLogin(gestor){
  modoGestor=gestor;
  $("admLogin").classList.toggle("sel",!gestor);
  $("gestorLogin").classList.toggle("sel",gestor);
  $("senha").value=""; msg($("msgLogin"),"");
}
perfilLogin(new URLSearchParams(location.search).has("gestor"));
$("admLogin").onclick=()=>perfilLogin(false);
$("gestorLogin").onclick=()=>perfilLogin(true);
$("formLogin").addEventListener("submit", async e => {
  e.preventDefault();
  $("btnEntrar").disabled = true; msg($("msgLogin"), "Entrando...");
  try {
    const email=$("email").value.trim();
    const conta=modoGestor?await (await import("./id-login.mjs")).loginTV(email):email;
    const {error}=await sb.auth.signInWithPassword({email:conta,password:$("senha").value});
    if(error) return erroDeAcesso(error.status,error.status===400?"Confira o perfil, o e-mail e a senha.":"O serviço de login não respondeu. Tente mais tarde.");
    $("senha").value="";
    await entrar();
  } catch { msg($("msgLogin"),"Falha de conexão. Atualize a página e tente de novo.","erro"); }
  finally { $("btnEntrar").disabled=false; }
});

async function entrar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return;
  const {data:admin,error,status:codigo}=await sb.rpc("tv_is_admin");
  if(error) return erroDeAcesso(codigo,"Não foi possível consultar a permissão. Tente novamente.");
  if (!admin) {
    const perfil=await sb.rpc("tv_perfil_portal");
    if(perfil.data) return location.replace("publicar.html?v=10");
    await sb.auth.signOut({scope:"local"});
    $("telaLogin").classList.remove("esconde"); $("telaSistema").classList.add("esconde");
    return msg($("msgLogin"), "Seu usuário não tem permissão.", "erro");
  }
  if(new URLSearchParams(location.search).has("gestao"))return location.replace("publicar.html?v=10#gestores");
  const acessoVideo=await sb.rpc("tv_perfil_portal");
  donoVideo=acessoVideo.data?.dono===true;
  $("btnFilme").hidden=$("filmeGrande").hidden=!donoVideo;
  $("usuario").textContent = session.user.email; $("senha").value="";ativarPainel();
  $("telaLogin").classList.add("esconde");
  $("telaSistema").classList.remove("esconde");
  await carregarConfig();
  limparForm();
  carregar();
}
$("btnSair").onclick = async () => { await sb.auth.signOut({scope:"local"}); location.reload(); };

/* ---------- CONFIGURAÇÃO DAS TVs ---------- */
function lembrar(id) { try { localStorage.setItem("tvBloco", id); } catch (e) {} }
function lembrado() { try { return +localStorage.getItem("tvBloco"); } catch (e) { return 0; } }

async function carregarConfig(idEscolhido) {
  const { data, error } = await sb.from("tv_blocos").select("*").order("id");
  if (error) return notificar("Não foi possível carregar os blocos. "+error.message,true);
  if(!data.length) { abrirAjustes(); return notificar("Crie um bloco para começar."); }
  blocos = data;
  const quer = idEscolhido || tvCfg.id || lembrado();
  tvCfg = { ...(blocos.find(b => b.id === quer) || blocos[0]) };
  lembrar(tvCfg.id);
  $("selBloco").replaceChildren(...blocos.map(b=>new Option(b.nome,b.id)));
  $("selBloco").value = tvCfg.id;
  mostrarConfig();
}
$("selBloco").onchange = () => selecionarBloco(+$("selBloco").value);

$("btnNovoBloco").onclick = async () => {
  const nome = prompt("Nome do novo bloco (ex.: Bloco 2 — Refinaria):", "Bloco " + (blocos.length + 1));
  if (!nome) return;
  const nums = blocos.map(b => parseInt(b.codigo)).filter(n => !isNaN(n));
  const codigo = String((nums.length ? Math.max(...nums) : 0) + 1);
  const ult = blocos[blocos.length - 1] || tvCfg;
  const g = (ult.grade || "2x1").match(/(\d+)x(\d+)/);
  const { data, error } = await sb.from("tv_blocos").insert({
    codigo, nome: nome.trim().slice(0, 60), grade: "2x1",
    pos_x: (ult.pos_x || 0) + (ult.res_w || 1920) * +g[1], pos_y: ult.pos_y || 0
  }).select().single();
  if (error) return alert("Erro: " + error.message);
  await selecionarBloco(data.id);
};
$("btnRenomear").onclick = async () => {
  const nome = prompt("Novo nome do bloco:", tvCfg.nome);
  if (!nome) return;
  const { error } = await sb.from("tv_blocos").update({ nome: nome.trim().slice(0, 60) }).eq("id", tvCfg.id);
  if (error) return alert("Erro: " + error.message);
  sinalizar();carregarConfig(tvCfg.id);
};
$("btnExcluirBloco").onclick = async () => {
  if (blocos.length < 2) return alert("Precisa ter pelo menos 1 bloco.");
  if (!confirm(`Excluir "${tvCfg.nome}" e TODOS os conteúdos dele?`)) return;
  const meus = itens.slice();
  const { error } = await sb.from("tv_blocos").delete().eq("id", tvCfg.id);
  if (error) return alert("Erro: " + error.message);
  await apagarArquivos(meus.flatMap(arquivosDe), meus.map(i => i.id));
  sinalizar();tvCfg={};lembrar(0);
  await selecionarBloco();
};
function mostrarConfig() {
  document.querySelectorAll("#cfgGrade button").forEach(b => b.classList.toggle("sel", b.dataset.v === tvCfg.grade));
  $("cfgParede").value = tvCfg.parede_min;
  $("cfgRelogio").checked = !!tvCfg.relogio;
  $("resW").value = tvCfg.res_w || 1920; $("resH").value = tvCfg.res_h || 1080;
  $("posX").value = tvCfg.pos_x || 0; $("posY").value = tvCfg.pos_y || 0;
  painelAtual();

  desenharOnde(); montarFiltroOnde(); comando(); desenharMapa();
}
document.querySelectorAll("#cfgGrade button").forEach(b => b.onclick = () => {
  document.querySelectorAll("#cfgGrade button").forEach(x=>x.classList.toggle("sel",x===b));
});
$("btnCfg").onclick = async () => {
  if (!$("cfgParede").reportValidity()) return;
  const dados = { grade: document.querySelector("#cfgGrade .sel").dataset.v, parede_min: Math.max(0, +$("cfgParede").value || 0), relogio: $("cfgRelogio").checked,
    res_w: +$("resW").value || 1920, res_h: +$("resH").value || 1080, pos_x: +$("posX").value || 0, pos_y: +$("posY").value || 0 };
  if(tvCfg.codigo==="1"&&tvCfg.grade==="2x1"&&dados.grade==="2x2"){
    $("btnMapa").click();
    return msg($("msgCfg"),"Use Ativar parede de 4 TVs no mapa para preservar os dois links na fileira inferior.","erro");
  }
  if(telas.some(t=>t.bloco_id===tvCfg.id&&t.posicao>gradeDe(dados).n))return msg($("msgCfg"),"Desvincule ou mova as TVs que ficariam fora da nova grade.","erro");
  const { error } = await sb.from("tv_blocos").update(dados).eq("id", tvCfg.id);
  if (error) return msg($("msgCfg"), "Erro: " + error.message, "erro");
  Object.assign(tvCfg, dados);
  const b = blocos.find(x => x.id === tvCfg.id); if (b) Object.assign(b, dados);
  sinalizar();mostrarConfig();
  msg($("msgCfg"),"Configuração enviada às TVs.","ok");

};

function linkTV() { return new URL("./", location.href).href + "?b=" + (tvCfg.codigo || "1"); }
function comando() {
  const g = grade(), w = +$("resW").value || 1920, h = +$("resH").value || 1080;
  const x0 = +$("posX").value || 0, y0 = +$("posY").value || 0;
  const base = new URL("./", location.href).href;
  const linhas = [];
  for (let n = 1; n <= g.n; n++) {
    const t = telas.find(t => t.bloco_id === tvCfg.id && t.posicao === n);
    if (!t) continue;
    const x = x0 + ((n - 1) % g.c) * w, y = y0 + Math.floor((n - 1) / g.c) * h;
    linhas.push(`TV ${n}:\n"C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe" --new-window --app="${base}?t=${t.codigo}" --window-position=${x},${y} --window-size=${w},${h} --start-fullscreen`);
  }
  $("cmdUm").textContent = linhas.length ? linhas.join("\n\n") : "Coloque as TVs deste bloco na parede primeiro (escolha os códigos).";
  $("linkBase").textContent=base;
}
["resW", "resH", "posX", "posY"].forEach(id => $(id).addEventListener("input", comando));
$("copiarCmd").onclick=()=>copiar($("cmdUm").textContent,$("copiarCmd"));

function desenharMapa() { desenharMuro(); }

/* ---------- PAREDE DE TVs ---------- */
const ligada = t => Date.now() - new Date(t.visto_em).getTime() < 45000;
const gradeDe = b => { const m = (b.grade || "2x1").match(/(\d+)x(\d+)/); return { c: +m[1], r: +m[2], n: +m[1] * +m[2] }; };

async function carregarParede() {
  const seq=++carregaSeq;
  const [a, b] = await Promise.all([
    sb.from("tv_telas").select("*").order("codigo"),
    sb.from("tv_informativos").select("id,titulo,tipo,atualizado_em,bloco_id,telas,parede,ativo,data_inicio,data_fim")
  ]);
  if (a.error) return msg($("msgParede"), "Erro: " + a.error.message, "erro");
  if(seq!==carregaSeq || b.error) return;
  telas=a.data||[];todosItens=(b.data||[]).filter(i=>i.titulo!=="Controle de vídeo longo");
  const rev=JSON.stringify([blocos,telas.map(t=>[t.codigo,t.bloco_id,t.posicao,ligada(t)]),todosItens,tvCfg.id]);
  if(rev!==mapaAnterior){mapaAnterior=rev;desenharMuro();comando();}
  painelAtual();

}

function desenharMuro() {
  const muro = $("muro");
  if (!muro) return;
  muro.innerHTML = "";
  blocos.forEach(b => {
    const g = gradeDe(b);
    const fr = document.createElement("div");
    fr.className = "moldura" + (b.id === tvCfg.id ? " sel" : "");
    const tit = document.createElement("div"); tit.className = "mtitulo";
    tit.textContent = b.nome;
    if (b.id === tvCfg.id) tit.insertAdjacentHTML("beforeend", "<small>editando</small>");
    tit.onclick = () => selecionarBloco(b.id);
    const slots = document.createElement("div"); slots.className = "slots";
    slots.style.gridTemplateColumns = `repeat(${g.c}, auto)`;
    const noAr = todosItens.filter(i => i.bloco_id === b.id && status(i) === "noar");

    for (let n = 1; n <= g.n; n++) {
      const t = telas.find(x => x.bloco_id === b.id && x.posicao === n);
      const slot = document.createElement("div"); slot.className = "slot";
      const tv = document.createElement("div"); tv.className = "tela-tv";
      tv.innerHTML = `<b>TV ${n}</b>`;
      const cod = document.createElement("span");
      cod.className = "cod " + (t ? (ligada(t) ? "on" : "off") : "");
      cod.textContent = t ? t.codigo : "";
      tv.appendChild(cod);
      const conts = document.createElement("div"); conts.className = "conts";
      const meus = noAr.filter(i => !i.parede && (i.telas || []).includes(n));
      if (!meus.length) conts.innerHTML = `<div class="vaz">sem conteúdo (relógio)</div>`;
      meus.slice(0, 4).forEach(i => { const d = document.createElement("div"); d.textContent = "• " + i.titulo; conts.appendChild(d); });
      if (meus.length > 4) conts.insertAdjacentHTML("beforeend", `<div>+ ${meus.length - 4}</div>`);
      tv.appendChild(conts);
      tv.onclick = () => focarTV(b.id, n);
      // arrastar uma TV para cima de outra = troca de lugar
      if (t) { tv.draggable = true; tv.ondragstart = ev => ev.dataTransfer.setData("text/plain", t.codigo); }
      tv.ondragover = ev => { ev.preventDefault(); tv.classList.add("alvo"); };
      tv.ondragleave = () => tv.classList.remove("alvo");
      tv.ondrop = ev => { ev.preventDefault(); tv.classList.remove("alvo"); mover(ev.dataTransfer.getData("text/plain"), b.id, n); };

      const sel = document.createElement("select");
      sel.setAttribute("aria-label",b.nome+" · TV "+n);
      sel.append(new Option("Escolha o código",""));
      telas.forEach(x=>{
        const outro=x.bloco_id && x.posicao && (x.bloco_id!==b.id || x.posicao!==n);
        const lugar=outro?" ("+(blocos.find(z=>z.id===x.bloco_id)?.nome||"Bloco")+" · TV "+x.posicao+")":"";
        sel.append(new Option(x.codigo+(ligada(x)?" • online":" • sem sinal")+lugar,x.codigo));
      });

      sel.value = t ? t.codigo : "";
      sel.onchange = () => atribuir(b.id, n, sel.value);
      slot.append(tv, sel);
      slots.appendChild(slot);
    }
    const par = noAr.filter(i => i.parede);
    const mp = document.createElement("div"); mp.className = "mparede";
    mp.textContent=par.length?"Panorâmica · "+par.map(i=>i.titulo).join(", "):"Sem panorama";
    fr.append(tit, slots, mp);
    muro.appendChild(fr);
  });

  const box = $("semLugar");
  box.innerHTML = "";
  const soltas = telas.filter(t => { const b = blocos.find(z => z.id === t.bloco_id); return !b || !t.posicao || t.posicao > gradeDe(b).n; });
  if (soltas.length) box.insertAdjacentHTML("beforeend", `<b style="font-size:13px">TVs sem lugar:</b>`);
  soltas.forEach(t => {
    const c = document.createElement("span"); c.className = "chip-tv";
    c.draggable = true; c.title = "Arraste para uma TV desenhada";
    c.ondragstart = ev => ev.dataTransfer.setData("text/plain", t.codigo);
    c.innerHTML='<span class="bola"></span>';c.firstChild.classList.toggle("on",ligada(t));c.append(t.codigo);
    const x = document.createElement("button"); x.type = "button"; x.title = "Remover"; x.textContent = "✕";
    x.onclick=async()=>{
      if(!confirm("Remover esta TV? O link atual deixará de funcionar.")) return;
      const r=await sb.from("tv_telas").delete().eq("id",t.id);
      if(r.error) return alert(r.error.message);sinalizar();carregarParede();
    };
    c.appendChild(x); box.appendChild(c);
  });
  if (!telas.length) box.innerHTML = `<span class="ajuda">Nenhuma TV conectada ainda. Abra <b>${new URL("./", location.href).href}</b> na TV.</span>`;
}

async function atribuir(id,n,codigo){
  if(codigo) return mover(codigo,id,n);
  const {error}=await sb.from("tv_telas").update({bloco_id:null,posicao:null}).eq("bloco_id",id).eq("posicao",n);
  if(error) alert(error.message);else sinalizar();
  mapaAnterior="";await carregarParede();
}
let movendo=false;
async function mover(codigo,id,n){
  if(movendo) return;
  const a=telas.find(t=>t.codigo===codigo),b=telas.find(t=>t.bloco_id===id && t.posicao===n);
  if(!a || a===b) return;
  movendo=true;
  const destino={bloco_id:id,posicao:n},origem={bloco_id:a.bloco_id,posicao:a.bloco_id?a.posicao:null};
  const mudar=async(t,d)=>{
    const r=await sb.from("tv_telas").update(d).eq("id",t.id).select("id").single();
    if (r.error) throw r.error;
  };
  let livre=false,trocou=false;
  try {
    if(b && a.bloco_id){await mudar(a,{bloco_id:null,posicao:null});livre=true;}
    if(b){await mudar(b,origem);trocou=true;}
    await mudar(a,destino);notificar("Posições enviadas às TVs.");
  } catch(e){
    try{if(trocou) await mudar(b,destino);if(livre) await mudar(a,origem);}catch{}
    alert("A troca não terminou. Confira os códigos em Configurar TVs. "+e.message);
  } finally {
    movendo=false;sinalizar();mapaAnterior="";await carregarParede();
  }
}
let sinalizar=()=>{}, composicao=null, modoAtivo="auto", expiracaoTeste=0, modoOcupado=false;
let janelaAnterior="", mapaAnterior="", carregaSeq=0, pedidoLista=0;
const modoTexto={
  auto:"Alterna as filas com os panoramas. Se só houver panoramas, eles ocupam o bloco o tempo todo.",
  separadas:"Cada TV exibe a própria fila. Os panoramas ficam em espera.",
  espelho:"Todas as TVs repetem a fila da TV 1, no mesmo ponto da apresentação.",
  panorama:"Uma única imagem, vídeo ou página ocupa o bloco inteiro. As filas individuais ficam em espera."
};
const notificar=(t,erro=false)=>msg($("msgControle"),t,erro?"erro":"ok");
const raiz=()=>new URL("./",location.href).href;
const telaEm=n=>telas.find(t=>t.bloco_id===tvCfg.id && t.posicao===n);
const nomePosicao=n=>Filmes.posicao(tvCfg,n);
const ativas=()=>itens.filter(i=>!Filmes.eh(i)&&status(i)==="noar");
const chaveNome=id=>"pfo.admin.chave."+id;
function lerChave(id=tvCfg.id) {
  try {return localStorage.getItem(chaveNome(id));} catch {return null;}
}
function chavePara(id=tvCfg.id) {
  let s=lerChave(id);
  if (!s) {
    if ((id===tvCfg.id && itens.some(i=>i.tipo==="web" && i.url?.startsWith("pfo1."))) || (id!==tvCfg.id && todosItens.some(it=>it.bloco_id===id && it.tipo==="web"))) throw new Error("Importe um link privado deste bloco para acessar os relatórios existentes.");
    s=PFO.gerarChave();localStorage.setItem(chaveNome(id),s);
  }
  return s;
}
function linkDaTV(t) {
  const s=lerChave();
  return raiz()+"?t="+encodeURIComponent(t.codigo)+(s?"#chave="+s:"");
}
async function copiar(s,alvo) {
  try {
    await navigator.clipboard.writeText(s);
    const label=alvo.textContent; alvo.textContent="Copiado";
    setTimeout(()=>alvo.textContent=label,1800);
  } catch { prompt("Copie o link ou atalho com Ctrl + C",s); }
}
function marcarCanal(direto) {
  $("canal").textContent=direto?"Tempo real":"Consulta de reserva";
  $("canal").className="estado"+(direto?" ok":"");
  $("canal").title=direto?"Painel conectado ao canal de atualização.":"O canal em tempo real ainda não conectou. As TVs também consultam o banco.";
}
function ativarPainel() {
  marcarCanal(false);
  sinalizar=PFO.conectar(sb,null,marcarCanal);
}
function abrirAjustes(abrir=true) {
  $("ajustes").hidden=!abrir;
  $("btnAjustes").setAttribute("aria-expanded",String(abrir));
  if (abrir) {carregarParede();$("ajustes").scrollIntoView({block:"start",behavior:"smooth"});}
}
$("btnAjustes").onclick=()=>abrirAjustes($("ajustes").hidden);
$("fecharAjustes").onclick=()=>abrirAjustes(false);
$("verSenha").onclick=()=>{
  const ver=$("senha").type==="password";$("senha").type=ver?"text":"password"; $("verSenha").textContent=ver?"Ocultar":"Mostrar";
};
function painelAtual() {
  if (!tvCfg.id) return;
  const g=grade();
  const link=linkTV()+"&previa=1";
  if ($("previaBloco").getAttribute("src")!==link) $("previaBloco").src=link;
  $("abrirTVs").href=link;
  const moldura=$("molduraPrevia");
  moldura.style.aspectRatio=aspectoParede(); moldura.style.maxWidth=310*aspectoParede()+"px";
  if ($("divisoes").dataset.grade!==tvCfg.grade) {
    $("divisoes").dataset.grade=tvCfg.grade;
    $("divisoes").style.gridTemplateColumns="repeat("+g.c+",1fr)";
    $("divisoes").replaceChildren(...Array.from({length:g.n},()=>document.createElement("i")));
  }
  const ident=telas.filter(t=>t.bloco_id===tvCfg.id);
  expiracaoTeste=Math.max(0,...ident.map(t=>Date.parse(t.identificar_ate)||0));
  rotuloTeste(); sinalPrevia();
  $("btnIdent").disabled=!ident.length;
  $("btnInverter").hidden=g.n!==2;
  $("btnInverter").disabled=movendo || !(telaEm(1)&&telaEm(2));
  const sig=JSON.stringify([tvCfg.id,tvCfg.grade,!!lerChave(),ident.map(t=>[t.codigo,t.posicao,ligada(t)])]);
  if (janelaAnterior!==sig) {
    janelaAnterior=sig;
    const area=$("conectadas");area.replaceChildren();
    area.style.gridTemplateColumns="repeat("+Math.min(2,g.n)+",minmax(0,1fr))";
    for(let n=1;n<=g.n;n++){
      const t=telaEm(n);
      const terminal=document.createElement("div");terminal.className="terminal";
      const nome=document.createElement("button");nome.className="nome";
      const titulo=document.createElement("b");titulo.textContent="TV "+n+" · "+nomePosicao(n);
      const est=document.createElement("span");est.className="estado "+(t&&ligada(t)?"ok":"off");
      est.title="O estado indica comunicação recente com o servidor. Confira o carregamento do relatório na tela.";
      est.textContent=t?(ligada(t)?"Online":"Sem sinal")+" · "+t.codigo:"Sem vínculo";
      nome.append(titulo,est);nome.title="Ver a fila desta TV";
      nome.onclick=()=>focarTV(tvCfg.id,n);
      const acao=botao(t?(lerChave()?"Link privado":"Copiar link"):"Conectar","",()=>t?copiar(linkDaTV(t),acao):$("btnMapa").click());
      acao.setAttribute("aria-label",(t?"Copiar link da TV ":"Conectar TV ")+n);
      terminal.append(nome,acao);area.append(terminal);
    }
  }
  $("orientacao").textContent=ident.length
    ?"Autorize o Power BI e o PI Vision pelo PIN das telas, sem abrir links privados."
    :"Primeiro, vincule os códigos em Configurar TVs.";
  $("btnLiberarForm").disabled=$("btnLiberar").disabled=!ident.some(t=>t.posicao>=1 && t.posicao<=g.n);
  document.querySelectorAll("#escolhas button").forEach(b=>{
    const ativo=b.dataset.modo===modoAtivo;
    b.classList.toggle("sel",ativo); b.setAttribute("aria-pressed",String(ativo));
    b.disabled=modoOcupado;
  });
  const ativos=ativas();
  const temPan=ativos.some(i=>i.parede);
  $("btnParedeAgora").hidden=!temPan || modoAtivo==="panorama";
  const faltam=modoAtivo==="panorama"?!temPan:
    modoAtivo==="separadas"?!ativos.some(i=>!i.parede):
    modoAtivo==="espelho"?!ativos.some(i=>!i.parede && i.telas.includes(1)):!ativos.length;
  $("explicaModo").textContent=modoTexto[modoAtivo]+(faltam?" Sem conteúdo ativo para este modo.":"");
  painelVideoLongo();
}
async function modoNovo(modo) {
  if (modoOcupado || modo===modoAtivo || !tvCfg.id) return;
  const id=tvCfg.id,ativos=ativas();
  const vazio=modo==="panorama"?!ativos.some(i=>i.parede):modo==="separadas"?!ativos.some(i=>!i.parede):
    modo==="espelho"?!ativos.some(i=>!i.parede && i.telas.includes(1)):false;
  if (vazio && ativos.length && !confirm("Não há conteúdo para este modo. As TVs vão mostrar o relógio até você publicar. Continuar?")) return;
  modoOcupado=true; painelAtual();
  try {
    const dados={titulo:"Modo de exibição do bloco",tipo:"montado",ativo:true,parede:false,telas:[],
      layout:{pfo:"exibicao-v3",modo,elementos:[]},data_inicio:hoje(),data_fim:"2099-12-31",duracao_seg:12,ordem:0};
    const r=composicao?await sb.from("tv_informativos").update(dados).eq("id",composicao.id).select("id").single()
      :await sb.from("tv_informativos").insert({...dados,bloco_id:id}).select("id").single();
    if (r.error) throw r.error;
    if (Date.parse(tvCfg.parede_agora_ate)>Date.now()) await sb.from("tv_blocos").update({parede_agora_ate:null}).eq("id",id);
    sinalizar();
    if (tvCfg.id===id) {
      modoAtivo=modo;composicao=r.data;notificar("Modo enviado para as TVs.");
      await carregar();
    }
  }catch(e){notificar("Não foi possível trocar o modo. "+e.message,true);}
  finally{modoOcupado=false;painelAtual();}
}
document.querySelectorAll("#escolhas button").forEach(b=>b.onclick=()=>modoNovo(b.dataset.modo));
$("btnInverter").onclick=async()=>{
  const direita=telaEm(2);
  if (!direita || !telaEm(1)) return;
  $("btnInverter").disabled=true;
  try { await mover(direita.codigo,tvCfg.id,1); }
  finally {painelAtual();}
};
function sinalPrevia(){
  $("previaBloco").contentWindow?.postMessage({tipo:"testePFO",ate:expiracaoTeste},location.origin);
}
$("previaBloco").onload=sinalPrevia;
function rotuloTeste(){
  const seg=Math.ceil((expiracaoTeste-Date.now())/1000);
  $("btnIdent").textContent=seg>0?"Encerrar teste · "+seg+" s":"Testar alinhamento · 30 s";
}
setInterval(rotuloTeste,500);
$("btnIdent").onclick=async()=>{
  const fim=expiracaoTeste>Date.now()?0:Date.now()+30000;
  const ate=fim?new Date(fim).toISOString():null;
  const {error}=await sb.from("tv_telas").update({identificar_ate:ate}).eq("bloco_id",tvCfg.id);
  if (error) return notificar(error.message,true);
  expiracaoTeste=fim;rotuloTeste();sinalPrevia();sinalizar();
  notificar(fim?"Confira se o círculo se completa na emenda das telas. A programação volta sozinha.":"Teste encerrado.");
  carregarParede();
};
$("btnParede").onclick=carregarParede;
$("btnParedeAgora").onclick=async()=>{
  const total=PFO.total(ativas().filter(i=>i.parede));
  if (!total) return notificar("Publique uma imagem panorâmica primeiro.",true);
  const ate=new Date(Date.now()+total).toISOString();
  const {error}=await sb.from("tv_blocos").update({parede_agora_ate:ate}).eq("id",tvCfg.id);
  if (error) return notificar(error.message,true);
  tvCfg.parede_agora_ate=ate;sinalizar();notificar("Panoramas enviados para uma rodada de "+total/1000+" segundos.");
};
async function focarTV(blocoId,n) {
  if (blocoId!==tvCfg.id) await selecionarBloco(blocoId);
  filtroOnde=String(n);montarFiltroOnde();$("filtros").querySelector("[data-f=todos]").click();
  $("buscar").value="";desenharLista();$("filtros").scrollIntoView({behavior:"smooth",block:"center"});
}
async function selecionarBloco(id) {
  itens=[];composicao=null;controleLongo=null;modoAtivo="auto";filtroOnde="";$("buscar").value="";notificar("");
  await carregarConfig(id);limparForm();await carregar();
}
setInterval(()=>{
  if (!$("telaSistema").classList.contains("esconde") && !document.hidden && !$("edicao").open) carregarParede();
},25000);
function abrirEditor(n=null) {
  if (!$("edicao").open) $("edicao").showModal();
  $("edicao").scrollTop=0; $("agenda").open=false;msg($("msgForm"),"");
  if (n) {onde={telas:[n],parede:false};desenharOnde();ajustarAspecto();}
  $("titulo").focus({preventScroll:true});
}
$("btnNovo").onclick=()=>{
  limparFiltro();
  abrirNovo();
};
function limparFiltro(){
  $("buscar").value="";filtro="todos";
  document.querySelectorAll("#filtros button").forEach(b=>b.classList.toggle("sel",b.dataset.f==="todos"));
}
function abrirNovo(){
  limparForm();abrirEditor(Number(filtroOnde)||null);
  if (filtroOnde==="parede" || (!filtroOnde && modoAtivo==="panorama")) {
    onde={telas:[],parede:true};desenharOnde();ajustarAspecto();
  }
}
$("btnCancelar").onclick=()=>$("edicao").close();
$("edicao").onclose=()=>{limparForm();msg($("msgForm"),"");};
$("buscar").oninput=()=>desenharLista();
function mostrarDatas() {
  if ($("inicio").value && $("fim").value)
    $("datasResumo").textContent="Período e duração   ·   "+br($("inicio").value)+" a "+br($("fim").value)+"   ·   "+$("duracao").value+" s";
}
$("form").addEventListener("input",mostrarDatas);
$("form").addEventListener("invalid",e=>{if ($("agenda").contains(e.target)) $("agenda").open=true;},true);
$("form").addEventListener("click",()=>setTimeout(mostrarDatas,0));
for (const [id,alvo] of [["caixaArquivo","arquivo"],["caixaVideo","arqVideo"]]){
  const el=$(id);
  el.onkeydown=e=>{if (e.key==="Enter"||e.key===" ") {e.preventDefault();$(alvo).click();}};
  el.ondragover=e=>{e.preventDefault();el.classList.add("arrastando");};
  el.ondragleave=()=>el.classList.remove("arrastando");
  el.ondrop=e=>{
    e.preventDefault();el.classList.remove("arrastando");
    const file=e.dataTransfer.files[0]; if (!file) return;
    if (!$(alvo).accept.split(",").includes(file.type)) return msg($("msgForm"),"Formato de arquivo incompatível.","erro");
    const dt=new DataTransfer(); dt.items.add(file); $(alvo).files=dt.files; $(alvo).dispatchEvent(new Event("change"));
  };
}
function desenharOnde() {
  const g=grade(),box=$("onde"); box.replaceChildren();
  onde.telas=onde.telas.filter(n=>n<=g.n);
  const todas=Array.from({length:g.n},(_,i)=>i+1);
  function opcao(txt,sel,acao,parede=false) {
    const b=document.createElement("button"); b.type="button";b.textContent=txt;
    b.classList.toggle("sel",sel);b.classList.toggle("parede",parede);
    b.setAttribute("aria-pressed",String(sel));
    b.onclick=()=>{acao();desenharOnde();ajustarAspecto();};box.append(b);
  }
  for (const n of todas) {
    opcao(g.n===2?"TV "+n+" · "+nomePosicao(n):"TV "+n,!onde.parede && onde.telas.includes(n) && (g.n!==2 || onde.telas.length===1),()=>{
      const nova=g.n<=2 || onde.parede?[n]:onde.telas.includes(n)?onde.telas.filter(t=>t!==n):[...onde.telas,n].sort();
      onde={telas:nova,parede:false};
    });
  }
  if(g.n>1){
    opcao(g.n===2?"Nas duas TVs":"Todas as TVs",!onde.parede && onde.telas.length===g.n,()=>onde={telas:todas,parede:false});
    opcao(g.n===2?"Panorâmica · 32:9":"Panorâmica",onde.parede,()=>onde={telas:[],parede:true},true);
  }
  const w=tvCfg.res_w||1920,h=tvCfg.res_h||1080;
  $("ajudaOnde").textContent=onde.parede?"Uma cena dividida entre as telas. Ideal em "+w*g.c+" × "+h*g.r+" px.":onde.telas.length>1?
    "Cada tela recebe o conteúdo inteiro na própria fila. Para manter tudo igual, use Espelhar TV 1.":"O conteúdo ocupa a tela selecionada. Ideal em "+w+" × "+h+" px.";
  $("previa").classList.toggle("panoramica",onde.parede && g.n===2);
  $("dicaPrevia").textContent=onde.parede?"Evite texto e indicadores na emenda das TVs.":"";
  textoArquivo();
}
function permite(i){
  if (modoAtivo==="espelho") return !i.parede && i.telas.includes(1);
  return modoAtivo==="auto" || (modoAtivo==="panorama")===i.parede;
}
function icones(){
  const desenhos=[
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M4 18l6-5 3 3 4-5 4 5"/>',
    '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9l5 3-5 3z"/>',
    '<path d="M5 8V5h14v3M12 5v14m-4 0h8"/>',
    '<rect x="3" y="13" width="4" height="8" rx="1"/><rect x="10" y="8" width="4" height="13" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/>',
    '<path d="M2 12h5l3-9 4 18 3-9h5"/>',
    '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
    '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M11 9v11"/>',
    '<path d="M3 6h11v11H9m-4 0H3V6m11 3h4l4 4v4h-2m-4 0h-2"/><circle cx="7" cy="17" r="2"/><circle cx="18" cy="17" r="2"/>'
  ];
  document.querySelectorAll(".tipos label").forEach((l,i)=>l.insertAdjacentHTML("afterbegin",'<svg aria-hidden="true" viewBox="0 0 24 24">'+desenhos[i]+'</svg>'));
}
icones();

function ajustarAspecto() {
  const a = aspectoAtual();
  $("previa").style.aspectRatio = a;
  $("editor").style.aspectRatio = a;
  if (tipoAtual() === "montado") desenharEditor();
  previa();
}

/* ---------- FORMULÁRIO ---------- */
const tipoAtual = () => document.querySelector("input[name=tipo]:checked").value;
const ehTrizy=it=>it.tipo==="montado" && it.layout?.pfo==="trizy-v1";

document.querySelectorAll("input[name=tipo]").forEach(r => r.addEventListener("change", () => {
  const t = tipoAtual(); configurarWeb();
  $("blocoImagem").classList.toggle("esconde", t !== "imagem");
  $("avisoOriginal").hidden=t!=="imagem";
  $("blocoVideo").classList.toggle("esconde", t !== "video");
  $("blocoTexto").classList.toggle("esconde", t !== "texto");
  $("blocoTrizy").classList.toggle("esconde", t !== "trizy");
  if(t==="trizy" && !editando){
    if(!$("titulo").value.trim()) $("titulo").value="Trizy · Fila de caminhões";
    if(+$("duracao").value<30) $("duracao").value=60;
  } else if(!editando && $("titulo").value==="Trizy · Fila de caminhões") $("titulo").value="";
  $("blocoWeb").classList.toggle("esconde", t !== "web");
  $("btnLiberarForm").hidden=t!=="web";
  $("blocoMontar").classList.toggle("esconde", t !== "montado");
  $("previa").classList.toggle("esconde", t === "montado");
  $("rotuloPrevia").classList.toggle("esconde", t === "montado");
  document.querySelector(".grade").classList.toggle("largo", t === "montado");
  if (t === "web" && +$("duracao").value < 30) $("duracao").value = 60;
  if (t === "texto" && +$("duracao").value < 15) $("duracao").value = 15;
  if (t === "montado") {
    requestAnimationFrame(() => {
      if (tipoAtual()!=="montado") return;
      document.querySelectorAll(".mini-cx").forEach(c => TVRender.fonte(c));
      if (!lay.elementos.length) aplicarModelo("Imagem à esquerda", true); else desenharEditor();
    });
  }
  previa(); mostrarDatas();
}));

CORES.forEach(c => {
  const b = document.createElement("button");
  b.type = "button"; b.style.background = c; b.dataset.cor = c;
  b.onclick = () => { corSel = c; marcarCor(); previa(); };
  $("cores").appendChild(b);
});
function marcarCor() { document.querySelectorAll("#cores button").forEach(b => b.classList.toggle("sel", b.dataset.cor === corSel)); }

document.querySelectorAll(".atalhos button").forEach(b => b.onclick = () => {
  if (!$("inicio").value) $("inicio").value = hoje();
  $("fim").value = somaDias($("inicio").value, +b.dataset.dias);
});

function textoArquivo() {
  const box=$("caixaArquivo");
  if(arquivoNovo){
    const nome=document.createElement("b"), info=document.createElement("small");
    nome.textContent=arquivoNovo.name;
    info.textContent="Arquivo original · Clique para trocar";
    box.replaceChildren(nome,info);
  } else {
    box.innerHTML=editando?.imagem_path && editando.tipo==="imagem"?
      "Imagem atual mantida<br><small>Clique para substituir pelo arquivo original</small>":
      "<b>Clique ou solte a imagem aqui</b><small>Até 50 MB · Sem redução de qualidade</small>";
  }
}
const medidas=(w,h)=>w+" × "+h+" px";
function mostrarQualidade(box,img,file,e){
  if(!box || !img?.naturalWidth)return;
  const w=img.naturalWidth,h=img.naturalHeight;
  const alvo=ImagensTV.alvo(tvCfg,onde.parede,e);
  const {ampliar,faixas}=ImagensTV.analisar(w,h,alvo,e?(e.fit||"cover"):"contain");
  const titulo=document.createElement("b");
  const tamanho=file && (file.size<1048576 ? Math.max(1,Math.round(file.size/1024))+" KB" :
    (file.size/1048576).toLocaleString("pt-BR",{maximumFractionDigits:1})+" MB");
  titulo.textContent=medidas(w,h)+(file?" · "+tamanho:" · Imagem salva");
  const dicas=[];
  if(ampliar)dicas.push("A imagem será ampliada em "+ampliar+"% e pode perder nitidez.");
  if(faixas)dicas.push("Haverá faixas "+faixas+".");
  if(dicas.length)dicas.push("Para preencher "+(e?"este espaço":onde.parede?"o bloco":"a tela")+", exporte em "+medidas(alvo.w,alvo.h)+".");
  else dicas.push("Resolução suficiente para "+(e?"este espaço.":onde.parede?"o panorama.":"cada TV."));
  box.hidden=false;box.classList.toggle("aviso",!!(ampliar||faixas));
  box.replaceChildren(titulo,document.createTextNode(dicas.join(" ")));
}
// O controle de leitura descarta respostas antigas ao trocar o arquivo ou fechar o editor.
let leitura=0;
const urlsEditor=new Set();
async function lerImagem(file,pronta){
  const id=++leitura;
  let src;
  $("btnSalvar").disabled=true;
  msg($("msgForm"),"Conferindo a imagem…");
  try{
    const {blob}=await ImagensTV.original(file);
    if(id!==leitura)return;
    src=URL.createObjectURL(blob);
    const im=new Image();
    im.src=src;
    try{await im.decode();}catch{throw Error("Não foi possível abrir a imagem. Confira o arquivo e tente novamente.");}
    if(id!==leitura)return;
    msg($("msgForm"),"");
    if(pronta(im,src))urlsEditor.add(src);
  }catch(e){
    if(id===leitura)msg($("msgForm"),e.message,"erro");
  }finally{
    if(src && !urlsEditor.has(src))URL.revokeObjectURL(src);
    if(id===leitura)$("btnSalvar").disabled=false;
  }
}
$("caixaArquivo").onclick=()=>$("arquivo").click();
$("arquivo").addEventListener("change",()=>{
  const f=$("arquivo").files[0];
  if(!f)return;
  $("arquivo").value="";
  lerImagem(f,()=>{
    arquivoNovo=f;
    textoArquivo();
    if(!$("titulo").value)$("titulo").value=f.name.replace(/\.[^.]+$/,"").replace(/[-_]+/g," ").slice(0,120);
    if(tipoAtual()==="imagem")previa();
  });
});
$("verOriginal").onclick=()=>{
  const i=$("previa").querySelector("img");
  if(!i?.naturalWidth)return;
  $("tituloOriginal").textContent="100% · "+medidas(i.naturalWidth,i.naturalHeight);
  $("fotoOriginal").src=i.src;
  $("janelaOriginal").showModal();
  $("areaOriginal").scrollTo(0,0);
};
$("fecharOriginal").onclick=()=>$("janelaOriginal").close();
$("janelaOriginal").onclose=()=>$("fotoOriginal").removeAttribute("src");

$("caixaVideo").onclick = () => $("arqVideo").click();
$("arqVideo").addEventListener("change", () => {
  const f = $("arqVideo").files[0];
  if (!f) return;
  if (f.size > 50 * 1024 * 1024) return msg($("msgForm"), "O envio público aceita até 50 MB. Para um vídeo grande, use Vídeo pelo OneDrive no perfil do titular.", "erro");
  videoNovo = f;
  $("caixaVideo").textContent = "✔ " + f.name + " (clique para trocar)";
  if (!$("titulo").value) $("titulo").value = f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
  const v = document.createElement("video");
  v.preload = "metadata";
  v.onloadedmetadata = () => {
    if (isFinite(v.duration)) $("duracao").value = Math.min(300, Math.max(3, Math.ceil(v.duration)));
    mostrarDatas(); URL.revokeObjectURL(v.src);
    if (!v.videoWidth) msg($("msgForm"), "⚠ Este vídeo não abre no navegador (formato). Converta para MP4 H.264 antes de enviar.", "erro");
  };
  v.onerror = () => msg($("msgForm"), "⚠ Este vídeo não abre no navegador (formato). Converta para MP4 H.264 antes de enviar.", "erro");
  v.src = URL.createObjectURL(f);
  previa();
});

["titulo", "texto"].forEach(id => $(id).addEventListener("input", () => {if(tipoAtual()==="texto")previa();}));
let tempoUrl=null,arquivoPrevia=null;
$("url").addEventListener("input", () => { clearTimeout(tempoUrl); tempoUrl = setTimeout(previa, 800); });

function previa() {
  const box = $("previa"), t = tipoAtual();
  if(arquivoPrevia){URL.revokeObjectURL(arquivoPrevia);arquivoPrevia=null;}
  $("qualidade").hidden=$("verOriginal").hidden=true;
  box.innerHTML = ""; box.style.background = "#050b10";
  if (t === "imagem") {
    let src = arquivoNovo ? (arquivoPrevia=URL.createObjectURL(arquivoNovo)) : (editando?.tipo === "imagem" && editando.imagem_path ? urlImg(editando.imagem_path) : null);
    if (!src) { box.innerHTML = '<div class="vazio">Escolha uma imagem</div>'; return; }
    const i=document.createElement("img");
    i.alt="Prévia da imagem";
    i.onload=()=>{
      if(i.parentNode!==box)return;
      mostrarQualidade($("qualidade"),i,arquivoNovo);
      $("verOriginal").hidden=false;
    };
    i.onerror=()=>{
      if(i.parentNode===box)box.innerHTML='<div class="vazio">Não foi possível abrir esta imagem. Selecione o arquivo original.</div>';
    };
    box.append(i);i.src=src;
  } else if (t === "video") {
    let src = videoNovo ? (arquivoPrevia=URL.createObjectURL(videoNovo)) : (editando?.tipo === "video" && editando.imagem_path ? urlImg(editando.imagem_path) : null);
    if (!src) { box.innerHTML = '<div class="vazio">Escolha um vídeo</div>'; return; }
    const v = document.createElement("video"); v.src = src; v.muted = true; v.autoplay = true; v.loop = true; box.appendChild(v);
  } else if(t==="trizy"){
    const f=document.createElement("iframe");
    f.src="trizy-onedrive.html?demo=1&v=6";f.title="Fila da Trizy com dados fictícios";box.appendChild(f);
  } else if (t === "web") {
    const hint=document.createElement("div");hint.className="vazio";
    hint.textContent=$("url").value.trim()?"Clique em Testar na prévia para conferir o acesso.":"Cole o endereço do painel ou relatório.";
    box.append(hint);

  } else if (t === "texto") {
    box.style.background = corSel;
    const d = document.createElement("div"); d.className = "txt";
    const h = document.createElement("h3"); h.textContent = $("titulo").value || "Título do aviso";
    const p = document.createElement("p"); p.textContent = $("texto").value || "Sua mensagem aparece aqui.";
    d.append(h, p); box.appendChild(d);
  }
}

// A mídia permanece no formato original em todos os destinos, inclusive no editor.
const nomeNovo = ext => `${hoje()}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
async function subir(file) {
  const { blob, ext, tipo: mime } = await ImagensTV.original(file);
  const novo = nomeNovo(ext);
  const { error } = await sb.storage.from(cfg.bucket).upload(novo, blob, { contentType: mime, cacheControl: "31536000" });
  if (error) throw error;
  return novo;
}
async function subirVideo(file) {
  const ext = (file.name.split(".").pop() || "mp4").toLowerCase();
  const novo = nomeNovo(ext);
  const { error } = await sb.storage.from(cfg.bucket).upload(novo, file, { contentType: file.type || "video/mp4", cacheControl: "31536000" });
  if (error) throw error;
  return novo;
}

$("form").addEventListener("submit", async e => {
  e.preventDefault();
  if($("btnSalvar").disabled)return;
  const tipo = tipoAtual();
  const titulo = $("titulo").value.trim();
  const inicio = $("inicio").value, fim = $("fim").value;
  let url;
  const erro = t => msg($("msgForm"), t, "erro");

  if (!titulo) return erro("Coloque um título.");
  if (/https?:\/\//i.test(titulo)) return erro("Dê um nome ao item sem incluir o endereço no título público.");
  if (!onde.parede && !onde.telas.length) return erro("Escolha em qual TV vai passar.");
  if (fim < inicio) return erro("A data de saída não pode ser antes do início.");
  if (tipo==="web" && $("titulo").value.includes("reportId=")) return erro("Use um título sem identificadores internos.");
  if (tipo === "imagem" && !arquivoNovo && !(editando?.tipo === "imagem" && editando.imagem_path)) return erro("Escolha uma imagem.");
  if (tipo === "video" && !videoNovo && !(editando?.tipo === "video" && editando.imagem_path)) return erro("Escolha um vídeo.");
  if (tipo === "texto" && !$("texto").value.trim()) return erro("Escreva a mensagem.");
  if(tipo==="web"){try{url=urlPronta();}catch(err){return erro(err.message);}}
  if (tipo === "montado" && !lay.elementos.length) return erro("A tela está vazia. Adicione uma imagem ou texto.");
  if (tipo === "montado" && lay.elementos.some(x => x.t === "img" && !x.path && !x._file))
    return erro("Tem imagem sem arquivo na tela: clique nela e escolha a imagem (ou exclua).");

  if(!permite(onde) && !confirm("O modo atual não exibe este destino. Salvar na fila para quando você mudar o modo?")) return;
  $("btnSalvar").disabled=true;$("btnCancelar").disabled=true;
  $("edicao").oncancel=ev=>ev.preventDefault();
  $("form").inert=true;
  try {
    let caminho = null;
    if (tipo === "imagem") {
      caminho = editando?.tipo === "imagem" ? editando.imagem_path : null;
      if (arquivoNovo) { msg($("msgForm"), "Enviando a imagem original…"); caminho = await subir(arquivoNovo); }
    }
    if (tipo === "video") {
      caminho = editando?.tipo === "video" ? editando.imagem_path : null;
      if (videoNovo) { msg($("msgForm"), "Enviando vídeo... (pode demorar)"); caminho = await subirVideo(videoNovo); }
    }
    let layoutFinal = null;
    if(tipo==="trizy") layoutFinal={pfo:"trizy-v1",aspecto:aspectoAtual(),elementos:[]};
    if (tipo === "montado") {
      for (const x of lay.elementos) {
        if (x.t === "img" && x._file) { msg($("msgForm"), "Enviando imagens..."); x.path = await subir(x._file); delete x._file; }
      }
      lay.aspecto = aspectoAtual();
      layoutFinal = JSON.parse(JSON.stringify(lay, (k, v) => k.startsWith("_") ? undefined : v));
    }
    if(tipo==="web"){
      layoutFinal={app:appAtual(),kiosk:$("kiosk").checked};
      url=await PFO.cifrar(chavePara(),url);
    }
    const dados = {
      titulo, tipo:tipo==="trizy"?"montado":tipo,
      imagem_path: caminho,
      texto: tipo === "texto" ? $("texto").value.trim() : null,
      cor: tipo === "montado" ? lay.bg : corSel,
      layout: layoutFinal,
      url: tipo === "web" ? url : null,
      recarregar_min: tipo==="web"?Math.max(0, +$("recarregar").value || 0):0,
      telas: onde.parede ? [] : onde.telas,
      parede: onde.parede,
      duracao_seg: Math.min(300, Math.max(3, +$("duracao").value || 12)),
      data_inicio: inicio, data_fim: fim,
      ordem: +$("ordem").value || 0
    };

    msg($("msgForm"), "Salvando...");
    const r = editando
      ? await sb.from("tv_informativos").update(dados).eq("id", editando.id)
      : await sb.from("tv_informativos").insert({...dados,bloco_id:tvCfg.id,ativo:true});
    if(r.error) throw r.error;
    sinalizar();
    const antes=editando?arquivosDe(editando):[];
    const depois=[caminho,...TVRender.imagens(layoutFinal)].filter(Boolean);
    const st=status({...dados,ativo:editando?editando.ativo:true});
    const recado=st!=="noar"?"Salvo. Situação atual · "+NOMES[st]:!permite(dados)?"Salvo na fila. Troque o modo de exibição para visualizar.":tipo==="web"?
      "Relatório salvo. Se alguma tela mostrar Relatório protegido, clique em Liberar TVs.":tipo==="trizy"?
      "Fila salva. Verifique a conexão com o robô no perfil das TVs.":"Conteúdo enviado para as TVs.";
    $("edicao").close();notificar(recado);
    $("msgControle").scrollIntoView({block:"nearest",behavior:"smooth"});
    filtroOnde="";limparFiltro();montarFiltroOnde();carregar();
    apagarArquivos(antes.filter(x=>!depois.includes(x)),[]).catch(()=>{});
  }catch(err){msg($("msgForm"),"Erro ao salvar. "+err.message,"erro");}
  finally{
    $("form").inert=false;$("btnSalvar").disabled=false;$("btnCancelar").disabled=false;$("edicao").oncancel=null;
  }
});

function limparForm() {
  leitura++;$("btnSalvar").disabled=false;
  for(const url of urlsEditor)URL.revokeObjectURL(url);
  urlsEditor.clear();
  $("editor").replaceChildren();$("props").replaceChildren();
  editando = null; arquivoNovo = null; videoNovo = null;
  lay = novoLayout(); sel = null;
  onde = { telas: [1], parede: false };
  $("form").reset();
  document.querySelector("input[name=tipo][value=imagem]").checked = true;
  $("duracao").value = 12; $("ordem").value = 0; $("recarregar").value = 15;
  $("inicio").value = hoje(); $("fim").value = somaDias(hoje(), 6);
  corSel = CORES[0]; marcarCor();
  $("caixaVideo").textContent = "Clique ou solte o vídeo aqui";
  $("tituloForm").textContent = "Novo conteúdo";
  $("btnSalvar").textContent = "Publicar";
  mostrarDatas();
  desenharOnde();
  document.querySelector("input[name=tipo]").dispatchEvent(new Event("change"));
  ajustarAspecto();
}

async function editar(it) {
  limparForm();
  abrirEditor();editando=it;
  onde = { telas: (it.telas && it.telas.length ? it.telas : [1]).slice(), parede: !!it.parede };
  const tipo=ehTrizy(it)?"trizy":it.tipo;
  if (tipo === "montado") lay = JSON.parse(JSON.stringify(it.layout || novoLayout()));
  const app=it.layout?.app || (/powerbi/i.test(it.url)?"bi":/pivision/i.test(it.url)?"pi":"site");
  const radio=[...document.querySelectorAll("input[name=tipo]")].find(r=>r.value===tipo && (tipo!=="web" || r.dataset.app===app));
  radio.checked=true;
  $("kiosk").checked=it.layout?.kiosk!==false;
  $("titulo").value = it.titulo;
  $("texto").value = it.texto || "";
  if(it.tipo==="web"){
    try{ $("url").value=it.url?.startsWith("pfo1.")?await PFO.decifrar(lerChave(),it.url):it.url||""; }
    catch{msg($("msgForm"),"Abra Recuperar acesso com link privado para importar a chave do bloco.","erro");}
  }
  $("recarregar").value = it.recarregar_min ?? 15;
  corSel = it.cor || CORES[0]; marcarCor();
  $("inicio").value = it.data_inicio; $("fim").value = it.data_fim;
  if (it.tipo === "video") $("caixaVideo").textContent = "Vídeo atual mantido (clique para trocar)";
  $("tituloForm").textContent = "Editando";
  $("btnSalvar").textContent = "Salvar alterações";
  $("btnCancelar").classList.remove("esconde");
  desenharOnde();
  document.querySelector("input[name=tipo]").dispatchEvent(new Event("change"));
  $("duracao").value = it.duracao_seg; $("ordem").value = it.ordem;
  ajustarAspecto();
  mostrarDatas();
}

/* ---------- LISTA ---------- */
async function carregar(){
  if(!tvCfg.id) return;
  const pedido=++pedidoLista,id=tvCfg.id;
  const {data,error}=await sb.from("tv_informativos").select("*").eq("bloco_id",id)
    .order("ativo",{ascending:false}).order("ordem").order("criado_em",{ascending:false});
  if(pedido!==pedidoLista || tvCfg.id!==id) return;
  if(error){$("lista").textContent="Erro ao carregar. "+error.message;return;}
  composicao=data.filter(PFO.controle).sort((a,b)=>Date.parse(b.atualizado_em)-Date.parse(a.atualizado_em))[0]||null;
  controleLongo=VideoLongo.controle(data,hoje());
  modoAtivo=PFO.modo(data);itens=data.filter(i=>!PFO.controle(i) && !AcessoTV.ehPedido(i) && !VideoLongo.eh(i));
  if(itens.some(i=>i.tipo==="web" && !i.url?.startsWith("pfo1.") && status(i)==="noar"))
    notificar("Há um link antigo sem proteção. Edite o item e salve novamente para cifrar o endereço.",true);
  desenharLista();painelAtual();await carregarParede();
}

$("btnAtualizar").onclick = carregar;

document.querySelectorAll("#filtros button").forEach(b => b.onclick = () => {
  filtro = b.dataset.f;
  document.querySelectorAll("#filtros button").forEach(x => x.classList.toggle("sel", x === b));
  desenharLista();
});
function montarFiltroOnde() {
  const g = grade();
  $("filtroOnde").innerHTML = `<option value="">Todas as TVs</option>` +
    Array.from({ length: g.n }, (_, i) => `<option value="${i + 1}">TV ${i + 1}</option>`).join("") +
    (g.n > 1 ? `<option value="parede">Panorâmica</option>` : "");
  $("filtroOnde").value = filtroOnde;
}
$("filtroOnde").onchange = () => { filtroOnde = $("filtroOnde").value; desenharLista(); };

function desenharLista() {
  const box = $("lista");
  box.innerHTML = "";
  const normalizar=t=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const q=normalizar($("buscar").value.trim());
  const vis = itens.filter(it => normalizar(it.titulo).includes(q) && (filtro === "todos" || status(it) === filtro) &&
    (!filtroOnde || (filtroOnde === "parede" ? it.parede : !it.parede && (it.telas || []).includes(+filtroOnde))));
  if (!vis.length) { box.innerHTML = '<div class="vazio-lista">Nenhum conteúdo nesta seleção.</div>'; return; }

  vis.forEach(it => {
    const st = status(it);
    const linha = document.createElement("div"); linha.className = "item";
    const mini = document.createElement("div"); mini.className = "mini";
    const local=Filmes.eh(it);
    if(local){
      mini.style.background="#17295f";const t=document.createElement("div");t.className="t";t.textContent="OneDrive";mini.append(t);
    }else if(ehTrizy(it)) {
      mini.style.background="#0b3448";
      const t=document.createElement("div"); t.className="t";t.textContent="Trizy";mini.append(t);
    } else if (it.tipo === "montado") {
      const cx = document.createElement("div");
      const asp = (it.layout && it.layout.aspecto) || 16 / 9;
      cx.style.cssText = `position:absolute;left:0;width:100%;top:50%;transform:translateY(-50%);aspect-ratio:${asp}`;
      TVRender.montar(cx, it.layout, urlImg); mini.appendChild(cx);
      requestAnimationFrame(() => TVRender.fonte(cx));
    } else if (it.tipo === "imagem" && it.imagem_path) {
      const i = document.createElement("img"); i.src = urlImg(it.imagem_path); i.loading = "lazy"; mini.appendChild(i);
    } else if (it.tipo === "video" && it.imagem_path) {
      const v = document.createElement("video"); v.src = urlImg(it.imagem_path) + "#t=1"; v.muted = true; v.preload = "metadata"; mini.appendChild(v);
    } else if (it.tipo === "web") {
      mini.style.background = "#1f2937"; const t = document.createElement("div"); t.className = "t"; t.textContent = tipoWeb(it.url,it.layout?.app); mini.appendChild(t);
    } else {
      mini.style.background = it.cor; const t = document.createElement("div"); t.className = "t"; t.textContent = it.titulo; mini.appendChild(t);
    }

    const info = document.createElement("div");
    const h = document.createElement("h4"); h.textContent = it.titulo;
    const meta = document.createElement("div"); meta.className = "meta";
    const ondeTxt = it.parede ? `<span class="chip parede">Panorâmica</span>` : (it.telas || []).map(n => `<span class="chip">TV ${n}</span>`).join("");
    meta.innerHTML = `<span class="selo ${st}">${NOMES[st]}</span>${ondeTxt}
      <span>${br(it.data_inicio)} → ${br(it.data_fim)}</span><span>${local?Filmes.tempo(it.layout.segundos):it.duracao_seg+"s"}</span><span>#${it.ordem}</span>`;
    info.append(h, meta);
    if(local){
      const aviso=document.createElement("p");aviso.className="ajuda";
      aviso.textContent="OneDrive · "+Filmes.tamanho(it.layout.bytes)+" · "+it.layout.largura+" × "+it.layout.altura+" · "+it.layout.arquivo+" · validar no PC das TVs";
      aviso.style.overflowWrap="anywhere";info.append(aviso);
      if(st==="noar")meta.querySelector(".selo").textContent="Programado";
    }

    const bt = document.createElement("div"); bt.className = "botoes";
    if(local&&!donoVideo){linha.append(mini,info,bt);box.append(linha);return}
    if(st==="noar") bt.append(botao("Exibir agora","primario",()=>exibirAgora(it)));
    if(st==="vencido") bt.append(botao("Renovar 7 dias","",()=>renovarItem(it)));
    bt.append(botao("Editar","",()=>local?window.abrirFilme(it):editar(it)),botao(it.ativo?"Pausar":"Ativar","",()=>alternar(it)));
    const mais=document.createElement("details");mais.innerHTML='<summary class="btn peq" aria-label="Mais opções">•••</summary>';
    const menu=document.createElement("div");menu.className="menuItem";
    if(!local&&blocos.length>1) menu.append(botao("Copiar para bloco","",()=>copiarPara(it)));
    menu.append(botao("Excluir","perigo",()=>excluir(it)));mais.append(menu);bt.append(mais);
    linha.append(mini,info,bt);box.append(linha);
  });
}
async function exibirAgora(it){
  if(!Filmes.eh(it)&&!permite(it)){
    if(!confirm("O destino está fora do modo atual. Mudar para Automático e exibir agora?")) return;
    await modoNovo("auto");if(!permite(it)) return;
  }
  const r=await sb.from("tv_informativos").update({ativo:true}).eq("id",it.id).select("id").single();
  if(r.error) return notificar(r.error.message,true);
  sinalizar();notificar("Exibição solicitada. O arquivo pode levar alguns instantes para abrir.");carregar();
}
async function renovarItem(it){
  if (it.tipo==="web" && !it.url?.startsWith("pfo1.")) return notificar("Use Editar para proteger o endereço antigo e renovar o período.",true);
  if(!confirm("Reativar este conteúdo a partir de hoje por sete dias?")) return;
  const r=await sb.from("tv_informativos").update({ativo:true,data_inicio:hoje(),data_fim:somaDias(hoje(),6)}).eq("id",it.id);
  if(r.error) return notificar(r.error.message,true);
  sinalizar();carregar();
}

function botao(txt, cls, fn) { const b = document.createElement("button"); b.className = "btn peq " + cls; b.textContent = txt; b.onclick = fn; return b; }

const arquivosDe = it => [it.imagem_path, ...TVRender.imagens(it.layout)].filter(Boolean);

// só apaga do armazenamento o que nenhum outro conteúdo (de nenhum bloco) usa
async function apagarArquivos(caminhos, idsSaindo) {
  if (!caminhos.length) return;
  const {data,error,count}=await sb.from("tv_informativos").select("id,imagem_path,layout",{count:"exact"});
  if(error || !data || data.length!==count) return;
  const usados = new Set((data || []).filter(i => !idsSaindo.includes(i.id)).flatMap(arquivosDe));
  const lixo = [...new Set(caminhos)].filter(c => !usados.has(c));
  if (lixo.length) await sb.storage.from(cfg.bucket).remove(lixo);
}

async function copiarPara(it) {
  const outros = blocos.filter(b => b.id !== tvCfg.id);
  if (!outros.length) return alert("Crie outro bloco primeiro (botão + Novo bloco).");
  const op = prompt("Copiar para qual bloco? Digite o número:\n" + outros.map((b, i) => `${i + 1} — ${b.nome}`).join("\n"), "1");
  const destino = outros[(+op || 0) - 1];
  if (!destino) return;
  const { id, criado_em, atualizado_em, ...resto } = it;
  delete resto.criado_por;
  if(it.tipo==="web"){
    try{
      const url=it.url.startsWith("pfo1.")?await PFO.decifrar(lerChave(),it.url):it.url;
      resto.url=await PFO.cifrar(chavePara(destino.id),PFO.endereco(url));
    }catch{return alert("Confira as chaves privadas dos dois blocos.");}
  }
  const { error } = await sb.from("tv_informativos").insert({ ...resto, bloco_id: destino.id });
  if (error) return alert("Erro: " + error.message);
  sinalizar();alert(`✔ Copiado para "${destino.nome}".`);
}

async function alternar(it) {
  if (!it.ativo && it.tipo==="web" && !it.url?.startsWith("pfo1.")) return notificar("Use Editar e salve o link protegido antes de ativar o item.",true);
  const { error } = await sb.from("tv_informativos").update({ ativo: !it.ativo }).eq("id", it.id);
  if (error) return alert("Erro: " + error.message);
  sinalizar();carregar();
}
async function excluir(it) {
  if (!confirm(Filmes.eh(it)?"Remover o vídeo da programação? O arquivo no OneDrive será mantido.":`Excluir "${it.titulo}"? Sai das TVs na hora.`)) return;
  const { error } = await sb.from("tv_informativos").delete().eq("id", it.id);
  if (error) return alert("Erro: " + error.message);
  sinalizar();await apagarArquivos(arquivosDe(it), [it.id]);
  if (editando?.id === it.id) limparForm();
  carregar();
}

/* ---------- MONTAR TELA (editor) ---------- */
function novoLayout() { return { bg: CORES[0], elementos: [] }; }
const limita = (v, a, b) => Math.min(b, Math.max(a, v));
const meio = v => Math.round(v * 2) / 2;

const eImg = (x, y, w, h, fit = "cover") => ({ t: "img", x, y, w, h, fit, raio: 0 });
const eTit = (x, y, w, h, t, alinha = "left") => ({ t: "txt", papel: "titulo", texto: t || "Título do aviso", x, y, w, h, tam: 7, negrito: true, cor: "#ffffff", alinha });
const eTxt = (x, y, w, h, alinha = "left") => ({ t: "txt", papel: "texto", texto: "Escreva aqui a mensagem do informativo.", x, y, w, h, tam: 3.6, cor: "#ffffff", alinha, valinha: "flex-start" });
const eSelo = (x, y, w, t) => ({ t: "txt", papel: "selo", texto: t, x, y, w, h: 7, tam: 2.8, negrito: true, cor: "#ffffff", fundo: "rgba(0,0,0,0.3)", alinha: "center" });

const MODELOS = {
  "Imagem à esquerda": t => [eImg(3, 6, 52, 88), eSelo(59, 12, 26, "COMUNICADO"), eTit(59, 22, 38, 34, t), eTxt(59, 58, 38, 34)],
  "Imagem à direita": t => [eImg(45, 6, 52, 88), eSelo(4, 12, 26, "COMUNICADO"), eTit(4, 22, 38, 34, t), eTxt(4, 58, 38, 34)],
  "Imagem de fundo": t => [eImg(0, 0, 100, 100), { t: "txt", texto: "", x: 0, y: 60, w: 100, h: 40, fundo: "rgba(0,0,0,0.55)" },
    { ...eTit(5, 63, 90, 17, t), tam: 6.5 }, { ...eTxt(5, 81, 90, 16), tam: 3.4 }],
  "Imagem em cima": t => [eImg(20, 4, 60, 56, "contain"), { ...eTit(5, 62, 90, 16, t, "center"), tam: 6.5 }, { ...eTxt(10, 79, 80, 18, "center"), tam: 3.4 }],
  "Título grande": t => [eSelo(40, 16, 20, "AVISO"), { ...eTit(6, 27, 88, 30, t, "center"), tam: 10 }, { ...eTxt(12, 60, 76, 28, "center"), tam: 4.2 }]
};

Object.keys(MODELOS).forEach(nome => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "modelo";
  const cx = document.createElement("div"); cx.className = "mini-cx";
  TVRender.montar(cx, { bg: CORES[0], elementos: MODELOS[nome]("Título") }, urlImg, { editor: true });
  b.append(cx, document.createTextNode(nome));
  b.onclick = () => aplicarModelo(nome);
  $("modelos").appendChild(b);
});

function aplicarModelo(nome, semPerguntar) {
  const imgs = lay.elementos.filter(e => e.t === "img" && (e.path || e._file));
  const textos = {};
  lay.elementos.forEach(e => { if (e.t === "txt" && e.papel && e.texto && !textos[e.papel]) textos[e.papel] = e.texto; });
  if (!semPerguntar && lay.elementos.length && !confirm("Trocar o modelo? As imagens e textos que você já colocou serão reaproveitados.")) return;
  const novos = MODELOS[nome]($("titulo").value.trim());
  let k = 0;
  novos.forEach(e => {
    if (e.t === "img" && imgs[k]) { const a = imgs[k++]; e.path = a.path; e._file = a._file; e._src = a._src; }
    if (e.t === "txt" && e.papel && textos[e.papel]) e.texto = textos[e.papel];
  });
  lay.elementos = novos; sel = null;
  desenharEditor();
}

function prepararNo(no, i) {
  no.dataset.i = i;
  if (i === sel) no.classList.add("sel");
  no.addEventListener("pointerdown", ev => arrastar(ev, i, "mover"));
  no.addEventListener("dblclick", () => {
    if (lay.elementos[i].t === "img") escolherImagem(i);
    else $("pTexto") && $("pTexto").focus();
  });
  const a = document.createElement("div");
  a.className = "alca";
  a.addEventListener("pointerdown", ev => arrastar(ev, i, "tamanho"));
  no.appendChild(a);
}

function desenharEditor() {
  const ed = $("editor");
  ed.style.aspectRatio = aspectoAtual();
  TVRender.montar(ed, lay, urlImg, { editor: true });
  TVRender.fonte(ed);
  ed.querySelectorAll(".tv-el").forEach(no => prepararNo(no, +no.dataset.i));
  // linhas mostrando onde termina cada TV (modo parede)
  const g = grade();
  if (onde.parede && g.n > 1) {
    for (let c = 1; c < g.c; c++) { const d = document.createElement("div"); d.className = "divisa"; d.style.left = (c / g.c * 100) + "%"; ed.appendChild(d); }
    for (let r = 1; r < g.r; r++) { const d = document.createElement("div"); d.className = "divisa h"; d.style.top = (r / g.r * 100) + "%"; ed.appendChild(d); }
    $("ajudaEditor").textContent = "As linhas tracejadas mostram onde termina cada TV — evite deixar texto em cima delas.";
  } else $("ajudaEditor").textContent = "";
  marcarCorFundo();
  painel();
}

function atualizarNo(i) {
  const ed = $("editor");
  const velho = ed.querySelector(`.tv-el[data-i="${i}"]`);
  const novo = TVRender.elemento(lay.elementos[i], urlImg, { editor: true });
  if (!velho || !novo) return desenharEditor();
  prepararNo(novo, i);
  velho.replaceWith(novo);
  qualidadeElemento();
}
function qualidadeElemento(){
  const e=lay.elementos[sel], box=$("qualidadeElemento");
  if(e?.t!=="img" || !box)return;
  const foto=$("editor").querySelector('.tv-el[data-i="'+sel+'"] img');
  if(!foto)return;
  const conferir=()=>{if(foto.isConnected && box.isConnected)mostrarQualidade(box,foto,e._file,e);};
  if(foto.complete)conferir();else foto.addEventListener("load",conferir,{once:true});
}
function marcarSel() { document.querySelectorAll("#editor .tv-el").forEach(d => d.classList.toggle("sel", +d.dataset.i === sel)); }
$("editor").addEventListener("pointerdown", ev => { if (ev.target === $("editor")) { sel = null; marcarSel(); painel(); } });

function arrastar(ev, i, modo) {
  ev.preventDefault(); ev.stopPropagation();
  if (sel !== i) { sel = i; marcarSel(); painel(); }
  const ed = $("editor"), r = ed.getBoundingClientRect(), e = lay.elementos[i];
  const ini = { x: ev.clientX, y: ev.clientY, ex: e.x, ey: e.y, ew: e.w, eh: e.h };
  const no = ed.querySelector(`.tv-el[data-i="${i}"]`);
  const mover = m => {
    const dx = (m.clientX - ini.x) / r.width * 100, dy = (m.clientY - ini.y) / r.height * 100;
    if (modo === "mover") { e.x = meio(limita(ini.ex + dx, 0, 100 - e.w)); e.y = meio(limita(ini.ey + dy, 0, 100 - e.h)); }
    else { e.w = meio(limita(ini.ew + dx, 1, 100 - e.x)); e.h = meio(limita(ini.eh + dy, 3, 100 - e.y)); }
    Object.assign(no.style, { left: e.x + "%", top: e.y + "%", width: e.w + "%", height: e.h + "%" });
  };
  const soltar = () => { qualidadeElemento(); removeEventListener("pointermove", mover); removeEventListener("pointerup", soltar); };
  addEventListener("pointermove", mover);
  addEventListener("pointerup", soltar);
}

const FUNDOS = [["", "Nenhuma"], ["rgba(0,0,0,0.35)", "Escura transparente"], ["rgba(255,255,255,0.2)", "Clara transparente"],
  ["#ffffff", "Branca"], ["#111111", "Preta"], ["#15803d", "Verde"], ["#facc15", "Amarela"], ["#dc2626", "Vermelha"]];

function painel() {
  const p = $("props");
  p.innerHTML = "";
  const e = lay.elementos[sel];
  if (sel === null || !e) {
    p.innerHTML = `<h3>Como usar</h3><div class="dica">
      • Clique num item da tela para editar<br>• Arraste para mover<br>• Puxe o quadradinho verde para mudar o tamanho<br>
      • Duplo clique na imagem para trocar<br>• Setas do teclado movem · Delete apaga<br><br>
      Use <b>+ Imagem</b> e <b>+ Texto</b> para colocar mais coisas.</div>`;
    return;
  }
  if (e.t === "txt") {
    p.innerHTML = `<h3>Texto</h3>
      <label>Texto</label><textarea id="pTexto" maxlength="400"></textarea>
      <label>Tamanho da letra</label><input type="range" id="pTam" min="1.5" max="25" step="0.5">
      <div class="linha2">
        <div><label>Cor da letra</label><input type="color" id="pCor"></div>
        <div><label>Estilo</label><div class="seg" id="pNeg"><button type="button" data-v="0">Normal</button><button type="button" data-v="1"><b>Negrito</b></button></div></div>
      </div>
      <label>Alinhamento</label>
      <div class="seg" id="pAlinha"><button type="button" data-v="left">Esquerda</button><button type="button" data-v="center">Centro</button><button type="button" data-v="right">Direita</button></div>
      <label>Posição na caixa</label>
      <div class="seg" id="pVal"><button type="button" data-v="flex-start">Topo</button><button type="button" data-v="center">Meio</button><button type="button" data-v="flex-end">Base</button></div>
      <label>Caixa atrás do texto</label>
      <select id="pFundo">${FUNDOS.map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select>`;
    $("pTexto").value = e.texto || "";
    $("pTam").value = e.tam || 5;
    $("pCor").value = e.cor || "#ffffff";
    $("pFundo").value = FUNDOS.some(f => f[0] === (e.fundo || "")) ? (e.fundo || "") : "";
    $("pTexto").oninput = () => { e.texto = $("pTexto").value; atualizarNo(sel); };
    $("pTam").oninput = () => { e.tam = +$("pTam").value; atualizarNo(sel); };
    $("pCor").oninput = () => { e.cor = $("pCor").value; atualizarNo(sel); };
    $("pFundo").onchange = () => { e.fundo = $("pFundo").value || null; atualizarNo(sel); };
    segmento("pNeg", e.negrito ? "1" : "0", v => { e.negrito = v === "1"; });
    segmento("pAlinha", e.alinha || "left", v => { e.alinha = v; });
    segmento("pVal", e.valinha || "center", v => { e.valinha = v; });
  } else {
    p.innerHTML = `<h3>Imagem</h3>
      <div class="acoes" style="margin-top:8px"><button type="button" class="btn primario peq" id="pTrocar" style="width:100%">${(e.path || e._file) ? "Trocar imagem" : "Escolher imagem"}</button></div>
      <div id="qualidadeElemento" class="qualidade" role="status" hidden></div>
      <label>Encaixe</label>
      <div class="seg" id="pFit"><button type="button" data-v="cover">Preencher (corta)</button><button type="button" data-v="contain">Mostrar inteira</button></div>
      <label>Cantos arredondados</label><input type="range" id="pRaio" min="0" max="10" step="0.5">`;
    $("pTrocar").onclick = () => escolherImagem(sel);
    qualidadeElemento();
    $("pRaio").value = e.raio || 0;
    $("pRaio").oninput = () => { e.raio = +$("pRaio").value; atualizarNo(sel); };
    segmento("pFit", e.fit || "cover", v => { e.fit = v; });
  }
  p.insertAdjacentHTML("beforeend", `<div class="acoes-el">
      <button type="button" class="btn peq" id="pFrente">⬆ Para frente</button>
      <button type="button" class="btn peq" id="pTras">⬇ Para trás</button>
      <button type="button" class="btn peq" id="pDup">⧉ Duplicar</button>
      <button type="button" class="btn peq perigo" id="pDel">Excluir</button></div>`);
  $("pFrente").onclick = () => trocarCamada(+1);
  $("pTras").onclick = () => trocarCamada(-1);
  $("pDup").onclick = () => {
    const c = { ...lay.elementos[sel], x: limita(e.x + 3, 0, 100 - e.w), y: limita(e.y + 3, 0, 100 - e.h) };
    lay.elementos.push(c); sel = lay.elementos.length - 1; desenharEditor();
  };
  $("pDel").onclick = excluirSel;
}

function segmento(id, atual, aoMudar) {
  const box = $(id);
  box.querySelectorAll("button").forEach(b => {
    b.classList.toggle("sel", b.dataset.v === atual);
    b.onclick = () => {
      box.querySelectorAll("button").forEach(x => x.classList.toggle("sel", x === b));
      aoMudar(b.dataset.v); atualizarNo(sel);
    };
  });
}
function trocarCamada(d) {
  const j = sel + d;
  if (j < 0 || j >= lay.elementos.length) return;
  [lay.elementos[sel], lay.elementos[j]] = [lay.elementos[j], lay.elementos[sel]];
  sel = j; desenharEditor();
}
function excluirSel() { if (sel === null) return; lay.elementos.splice(sel, 1); sel = null; desenharEditor(); }

let alvoImagem = null;
function escolherImagem(i) { alvoImagem = i; $("arqEl").value = ""; $("arqEl").click(); }
$("addImg").onclick = () => escolherImagem("novo");
$("addTxt").onclick = () => {
  lay.elementos.push({ t: "txt", texto: "Novo texto", x: 30, y: 42, w: 40, h: 14, tam: 5, cor: "#ffffff", alinha: "center", negrito: true });
  sel = lay.elementos.length - 1; desenharEditor();
  $("pTexto").select();
};
$("arqEl").addEventListener("change",()=>{
  const f=$("arqEl").files[0],alvo=alvoImagem==="novo"?null:lay.elementos[alvoImagem];
  if(!f)return;
  $("arqEl").value="";
  lerImagem(f,(im,src)=>{
    if(tipoAtual()!=="montado")return;
    if(!alvo){
      const a=aspectoAtual();
      let w=40/(a/(16/9)),h=w*(im.naturalHeight/im.naturalWidth)*a;
      if(h>80){w=w*80/h;h=80;}
      lay.elementos.push({...eImg(meio((100-w)/2),meio((100-h)/2),meio(w),meio(h)),_file:f,_src:src});
      sel=lay.elementos.length-1;
    }else{
      if(!lay.elementos.includes(alvo))return;
      alvo._file=f;alvo._src=src;sel=lay.elementos.indexOf(alvo);
    }
    desenharEditor();
    return true;
  });
});

[...CORES, "#ffffff"].forEach(c => {
  const b = document.createElement("button");
  b.type = "button"; b.style.background = c; b.dataset.cor = c;
  b.onclick = () => { lay.bg = c; $("editor").style.background = c; marcarCorFundo(); };
  $("coresFundo").appendChild(b);
});
$("corFundoLivre").oninput = () => { lay.bg = $("corFundoLivre").value; $("editor").style.background = lay.bg; marcarCorFundo(); };
function marcarCorFundo() {
  document.querySelectorAll("#coresFundo button").forEach(b => b.classList.toggle("sel", b.dataset.cor === lay.bg));
  if (/^#[0-9a-f]{6}$/i.test(lay.bg)) $("corFundoLivre").value = lay.bg;
}

document.addEventListener("keydown", ev => {
  if (tipoAtual() !== "montado" || sel === null) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  const e = lay.elementos[sel]; if (!e) return;
  const passo = ev.shiftKey ? 2 : 0.5;
  const mov = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] }[ev.key];
  if (mov) {
    ev.preventDefault();
    e.x = limita(e.x + mov[0], 0, 100 - e.w); e.y = limita(e.y + mov[1], 0, 100 - e.h);
    atualizarNo(sel);
  } else if (ev.key === "Delete") { ev.preventDefault(); excluirSel(); }
});
addEventListener("resize", () => { if (tipoAtual() === "montado") TVRender.fonte($("editor")); });


/* Vídeo longo temporário: o estado do bloco não carrega arquivo, caminho ou hash. */
let controleLongo=null,ocupadoLongo=false;
function painelVideoLongo(){
 const b=$("controleVideoLongo"), permitido=!!tvCfg.id&&tvCfg.grade==="2x2";
 b.hidden=!permitido;
 if(!permitido)return;
 const ativo=controleLongo&&status(controleLongo)==="noar";
 $("btnVideoLongo").disabled=ocupadoLongo;
 $("btnVideoLongo").textContent=ativo?"Desativar vídeo longo":"Ativar vídeo longo";
 $("btnIniciarLongo").hidden=!ativo;
 $("btnIniciarLongo").disabled=ocupadoLongo;
 const local=ativo?VideoLongo.situacao(controleLongo.layout.sessao):null;
 $("orientaVideoLongo").textContent=ativo?(local?.n?"Prontas neste perfil: "+local.n+"/4"+(local.iguais?" · mesmo vídeo.":" · verifique as quatro TVs."):"Escolha o mesmo vídeo em cada TV. Quando aparecer 4/4, reproduza em uma delas ou inicie aqui."):"Libera o botão Selecionar vídeo nas quatro TVs. Nenhum arquivo é enviado à internet.";
}
async function alterarVideoLongo(acao){
 if(ocupadoLongo||!tvCfg.id||tvCfg.grade!=="2x2")return;
 const id=tvCfg.id;
 ocupadoLongo=true;painelVideoLongo();
 const recado=(s,e=false)=>{if(tvCfg.id===id)msg($("msgVideoLongo"),s,e?"erro":"ok")};
 try{
  const q=await sb.from("tv_informativos").select("*").eq("bloco_id",id).eq("layout->>pfo",VideoLongo.TIPO);
  if(q.error)throw q.error;
  const ativo=VideoLongo.controle(q.data,hoje());
  const dados={titulo:"Controle de vídeo longo",tipo:"montado",ativo:true,parede:false,telas:[],layout:{pfo:VideoLongo.TIPO,sessao:crypto.randomUUID(),inicio:0,elementos:[]},data_inicio:hoje(),data_fim:hoje(),duracao_seg:12,ordem:0};
  let r;
  if(acao==="iniciar"){
   if(!ativo)return;
   if(!confirm("As quatro TVs mostram 4/4 com o mesmo vídeo? A reprodução começa em 10 segundos."))return;
   r=await sb.from("tv_informativos").update({layout:{...ativo.layout,inicio:Date.now()+10000}}).eq("id",ativo.id).select("id");
  }else if(ativo){
   const ids=q.data.filter(x=>x.ativo).map(x=>x.id);
   r=await sb.from("tv_informativos").update({ativo:false}).in("id",ids).select("id");
  }else{
   const anterior=q.data.sort((a,b)=>Date.parse(b.atualizado_em)-Date.parse(a.atualizado_em))[0];
   r=anterior?await sb.from("tv_informativos").update(dados).eq("id",anterior.id).select("id")
    :await sb.from("tv_informativos").insert({...dados,bloco_id:id}).select("id");
  }
  if(r.error)throw r.error;
  if(!r.data?.length)throw Error("Nenhum controle alterado. Confira a permissão de administrador.");
  sinalizar();
  recado(acao==="iniciar"?"Início solicitado. As TVs só reproduzem quando as 4 estiverem prontas.":ativo?"Modo encerrado. Programação normal restaurada.":"Modo ativado. Selecione o arquivo original no PC das TVs.");
  if(tvCfg.id===id)await carregar();
 }catch(e){recado("Não foi possível alterar o vídeo longo: "+e.message,true)}
 finally{ocupadoLongo=false;painelVideoLongo()}
}
$("btnVideoLongo").onclick=()=>alterarVideoLongo("alternar");
$("btnIniciarLongo").onclick=()=>alterarVideoLongo("iniciar");
setInterval(()=>{if(!$("telaSistema").classList.contains("esconde"))painelVideoLongo()},2000);

/* ---------- INÍCIO ---------- */
mostrarConfig();
limparForm();
entrar();

// A prévia usa a sessão do administrador somente na janela de controle.
addEventListener("message",async e=>{
  if(e.origin!==location.origin||e.source!==$("previaBloco").contentWindow||
     e.data?.tipo!=="consultarAvisos"||e.data.ref!==tvCfg.id||$("telaSistema").classList.contains("esconde"))return;
  const ref=tvCfg.id;
  const {data}=await sb.functions.invoke("tv-painel",{body:{acao:"previa",bloco:tvCfg.codigo}});
  if(ref===tvCfg.id&&data?.avisos)e.source.postMessage({tipo:"previaAvisos",ref,avisos:data.avisos},location.origin);
});
