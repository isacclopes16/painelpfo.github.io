(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const query=new URLSearchParams(location.search);
  const demo=query.has("demo"), tv=query.has("tv") && !demo;
  // O perfil que autorizou os CSVs locais usa a página sem conexão de rede.
  const local=()=>{try{return /^1(?::\d+)?$/.test(localStorage.getItem("pfo.trizy.onedrive.1")||"");}catch{return false;}};
  if(!demo&&!query.has("rede")&&local()&&(tv||window===window.top)){
    location.replace("trizy-onedrive.html"+(tv?"?tv=1":""));return;
  }
  if(tv)addEventListener("storage",e=>{if(e.key==="pfo.trizy.onedrive.1"&&local())location.replace("trizy-onedrive.html?tv=1");});
  if (window!==window.top) {
    try {
      if (parent.location.origin!==location.origin || !(tv || demo)) return;
    } catch { return; }
  }
  const chaveTV="pfo.fila.tv.1", chaveRobo="pfo.fila.robo.1";
  const pegar=id=>{try{return localStorage.getItem(id)||"";}catch{return "";}};
  function guardar(id,chave) {
    try{
      if(chave) localStorage.setItem(id,chave);else localStorage.removeItem(id);
      return true;
    }catch{return false;}
  }
  const data=new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",
    timeZone:"America/Sao_Paulo"});
  let origem=!tv, ativo=false, conectado=false, rede, numero=0, conexao="";
  let resumo=null, falha=false, arquivos=null, versao="", manual=false, lendo=false, aguardando=false;
  let instrucao="", ultimoRecebido=0;
  const exemplo={quando:Date.now(),caminhoes:37,etapas:[7,4,6,15,5],falhas:3,semPlaca:0,pendentes:2,produtos:[[1,0,1,2,0],[3,2,2,6,2],[1,0,1,2,1],[2,2,1,3,1],[0,0,1,2,1],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]]};
  function erro(texto="") {
    $("erro").hidden=!texto;
    $("erro").textContent=texto;
  }
  function desenhar() {
    const amostra=demo || (!tv && origem && !resumo && !ativo && !arquivos && !falha);
    const r=amostra?exemplo:resumo;
    const passou=!origem && r && Date.now()-ultimoRecebido>75000;
    const semRede=!origem && (!conectado || passou);
    const atraso=r && !amostra && Date.now()-r.quando>35*60000;
    const futuro=r && !amostra && r.quando-Date.now()>300000;
    const desconectado=semRede && r;
    $("legenda").textContent=amostra?"Exemplo da TV":origem?"Leitura do robô":"Exibição nas TVs";
    $("hora").textContent=amostra?"Demonstração":r?"Coleta · "+data.format(r.quando):"Fila de caminhões";
    $("numeros").hidden=!r;
    $("espera").hidden=!!r;
    $("saude").classList.toggle("aviso",!!(amostra || semRede || falha || atraso || futuro || manual || r?.pendentes || !r));
    $("visor").classList.toggle("ultimo",!!(r && (desconectado || falha || atraso || futuro)));
    if(!r) {
      $("esperaTitulo").textContent=conectado || origem?"Aguardando os CSVs":ativo?"Aguardando o robô":"Conecte o PC das TVs";
      $("motivo").textContent=origem?(falha?"Confira o arquivo selecionado no PC do robô.":"Selecione os arquivos para carregar os indicadores."):
        conectado?"Conexão confirmada. Selecione os CSVs no PC do robô.":ativo?(conexao||"Aguardando sinal…"):
        tv?"Abra trizy.html no perfil das TVs e informe a chave privada do robô.":"Informe a chave privada exibida no PC do robô.";
      $("saude").textContent=conectado?"Conexão direta ativa":"Sem dados da fila";
      $("nota").textContent="";
      return;
    }
    const total=r.etapas.reduce((s,n)=>s+n,0);
    $("total").textContent=(r.semPlaca && !r.caminhoes || !total && r.pendentes)?"—":String(r.caminhoes);
    $("nomeTotal").textContent=r.semPlaca?"Placas identificadas":r.caminhoes===1?"Caminhão na fila":"Caminhões na fila";
    $("notaTotal").textContent=(total===1?"1 agendamento ativo":total+" agendamentos ativos")+
      (r.semPlaca?"  ·  "+r.semPlaca+" sem placa válida":"");
    $("ativas").textContent=total;
    $("falhasTotal").textContent=r.falhas;$("pendentesTotal").textContent=r.pendentes;
    document.querySelectorAll(".etapas article").forEach((el,i)=>{
      el.querySelector("b").textContent=r.etapas[i];const p=el.querySelector("progress");p.max=Math.max(1,total);p.value=r.etapas[i];
    });
    const tem=Array.isArray(r.produtos);
    $("produtosTabela").hidden=!tem;$("semProdutos").hidden=tem;
    const tbody=$("produtosLinhas");tbody.replaceChildren();
    if(tem)r.produtos.forEach((p,i)=>{
      const soma=p.reduce((a,b)=>a+b,0);if(!soma)return;
      const tr=document.createElement("tr");[FilaPFO.produtos[i],...p,soma].forEach((v,j)=>{const td=document.createElement(j===0?"th":"td");td.textContent=String(v);tr.append(td);});tbody.append(tr);
    });
    if(tem&&!total){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=7;td.textContent="Nenhum agendamento ativo.";tr.append(td);tbody.append(tr);}
    $("semProdutos").textContent="O arquivo atual não possui uma coluna de produto reconhecida. Os totais por etapa continuam disponíveis.";
    $("saude").textContent=amostra?"Exemplo · dados fictícios":desconectado?"Sem conexão · última leitura":
      falha?"Erro no CSV · última leitura":futuro?"Confira o relógio dos PCs":atraso?"Coleta atrasada":
      manual?"Leitura manual":r.pendentes?"Fila parcial":origem?"Leitura local":"Recebido do robô";
    const avisos=[];
    if(r.pendentes) avisos.push(r.pendentes+" sem confirmação");
    if(r.falhas) avisos.push(r.falhas+" com falha de integração");
    $("nota").textContent=avisos.join("  ·  ")||"Agendamentos por etapa";
  }
  function mostrarEstado(n,texto) {
    conectado=!!n; conexao=texto;
    $("sinal").textContent=texto;
    $("estado").classList.toggle("ok",conectado);
    desenhar();
  }
  function receber(r,problema) {
    resumo=r; falha=problema; ultimoRecebido=Date.now();
    desenhar();
  }
  function botoes() {
    $("origem").setAttribute("aria-pressed",String(origem));
    $("destino").setAttribute("aria-pressed",String(!origem));
    $("envio").hidden=!origem;
    $("recepcao").hidden=origem;
    $("iniciar").hidden=ativo;
    $("par").hidden=!ativo;
    $("parar").hidden=!ativo;
    $("ligar").hidden=ativo;
    $("colar").disabled=ativo;
    $("esquecer").hidden=!pegar(chaveTV);
    $("escolher").disabled=lendo;
  }
  function parar() {
    numero++;
    ativo=false;
    rede?.parar();rede=null;
    $("codigo").value="";
    if(!origem){resumo=null;falha=false;}
    mostrarEstado(0,"Conexão desligada");
    botoes();
  }
  async function iniciar(chave) {
    erro();
    if(!RedeFila.valido(chave)) {erro("Use a chave completa gerada no PC do robô.");return;}
    parar();
    ativo=true;
    const turno=numero;
    if(origem) $("codigo").value=chave.toUpperCase().match(/.{4}/g).join("-");
    botoes();mostrarEstado(0,"Iniciando a conexão…");
    try {
      const ligacao=await RedeFila.iniciar({chave,origem,
        estado:(n,s)=>{if(turno===numero) mostrarEstado(n,s);},
        dados:(r,f)=>{if(turno===numero) receber(r,f);}
      });
      if(turno!==numero){ligacao.parar();return;}
      rede=ligacao;
      if(origem && resumo && !manual) rede.atualizar(resumo,falha);
      if(!tv && !guardar(origem?chaveRobo:chaveTV,chave)) erro("O navegador não salvou a chave. Ela vale apenas nesta aba.");
      botoes();
    } catch {
      if(turno!==numero) return;
      parar();
      erro("Não foi possível conectar. Use Chrome ou Edge atualizado e confira a liberação de WebRTC e do Supabase com a TI.");
    }
  }
  function papel(robo) {
    if(robo===origem) return;
    if(ativo && !confirm("Parar a conexão atual e trocar a função deste computador?")) return;
    parar();origem=robo;resumo=null;falha=false;manual=false;
    arquivos=null;versao="";aguardando=false;
    $("arquivo").textContent=instrucao;
    $("arquivo").classList.remove("problema");
    $("colar").value=pegar(chaveTV);
    erro();botoes();desenhar();
  }
  const agenda="TRIZY_AGENDAMENTOS.CSV", status="TRIZY_STATUS_REAL.CSV";
  function identificar(lista) {
    const a=lista.find(a=>a.name.toUpperCase()===agenda);
    const s=lista.find(a=>a.name.toUpperCase()===status);
    if(!a || lista.length!==(s?2:1)) throw new Error("Selecione TRIZY_AGENDAMENTOS.csv e, se disponível, TRIZY_STATUS_REAL.csv na pasta DADOS.");
    return s?[a,s]:[a];
  }
  const versaoDe=arqs=>arqs.map(a=>[a.lastModified,a.size].join("/")).join("+");
  const pegarArquivos=lista=>Promise.all(lista.map(h=>h.getFile?h.getFile():h));
  async function lerArquivos() {
    if (!origem || lendo || !arquivos) return;
    const selecao=arquivos;
    lendo=true;botoes();
    try {
      const locais=await pegarArquivos(selecao);
      const marca=versaoDe(locais);
      if(marca===versao && !falha) return;
      if(!manual && locais.some(f=>Date.now()-f.lastModified<2300 && Date.now()>=f.lastModified)) {
        aguardando=true;
        $("arquivo").textContent="O robô está gravando. Aguardando os arquivos…";
        return;
      }
      if(locais.some(f=>f.size>120*1024*1024)) throw new Error("Um dos CSVs excede a capacidade de leitura deste teste.");
      const textos=await Promise.all(locais.map(f=>f.text()));
      const calculado=FilaPFO.calcular(...textos);
      if(marca!==versaoDe(await pegarArquivos(selecao))) throw new Error("O arquivo mudou durante a leitura. Vou conferir novamente.");
      if(selecao!==arquivos) return;
      resumo=calculado; falha=false;versao=marca;aguardando=false;
      $("arquivo").classList.remove("problema");
      $("arquivo").textContent=(manual?"Leitura manual. Para acompanhar os arquivos automaticamente, use a seleção de arquivos no Chrome ou Edge.":"Leitura automática ativa. ")+
        (locais.length===1?"Somente agendamentos.":"Agendamentos e status.")+" Coleta de "+data.format(resumo.quando)+".";
    } catch(e) {
      if(selecao!==arquivos) return;
      falha=true;
      $("arquivo").classList.add("problema");
      $("arquivo").textContent=e.name==="Error"?e.message:"Não consegui ler os CSVs. Escolha os arquivos novamente no PC do robô.";
    } finally {
      lendo=false;botoes();
      if(selecao===arquivos) {
        if(!manual && resumo) rede?.atualizar(resumo,falha);
        desenhar();
      }
    }
  }
  function selecionar(lista,leituraManual=false) {
    const arqs=identificar(lista);
    arquivos=arqs;manual=leituraManual;versao="";falha=false;
    $("arquivo").textContent="Conferindo os arquivos…";
    lerArquivos();
  }
  function mostrarTV() {
    const k=pegar(chaveTV);
    if(RedeFila.valido(k)) iniciar(k);
    else parar();
  }
  if(demo || tv) {
    document.documentElement.className=document.body.className="somente";
    if(tv) {
      mostrarTV();
      addEventListener("storage",e=>{if(e.key===chaveTV || e.key===null) mostrarTV();});
    }
  } else {
    for(const id of ["cabecalho","ajustes","ferramentas","como"]) $(id).hidden=false;
    instrucao=$("arquivo").textContent;
    $("origem").onclick=()=>papel(true);
    $("destino").onclick=()=>papel(false);
    $("iniciar").onclick=()=>{
      if(manual){erro("A leitura manual só serve para conferir a fila neste PC. Para transmitir, use Chrome ou Edge com acesso automático aos arquivos.");return;}
      const k=pegar(chaveRobo);
      iniciar(RedeFila.valido(k)?k:RedeFila.segredo());
    };
    $("ligar").onclick=()=>iniciar(RedeFila.normalizar($("colar").value));
    $("colar").onkeydown=e=>{if(e.key==="Enter") $("ligar").click();};
    $("parar").onclick=parar;
    $("esquecer").onclick=()=>{parar();guardar(chaveTV,"");$("colar").value="";botoes();};
    $("trocar").onclick=()=>{
      if(confirm("As TVs terão que receber a nova chave. Deseja trocar?")) iniciar(RedeFila.segredo());
    };
    $("copiar").onclick=async()=>{
      try {
        await navigator.clipboard.writeText($("codigo").value);
        $("copiar").textContent="Copiada";
        setTimeout(()=>$("copiar").textContent="Copiar chave",2000);
      }catch{$("codigo").select();erro("Pressione Ctrl + C para copiar a chave selecionada.");}
    };
    $("escolher").onclick=async()=>{
      erro();
      try {
        if(!window.showOpenFilePicker) {
          if(ativo){erro("Neste navegador só é possível ler manualmente. Pare a conexão ou abra no Chrome ou Edge para transmitir.");return;}
          $("manual").click();return;
        }
        const lista=await window.showOpenFilePicker({multiple:true,types:[{description:"Arquivos CSV da Trizy",accept:{"text/csv":[".csv"]}}]});
        selecionar(lista);
      }catch(e){
        if(e.name!=="AbortError") erro(e.name==="Error"?e.message:"O navegador não liberou o arquivo. Confira as permissões no Chrome ou Edge.");
      }
    };
    $("manual").onchange=e=>{
      try{selecionar(Array.from(e.target.files),true);}catch(ex){erro(ex.message);}
      e.target.value="";
    };
    $("telaCheia").onclick=async()=>{
      try{await $("visor").requestFullscreen();}catch{erro("O navegador não permitiu tela cheia. Use F11.");}
    };
    botoes();
    setInterval(()=>{ if(!manual && arquivos && (!document.hidden || ativo || aguardando)) lerArquivos(); },10000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden && !manual) lerArquivos();});
  }
  desenhar();
  if(!demo) setInterval(desenhar,10000);
  addEventListener("pagehide",()=>{numero++;rede?.parar();rede=null;});
  addEventListener("pageshow",e=>{if(e.persisted){if(tv)mostrarTV();else parar();}});
})();
