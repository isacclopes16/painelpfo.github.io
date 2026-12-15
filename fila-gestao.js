/* PFO: calculo local, exclusivamente agregados; nao envia nem conserva registros individuais. */
(function(root){
'use strict';
const DIA=86400000,FUSO=10800000,MIN=60000,META=600;
const setores=['Soja','Farelo granel','Farelo ensacado','Óleo envasado','Óleo degomado / refinado','Casca de soja','Ácido graxo','Borra / Lisogoma','Óleo bruto','Resíduo','Tocoferol','Não classificado'];
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().trim();
const key=s=>norm(s).replace(/[^A-Z0-9]/g,'');
function setor(prod,id,janela='',oper=''){
 const p=norm(prod||janela||oper);
 if(/ENVA[ZS]AD|OLEO EM CAIXA|CARREGAMENTO ENVASADO/.test(p))return 3;
 if(/FARELO/.test(p))return /ENSAC|SACARIA/.test(p)?2:1;
 if(/BORRA|LISOGOMA/.test(p))return 7;if(/CASCA/.test(p))return 5;
 if(/ACIDO GRAXO/.test(p))return 6;if(/TOCOFEROL|DESTILADO DESODORIZADO/.test(p))return 10;
 if(/RESIDUO/.test(p))return 9;if(/DEGOMADO|REFINADO/.test(p))return 4;
 if(/OLEO BRUTO/.test(p))return 8;if(/SOJA/.test(p))return 0;if(prod&&(janela||oper))return setor('',id,janela,oper);return 11;
}
function csv(txt,required,fn){
 if(!txt||!txt.trim())throw Error('CSV vazio.');
 let head=null,row=[],field='',quoted=false,closed=false;
 const emit=()=>{row.push(field.trim());field='';closed=false;};
 function line(){emit();if(row.length===1&&!row[0]){row=[];return;}
  if(!head){head=new Map(row.map((v,i)=>[key(v),i]));for(const k of required)if(!head.has(key(k)))throw Error('Cabeçalho incompatível: '+k);}
  else{if(row.length!==head.size)throw Error('CSV incompleto ou cabeçalho duplicado.');const get=(...names)=>{for(const n of names){const i=head.get(key(n));if(i!=null&&row[i]!=='')return row[i];}return '';};fn(get);}
  row=[];
 }
 for(let i=txt.charCodeAt(0)===0xfeff?1:0;i<txt.length;i++){const c=txt[i];if(quoted){if(c==='"'){if(txt[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;}else if(c===';')emit();else if(c==='\r'||c==='\n'){line();if(c==='\r'&&txt[i+1]==='\n')i++;}else if(closed){if(c!==' '&&c!=='\t')throw Error('CSV incompleto.');}else if(c==='"'&&!field)quoted=true;else field+=c;}
 if(quoted)throw Error('CSV em gravação.');if(field||row.length)line();if(!head)throw Error('CSV sem cabeçalho.');
}
function hora(v,dia=null){
 v=String(v??'').trim();if(!v)return null;
 const m=/^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(v);
 if(m){const [,d,mo,y,h='0',mi='0',s='0']=m,t=Date.UTC(+y,+mo-1,+d,+h,+mi,+s),x=new Date(t);return x.getUTCFullYear()===+y&&x.getUTCMonth()===+mo-1&&x.getUTCDate()===+d&&+h<24&&+mi<60&&+s<60?t+FUSO:null;}
 if(/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(v)){const t=Date.parse(v.replace(' ','T')+(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(v)?'':'-03:00'));return Number.isFinite(t)?t:null;}
 const h=/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(v);if(h&&dia!=null&&+h[1]<24&&+h[2]<60&&+(h[3]||0)<60)return dia+(+h[1]*60+ +h[2])*MIN+(+(h[3]||0))*1000;return null;
}
const day=t=>Math.floor((t-FUSO)/DIA)*DIA+FUSO;
function fase(v){const p=norm(v);if(!p||/AGENDAD|AGUARDANDO CHEGADA/.test(p))return -1;if(/SAIDA DO TERMINAL|CANCEL|FINALIZ|REPROV/.test(p))return -1;if(/NF EMITIDA|NOTA LIBERADA/.test(p))return 5;if(/PESAGEM|BALANCA/.test(p))return 4;if(/ENTRADA NO TERMINAL|ENTRADA NA UNIDADE/.test(p))return 3;if(/CHAMADA|EM TRANSITO|SAIDA DO PATIO/.test(p))return 2;if(/CHEGADA|PATIO/.test(p))return 1;return -2;}
const stats=a=>({n:a.length,media:a.length?a.reduce((s,x)=>s+x,0)/a.length:null,maior:a.length?a.reduce((s,x)=>Math.max(s,x),0):null});
const group=()=>({fase:Array(6).fill(0),saidas:0,fechados:[],esperas:[],excesso:0,risco:0,semTempo:0,falhas:0,split:[[],[]],etapas:Array.from({length:5},()=>[]),aprox:0});
function calc(agenda,status,mov){
 const st=new Map(),mv=new Map(),rows=new Map();let agora=0,erros=0,semID=0;
 if(status)try{csv(status,['Agendamento_ID','Status_Trizy'],g=>{const id=g('Agendamento_ID'),t=hora(g('DataHora_Consulta'));if(!id||t==null)return;if(!st.has(id)||st.get(id).t<=t)st.set(id,{t,s:norm(g('Status_Trizy')),p:g('Produto_Trizy'),ini:hora(g('Janela_Inicio_Trizy'))});});}catch{erros++;}
 if(mov)try{csv(mov,['agendamento_id'],g=>{const id=g('agendamento_id');if(!id)return;const o={ch:hora(g('data_chegada')),pat:hora(g('data_saida_patio')),sai:hora(g('data_saida_terminal')),ini:hora(g('periodo_data_inicio')),call:hora(g('data_chamada')),ent:hora(g('data_entrada_terminal')),p1:hora(g('data_pesagem_entrada')),p2:hora(g('data_pesagem_saida')),nf:hora(g('data_nf','data_nota_liberada')),p:g('produto')};const old=mv.get(id);if(!old||(o.sai??0)>=(old.sai??0))mv.set(id,o);});}catch{erros++;}
 csv(agenda,['Data_Janela','Agendamento_ID','Evento_Atual','DataHora_Coleta'],g=>{
  const t=hora(g('DataHora_Coleta')),d=hora(g('Data_Janela')),id=g('Agendamento_ID');if(t==null||d==null)throw Error('Data inválida na agenda.');agora=Math.max(agora,t);if(!id){semID++;return;}
  const old=rows.get(id);if(old&&old.t>t)return;
  const m=mv.get(id)||{},s=st.get(id),rec=s&&s.t>=t?s:null;
  const event=g('Evento_Atual'),statusText=norm(g('Status_Texto')),statusID=g('Status_ID');
  const ch=m.ch??hora(g('Data_Chegada','Data_Inicializacao'));
  const sai=m.sai??hora(g('Data_Saida_Terminal')),fin=hora(g('Data_Finalizacao'));
  const ini=hora(g('Hora_Inicio','Inicio_Janela','Data_Inicio_Janela'),d)??s?.ini??m.ini??null;
  const call=hora(g('Data_Chamada'))??m.call??null,pat=m.pat??hora(g('Data_Saida_Patio'));
  const ent=hora(g('Data_Entrada_Terminal'))??m.ent??null,p1=hora(g('Data_Pesagem_Entrada'))??m.p1??null,p2=hora(g('Data_Pesagem_Saida'))??m.p2??null,nf=hora(g('Data_NF','Data_Nota_Liberada'))??m.nf??null;
  const cancel=/CANCEL|REPROV|RECUS/.test(statusText+' '+(rec?.s||'')),final=!!(sai!=null||fin!=null||statusID==='6'||/FINALIZ/.test(statusText+' '+(rec?.s||''))||norm(event)==='SAIDA DO TERMINAL');
  let e=fase(event);if(nf!=null)e=Math.max(e,5);else if(p1!=null||p2!=null)e=Math.max(e,4);else if(ent!=null)e=Math.max(e,3);else if(call!=null)e=Math.max(e,2);
  const prod=setor(g('Produto')||rec?.p||m.p||'',g('Produto_ID'),g('Nome_Janela_Trizy'),g('Operacao_Janela'));
  rows.set(id,{t,d:day(d),e,ch,ini,call,pat,ent,p1,p2,nf,sai,fin,final,cancel,falha:g('Agendamento_Integracao')==='9',prod,placa:norm(g('Placa')).replace(/[^A-Z0-9]/g,'')});
 });
 if(!agora||!rows.size)throw Error('Agenda sem registros válidos.');
 const hoje=day(agora),grupos=setores.map(group),all=group(),placas=new Set();let ativos=0,antigos=0,pendentes=semID+erros,agendados=0,semSaida=0,excluidosFalha=0,falhasPeriodo=0,semPlaca=0;
 const add=(a,b,prop,v)=>{a[prop].push(v);b[prop].push(v);};
 const intervalos=(a,b,ini,fim)=>{if(ini!=null&&fim!=null&&fim>=ini){a.push((fim-ini)/MIN);b.push((fim-ini)/MIN);}};
 for(const r of rows.values()){
  if(r.cancel)continue;const g=grupos[r.prod],{ch,ini,call,pat,ent,p1,p2,sai,nf}=r;if(r.d===hoje)agendados++;
  const ref=r.sai??r.fin??r.d;if(r.falha&&(!r.final||day(ref)>=hoje-DIA))falhasPeriodo++;
  let inicio=ch;if(ch!=null&&ini!=null&&ch<ini){const u=call??pat;inicio=u!=null&&u>=ch&&u<ini?u:ini;}
  if(r.final){if(day(ref)!==hoje)continue;g.saidas++;all.saidas++;if(r.falha){excluidosFalha++;continue;}if(sai==null||inicio==null||ch==null||sai<inicio||sai<ch){semSaida++;continue;}
   add(g,all,'fechados',(sai-inicio)/MIN);
   if(pat!=null&&inicio<=pat&&pat<=sai){intervalos(g.split[0],all.split[0],inicio,pat);intervalos(g.split[1],all.split[1],pat,sai);}
   const pts=[inicio,call,ent,p1,p2,sai];for(let i=0;i<5;i++)if(pts[i]!=null&&pts[i+1]!=null&&pts[i+1]-pts[i]<=72*3600000)intervalos(g.etapas[i],all.etapas[i],pts[i],pts[i+1]);continue;
  }
  if(r.e<0&&ch==null){if(r.e===-2)pendentes++;continue;}
  if(r.d<hoje-2*DIA){antigos++;continue;}if(r.d>hoje+DIA||agora-r.t>40*MIN){pendentes++;continue;}
  let e=r.e;if(e<1){pendentes++;continue;}if(e===1&&ini!=null&&ini>agora)e=0;
  g.fase[e]++;all.fase[e]++;ativos++;if(/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(r.placa))placas.add(r.placa);else semPlaca++;
  if(r.falha){g.falhas++;all.falhas++;}if(e===0)continue;
  if(ch==null||inicio==null){g.semTempo++;all.semTempo++;continue;}
  const incerto=ini!=null&&ch<ini&&call==null&&pat==null&&e>1;
  if(incerto){g.aprox++;all.aprox++;}
  const dur=Math.max(0,(agora-inicio)/MIN),max=Math.max(0,(agora-ch)/MIN);
  if(inicio>agora){g.semTempo++;all.semTempo++;if(incerto&&max>META){g.risco++;all.risco++;}continue;}
  add(g,all,'esperas',dur);if(dur>META){g.excesso++;all.excesso++;}else if(incerto&&max>META){g.risco++;all.risco++;}
 }
 const out=(g,i)=>({nome:setores[i],fase:g.fase,ativos:g.fase.reduce((s,n)=>s+n,0),saidas:g.saidas,fechados:stats(g.fechados),meta:g.fechados.length?100*g.fechados.filter(x=>x<=META).length/g.fechados.length:null,espera:stats(g.esperas),excesso:g.excesso,risco:g.risco,semTempo:g.semTempo,aprox:g.aprox,falhas:g.falhas,split:g.split.map(stats),etapas:g.etapas.map(stats)});
 return {quando:agora,ativos,caminhoes:placas.size,semPlaca,agendados,antigos,pendentes,semSaida,excluidosFalha,falhasPeriodo,geral:out(all,-1),setores:grupos.map(out),temMov:!!mov,temStatus:!!status};
}
root.FilaGestao={calcular:calc,setor,setores:Object.freeze(setores),hora};
})(globalThis);
