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

  // Horários explícitos, sem usar finalização ou pesagem como substituto de saída da portaria.
  const nomesHora=[
    ["DATACHEGADA","DATAHORACHEGADA","CHEGADATRIZY","CHEGADA","HORACHEGADA"],
    ["INICIOJANELA","HORAINICIOJANELA","DATAHORAINICIOJANELA","DATAINICIOJANELA","JANELAINICIO","HORAINICIAL","HORAINICIO"],
    ["DATACHAMADA","DATAHORACHAMADA","CHAMADA","HORACHAMADA"],
    ["DATAENTRADATERMINAL","DATAHORAENTRADATERMINAL","ENTRADATERMINAL","DATAENTRADA","ENTRADATRIZY"],
    ["DATAPESAGEMENTRADA","DATAHORAPESAGEMENTRADA","PESAGEMENTRADA","DATAPESADAENTRADA"],
    ["DATAPESAGEMSAIDA","DATAHORAPESAGEMSAIDA","PESAGEMSAIDA","DATAPESADASAIDA"],
    ["DATASAIDATERMINAL","DATAHORASAIDATERMINAL","SAIDATERMINAL","SAIDATRIZY","DATASAIDATRIZY"]
  ];
  const nomeProd=["PRODUTO","PRODUTONOME","NOMEPRODUTO","PRODUTODESCRICAO","DESCRICAOPRODUTO","MATERIAL","MATERIALNOME"];
  const nomeId=["AGENDAMENTOID","IDAGENDAMENTO"];
  function horario(s,dia=0,permiteHora=false){
    if(!s)return null;s=String(s).trim();
    try{
      if(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}(?::\d{2})?$/.test(s))return data(s.length===16?s+":00":s,true);
      const m=/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?(Z|[+-]\d{2}:\d{2})?$/.exec(s);
      if(m){const local=data(m[3]+"/"+m[2]+"/"+m[1]+" "+m[4]+":"+m[5]+":"+(m[6]||"00"),true);if(!m[7])return local;const t=Date.parse(s.replace(" ","T"));return Number.isFinite(t)?t:null;}
      const h=/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
      if(permiteHora&&dia&&h&&+h[1]<24&&+h[2]<60&&+(h[3]||0)<60)return dia+(+h[1]*3600+ +h[2]*60+ +(h[3]||0))*1000;
    }catch{}
    return null;
  }
  const media=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
  const chaveDia=t=>Math.floor((t-FUSO)/DIA)*DIA+FUSO;
  const cancelado=s=>/CANCEL|REPROV|RECUS/.test(normal(s));
  function detalhes(agenda,statusReal,movimentos,base){
    const linhas=new Map(), extras=new Map(), recusados=new Set();
    const campos=[nomeId,...nomesHora];
    function auxiliar(txt,ehStatus=false){
      if(!txt)return;
      // Arquivos complementares só podem preencher horários explicitamente nomeados e ligados ao ID.
      ler(txt,[],(id,...v)=>{
        if(!id)return;const st=ehStatus?v.pop():null;
        if(cancelado(st))recusados.add(id);
        const ant=extras.get(id)||Array(7).fill(null);
        v.forEach((s,i)=>{const t=horario(s);if(t!==null)ant[i]=ant[i]===null?t:(i===6?Math.max(ant[i],t):Math.min(ant[i],t));});
        extras.set(id,ant);
      },ehStatus?[...campos,["STATUSTRIZY","STATUSTEXTO"]]:campos);
    }
    auxiliar(statusReal,true);auxiliar(movimentos,false);
    ler(agenda,colunas,(dia,id,placa,codigo,status,event,fim,integracao,coleta,produto,...horas)=>{
      if(!id)return;
      const t=data(coleta,true),d=data(dia),ant=linhas.get(id);
      if(ant&&(ant.t>t||(ant.t===t&&ant.d>d)))return;
      const h=horas.map((s,i)=>horario(s,d,i===1));
      const ext=extras.get(id);
      if(ext)ext.forEach((v,i)=>{if(h[i]==null)h[i]=v;});
      const falha=/^9$|(?:status(?:_id)?|\bid)["']?\s*[:=]\s*["']?9\b/i.test(integracao);
      linhas.set(id,{t,d,h,falha,cancel:cancelado(status)||cancelado(event)||recusados.has(id),e:etapa(event),final:!!fim||+codigo===6||finalizado(status)||finalizado(event),p:produtoIndex(produto),temProduto:produto!==null});
    },[nomeProd,...nomesHora]);
    const hoje=chaveDia(base.quando),concluidas=[],esperas=[],porHora=Array.from({length:24},()=>[]),porEtapa=Array.from({length:5},()=>[]),prod=produtos.map(()=>({abertos:[],saidas:[]}));
    let saidas=0,semHorario=0,abertos=0,abertosSemHorario=0,aguardando=0,temProduto=false,etapasAtual=[0,0,0,0,0];
    for(const r of linhas.values()){
      if(r.cancel||r.falha)continue;
      temProduto ||= r.temProduto;
      const [ch,jan,call,ent,pes1,pes2,sai]=r.h;
      const atual=r.d>=hoje-2*DIA&&r.d<=hoje+DIA&&base.quando-r.t<=40*60000;
      const inicio=ch==null||jan==null?null:(ch<jan?(call!=null&&call>=ch&&call<jan?call:jan):ch);
      const saiu=sai!=null&&sai<=base.quando&&chaveDia(sai)===hoje;
      if(saiu){
        saidas++;
        if(inicio==null||sai<inicio||sai<ch){semHorario++;continue;}
        const dur=(sai-inicio)/60000;
        concluidas.push(dur);prod[r.p].saidas.push(dur);
        porHora[new Date(sai-FUSO).getUTCHours()].push(dur);
        const limites=[inicio,call,ent,pes1,pes2,sai];
        for(let i=0;i<5;i++){const a=limites[i],b=limites[i+1];if(a!=null&&b!=null&&b>=a&&b-a<=72*3600000)porEtapa[i].push((b-a)/60000);}
      }else if(atual&&!r.final&&sai==null&&r.e>=0){
        abertos++;
        if(ch!=null&&jan!=null&&ch<jan&&jan>base.quando&&r.e===0){aguardando++;continue;}
        etapasAtual[r.e]++;
        if(inicio==null||inicio>base.quando){abertosSemHorario++;continue;}
        const dur=(base.quando-inicio)/60000;esperas.push(dur);prod[r.p].abertos.push(dur);
      }
    }
    return {saidas,semHorario,abertos,abertosSemHorario,aguardando,etapasAtual,nSaidas:concluidas.length,nEspera:esperas.length,mediaSaida:media(concluidas),mediaEspera:media(esperas),maiorEspera:esperas.length?Math.max(...esperas):null,meta:concluidas.length?100*concluidas.filter(n=>n<=600).length/concluidas.length:null,horas:porHora.map(a=>({n:a.length,media:media(a)})),etapas:porEtapa.map(a=>({n:a.length,media:media(a)})),produtos:temProduto?prod.map(p=>({abertos:p.abertos.length,maior:p.abertos.length?Math.max(...p.abertos):null,saidas:p.saidas.length,media:media(p.saidas)})):null};
  }
  function calcularLocal(agenda,statusReal,movimentos){
    const base=calcular(agenda,statusReal);
    try{return {...base,tempos:detalhes(agenda,statusReal,movimentos,base)};}
    catch{return {...base,tempos:null};}
  }

  globalThis.FilaPFO={calcular,calcularLocal,valido,etapa,produtos:Object.freeze(produtos)};
})();
