/* Funções comuns ao controle e aos reprodutores. Não dependem da sessão do administrador. */
(() => {
  "use strict";
  const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  const bytes = s => Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")), c => c.charCodeAt(0));
  const key = s => crypto.subtle.importKey("raw", bytes(s), "AES-GCM", false, ["encrypt","decrypt"]);
  const gerarChave = () => b64(crypto.getRandomValues(new Uint8Array(32)));
  async function cifrar(s, url) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const dados = await crypto.subtle.encrypt({ name:"AES-GCM",iv }, await key(s), new TextEncoder().encode(url));
    return "pfo1." + b64(iv) + "." + b64(dados);
  }
  async function decifrar(s, pacote) {
    const [v,iv,dados] = String(pacote).split(".");
    if (!s || v !== "pfo1") throw new Error("Falta o link privado desta TV.");
    const dado = await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes(iv)}, await key(s), bytes(dados));
    return new TextDecoder().decode(dado);
  }
  function endereco(valor) {
    const u = new URL(valor);
    if (u.protocol !== "https:" || u.username || u.password || u.origin === location.origin)
      throw new Error("Use uma página externa HTTPS sem usuário ou senha no endereço.");
    if (/(^|\.)powerbi\.com$/i.test(u.hostname)) {
      if (/^\/view\/?$/i.test(u.pathname)) throw new Error("Para o Power BI, use o link seguro de Site ou portal.");
      for (const n of ["filterPaneEnabled","navContentPaneEnabled"]) if (!u.searchParams.has(n)) u.searchParams.set(n,"false");
      if (/reportEmbed/i.test(u.pathname) && !u.searchParams.has("autoAuth")) u.searchParams.set("autoAuth","true");
    }
    return u.href;
  }
  const grade = g => {
    const [,c,r] = /^([1-4])x([1-2])$/.exec(g) || [0,2,1];
    return {c:+c,r:+r,n:c*r};
  };
  const dur = i => Math.max(3,Number(i.duracao_seg)||12)*1000;
  const total = lista => lista.reduce((s,i)=>s+dur(i),0);
  function escolher(lista, tempo) {
    if (!lista.length) return null;
    let t = Math.max(0,tempo) % total(lista);
    for (const item of lista) {
      if (t < dur(item)) return {item,ms:t,progresso:lista.length>1?t/dur(item):0};
      t -= dur(item);
    }
  }
  // O horário é comum às janelas. Abrir uma TV mais tarde não reinicia o ciclo.
  function plano(b, lista, agora) {
    const n = grade(b.grade).n;
    const modo = b.modo_exibicao || "auto";
    const parede = lista.filter(i=>i.parede);
    const normais = lista.filter(i=>!i.parede && i.telas?.some(p=>p>=1 && p<=n));
    const alvo = pos => modo==="espelho" ? 1 : pos;
    const filas = Array.from({length:n}, (_,k)=>normais.filter(i=>i.telas.includes(alvo(k+1))));
    const tempo = total(parede);
    const intervalo = modo==="panorama" || !normais.length ? 0 :
      Math.max(0,+b.parede_min||0)*60000 || Math.max(...filas.map(total));
    const fim = Date.parse(b.parede_agora_ate) || 0;
    const inicio = it => Date.parse(it?.atualizado_em) || 0;
    const elegiveis = lista.filter(i=>i.parede ? modo==="auto" || modo==="panorama" :
      modo!=="panorama" && i.telas?.some(p=>p>=1 && p<=n && (modo!=="espelho" || p===1)));
    const recente = xs=>xs.reduce((a,i)=>inicio(i)>inicio(a)?i:a,null);
    const ultimo = recente(elegiveis);
    const desde = Math.max(0,agora-inicio(ultimo));
    const novo = ultimo && desde<dur(ultimo);
    const prioridade = (i,ms)=>({item:i,ms,progresso:0});
    let conjunto=null;
    if (parede.length && fim>agora && inicio(ultimo)<=fim-tempo+500) {
      conjunto=escolher(parede,tempo-(fim-agora));
    } else if (novo) {
      if (ultimo.parede) conjunto=prioridade(ultimo,desde);
    } else if (tempo && (modo==="auto" || modo==="panorama")) {
      const t = agora % (intervalo+tempo);
      if (t>=intervalo) conjunto=escolher(parede,t-intervalo);
    }
    const individual = pos => {
      if (modo==="panorama" && !conjunto) return null;
      const fila=filas[pos-1] || [], recenteNaTela=recente(fila);
      const ms=Math.max(0,agora-inicio(recenteNaTela));
      if (recenteNaTela && ms<dur(recenteNaTela)) return prioridade(recenteNaTela,ms);
      return escolher(fila,agora);
    };
    return {conjunto,individual};
  }
  function corte(g, pos, w, h) {
    const {c,r}=grade(g);
    const x=pos?(pos-1)%c:0, y=pos?Math.floor((pos-1)/c):0;
    return {width:w*(pos?c:1)+"px",height:h*(pos?r:1)+"px",left:-w*x+"px",top:-h*y+"px"};
  }
  // O sinal não traz dados nem comandos. Uma TV só aceita o estado consultado no banco.
  function conectar(cliente, mudanca, estado) {
    let canal, local, ultimo=-Infinity, pendente;
    function sinal() {
      if (!mudanca) return;
      const espera=180-(performance.now()-ultimo);
      if (espera>0) {
        if (!pendente) pendente=setTimeout(()=>{pendente=null; sinal();},espera+1);
        return;
      }
      ultimo=performance.now(); mudanca();
    }
    try {
      local=new BroadcastChannel("pfo-tv-v3");
      local.onmessage=sinal;
    } catch {}
    try {
      canal=cliente.channel("pfo-tv-v3");
      if (mudanca) {
        canal.on("broadcast",{event:"sync"},sinal);
        for (const table of ["tv_blocos","tv_informativos"])
          canal.on("postgres_changes",{event:"*",schema:"public",table},sinal);
      }
      canal.subscribe(status=>{
        estado?.(status==="SUBSCRIBED");
        if (status==="SUBSCRIBED") sinal();
      });
    } catch { estado?.(false); }
    return ()=>{
      local?.postMessage("sync");
      canal?.send({type:"broadcast",event:"sync",payload:{}}).catch(()=>{});
    };
  }
  // Uma composição sem destino guarda o modo selecionado e nunca entra na fila de mídias.
  const controle = i => i.tipo==="montado" && i.layout?.pfo==="exibicao-v3" && !i.parede && !i.telas?.length;
  function modo(lista) {
    return lista.filter(i=>controle(i) && i.ativo!==false)
      .sort((a,b)=>Date.parse(b.atualizado_em)-Date.parse(a.atualizado_em))[0]?.layout.modo || "auto";
  }
  globalThis.PFO = {controle,modo,conectar,gerarChave,cifrar,decifrar,endereco,grade,dur,total,plano,corte};
})();
