// Leitura local dos arquivos UTF-8 do robô. A única saída são totais e o instante da coleta.
(() => {
  "use strict";
  const DIA=86400000, FUSO=3*3600000;
  const normal = s => String(s??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .toUpperCase().replace(/^\s*\d+\s*[.\-)]\s*/,"").trim().replace(/\s+/g," ");
  function data(s, hora=false) {
    const m=/^(\d\d)\/(\d\d)\/(\d{4})(?: (\d\d):(\d\d):(\d\d))?$/.exec(s);
    if (!m || (hora && m[4]==null)) throw new Error("Data da coleta ou da janela inválida. Confira o CSV do robô.");
    const [,d,mes,ano,h=0,min=0,seg=0]=m;
    const t=Date.UTC(+ano,+mes-1,+d,+h,+min,+seg);
    const dt=new Date(t);
    if(dt.getUTCDate()!==+d || dt.getUTCMonth()+1!==+mes || dt.getUTCFullYear()!==+ano || +h>23 || +min>59 || +seg>59)
      throw new Error("Data inválida no arquivo do robô.");
    return t+FUSO;
  }
  function etapa(evento) {
    const s=normal(evento);
    if (!s || /AGENDAD|TRANSITO PARA|AGUARDANDO CHEGADA/.test(s) && !/CHAMAD/.test(s)) return -1;
    if (/^SAIDA (DO |DA )?(TERMINAL|UNIDADE|PLANTA)|FINALIZ|CANCEL|REPROV|RECUS/.test(s)) return -1;
    if (/PESAGEM.*SAIDA|SAIDA.*BALANCA/.test(s)) return 4;
    if (/PESAGEM.*ENTRADA|ENTRADA.*BALANCA/.test(s)) return 3;
    if (/^ENTRADA (NO |NA )?(TERMINAL|UNIDADE|PLANTA)|PORTARIA DE ENTRADA/.test(s)) return 2;
    if (/CHAMAD|EM TRANSITO/.test(s)) return 1;
    if (/CHEGADA|PATIO/.test(s)) return 0;
    return -2;
  }
  // Export-Csv com delimitador ; aceita campos com aspas duplicadas e quebras de linha.
  function ler(csv,colunas,fn,opcionais=[]) {
    if (!csv?.trim()) throw new Error("Arquivo vazio. Aguarde a conclusão da coleta.");
    let campo="", linha=[], aspas=false, fimAspas=false, idx=null;
    const incompleto=()=>{throw new Error("CSV incompleto. Aguarde o robô terminar de gravar.");};
    function registrar() {
      if (linha.length===1 && !linha[0]) return;
      if (!idx) {
        idx=colunas.map(nome=>linha.indexOf(nome));
        if (idx.some(n=>n<0)) throw new Error("O cabeçalho não corresponde ao CSV do robô. Confira os arquivos selecionados.");
        idx.largura=linha.length;
        idx.opcionais=opcionais.map(alternativas=>linha.findIndex(nome=>alternativas.includes(normal(nome).replace(/[^A-Z0-9]/g,""))));
      } else {
        if (linha.length!==idx.largura) incompleto();
        fn(...idx.map(i=>linha[i]),...idx.opcionais.map(i=>i<0?null:linha[i]));
      }
    }
    for (let i=csv.charCodeAt(0)===0xfeff?1:0; i<=csv.length; i++) {
      const c=i<csv.length?csv[i]:"\n";
      if (aspas) {
        if(c!=='"') campo+=c;
        else if (csv[i+1]==='"') {campo+='"'; i++;}
        else {aspas=false; fimAspas=true;}
      } else if (c===";" || c==="\n" || c==="\r") {
        linha.push(campo.trim()); campo=""; fimAspas=false;
        if(c!==";"){ registrar(); linha=[]; if(c==="\r" && csv[i+1]==="\n") i++; }
      } else if (fimAspas) { if(c!==" " && c!=="\t") incompleto(); }
      else if (c==='"' && !campo) aspas=true;
      else campo+=c;
    }
    if (aspas || !idx) incompleto();
  }
  const finalizado=s=>/FINALIZ|CANCEL|REPROV|RECUS/.test(normal(s));
  const colunas=["Data_Janela","Agendamento_ID","Placa","Status_ID","Status_Texto","Evento_Atual",
    "Data_Finalizacao","Agendamento_Integracao","DataHora_Coleta"];
  // Lista fechada: nenhum nome de cliente, placa ou texto livre sai do PC do robô.
  const produtos=["Soja","Farelo granel","Farelo ensacado","Óleo envasado","Óleo degomado","Casca","Ácido graxo","Outros"];
  function produtoIndex(s){
    const p=normal(s);
    if(/FARELO/.test(p))return /ENSAC|SACARIA/.test(p)?2:1;
    if(/OLEO/.test(p)&&/ENVAS/.test(p))return 3;
    if(/OLEO/.test(p)&&/DEGOM/.test(p))return 4;
    if(/CASCA/.test(p))return 5;
    if(/ACIDO GRAXO/.test(p))return 6;
    if(/^SOJA(?: |$)/.test(p))return 0;
    return 7;
  }
  function calcular(agenda,statusReal) {
    const encerrados=new Set();
    if (statusReal!=null) ler(statusReal,["Agendamento_ID","Status_Trizy"],(id,s)=>{
      if (id && finalizado(s)) encerrados.add(id);
    });
    let quando=0, ausentes=0, temProduto=false;
    const unicos=new Map();
    ler(agenda,colunas,(dia,id,placa,codigo,status,event,fim,integracao,coleta,produto)=>{
      temProduto ||= produto!==null;
      const t=data(coleta,true), d=data(dia);
      quando=Math.max(quando,t);
      if (!id) { ausentes++;return; }
      const ant=unicos.get(id);
      if (ant && (ant.t>t || (ant.t===t && ant.d>d))) return;
      const e=fim || +codigo===6 || finalizado(status) || finalizado(codigo) || encerrados.has(id)?-1:etapa(event);
      const falha=/^9$|(?:status(?:_id)?|\bid)["']?\s*[:=]\s*["']?9\b/i.test(integracao);
      unicos.set(id,{t,d,e,falha,produto:produtoIndex(produto),placa:placa.toUpperCase().replace(/[^A-Z0-9]/g,"")});
    },[["PRODUTO","PRODUTONOME","NOMEPRODUTO","PRODUTODESCRICAO","DESCRICAOPRODUTO","MATERIAL","MATERIALNOME"]]);
    if (!quando || !unicos.size) throw new Error("Nenhum agendamento válido. Não foi possível calcular a fila.");
    const hoje=Math.floor((quando-FUSO)/DIA)*DIA+FUSO;
    const etapas=[0,0,0,0,0], placas=new Set(), porProduto=produtos.map(()=>[0,0,0,0,0]);
    let semPlaca=0, fora=0, falhas=0, desconhecidos=0, recentes=0;
    for (const r of unicos.values()) {
      if(r.d<hoje-3*DIA || r.d>hoje+DIA) continue;
      if (quando-r.t>40*60000) { if(r.e>=0) fora++; continue; }
      recentes++;
      if (r.e===-2) {desconhecidos++; continue;}
      if (r.e<0) continue;
      if (r.falha) {falhas++;continue;}
      etapas[r.e]++;porProduto[r.produto][r.e]++;
      if(/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(r.placa)) placas.add(r.placa);
      else semPlaca++;
    }
    if (!recentes) throw new Error("Sem dados da janela da coleta. Confira o arquivo de agendamentos.");
    const resumo={quando,etapas,caminhoes:placas.size,semPlaca,pendentes:fora+desconhecidos+ausentes,falhas};
    if(temProduto)resumo.produtos=porProduto;
    if (!valido(resumo)) throw new Error("Totais inconsistentes. Confira a última coleta.");
    return resumo;
  }
  function valido(r) {
    const numero=n=>Number.isSafeInteger(n) && n>=0 && n<=1000000;
    if (!r || !["caminhoes,etapas,falhas,pendentes,quando,semPlaca","caminhoes,etapas,falhas,pendentes,produtos,quando,semPlaca"].includes(Object.keys(r).sort().join()) ||
        !Number.isSafeInteger(r.quando) || r.quando<946695600000 || r.quando>4102455600000 ||
        !Array.isArray(r.etapas) || r.etapas.length!==5 || !r.etapas.every(numero) ||
        ![r.caminhoes,r.semPlaca,r.pendentes,r.falhas].every(numero)) return false;
    if(Object.hasOwn(r,"produtos")) {
      if(!Array.isArray(r.produtos)||r.produtos.length!==produtos.length||!r.produtos.every(p=>Array.isArray(p)&&p.length===5&&p.every(numero)))return false;
      if(!r.etapas.every((n,i)=>r.produtos.reduce((s,p)=>s+p[i],0)===n))return false;
    }
    const comPlaca=r.etapas.reduce((a,b)=>a+b,0)-r.semPlaca;
    return comPlaca>=r.caminhoes && (!comPlaca || r.caminhoes>0);
  }
  globalThis.FilaPFO={calcular,valido,etapa,produtos:Object.freeze(produtos)};
})();
