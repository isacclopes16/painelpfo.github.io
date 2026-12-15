(() => {
"use strict";
const $=id=>document.getElementById(id),query=new URLSearchParams(location.search),demo=query.has("demo"),tv=query.has("tv")||demo,L=TrizyLocal;
if(window!==window.top){try{if(!tv||parent.location.origin!==location.origin)return;}catch{return;}}
const format=new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"});
let handles=null,resumo=null,versao="",lendo=false,epoch=0,problema="",salvo=false;
const setFlag=on=>{if(on){TrizyFonte.escolher(localStorage,"local");localStorage.setItem(L.KEY,"1:"+Date.now());}else localStorage.removeItem(L.KEY);};
function status(msg,erro=false){
 problema=erro?msg:"";
 if(!tv){$("localEstado").textContent=msg;$("estado").classList.toggle("ok",!erro&&!!resumo);$("erro").hidden=!erro;$("erro").textContent=erro?msg:"";$("localAutorizar").hidden=!handles||!erro;$("localRemover").hidden=!handles;$("localEscolher").disabled=lendo;}
 desenhar();
}
const dur=n=>n==null||!Number.isFinite(n)?"—":Math.floor(Math.round(n)/60)+"h"+String(Math.round(n)%60).padStart(2,"0");
const el=(tag,classe,txt)=>{const e=document.createElement(tag);if(classe)e.className=classe;if(txt!=null)e.textContent=String(txt);return e;};
const pct=n=>n==null?"—":Math.round(n)+"%";
const classif=s=>s.fechados.media>600||s.excesso>0?"ruim":s.ativos||s.saidas?(s.fechados.media==null||s.fechados.media>=480||s.risco||s.semTempo||s.aprox||s.falhas||s.fechados.n<s.saidas?"atencao":"bom"):"neutro";
const statusLabel={ruim:"ACIMA DA META",atencao:"ATENÇÃO",bom:"DENTRO DA META",neutro:"SEM MOVIMENTO"};
const setClass=(id,c)=>{$(id).classList.remove("ruim","bom","atencao","neutro");if(c)$(id).classList.add(c);};
function barraTempo(v,max=1200){const p=el("progress","exec-progress");p.max=max;p.value=v??0;return p;}
function desenhar(){
 const r=resumo,atraso=r&&Date.now()-r.quando>35*60000,futuro=r&&r.quando-Date.now()>300000;
 $("numeros").hidden=!r;$("espera").hidden=!!r;
 $("hora").textContent=demo?"DEMONSTRAÇÃO · DADOS ILUSTRATIVOS":r?"Coleta · "+format.format(r.quando):"OneDrive · aguardando leitura";
 $("saude").classList.toggle("aviso",!!(!r||problema||atraso||futuro||r?.pendentes));
 $("visor").classList.toggle("ultimo",!!(r&&(problema||atraso||futuro)));
 if(!r){$("esperaTitulo").textContent="Aguardando dados do OneDrive";$("motivo").textContent=problema||"Autorize os CSVs no PC das TVs uma vez.";$("saude").textContent="Sem dados válidos";$("nota").textContent="";return;}
 const g=r.geral; $("filaMedia").textContent=dur(g.fechados.media);$("filaAmostra").textContent=g.fechados.n+" de "+g.saidas+" saídas válidas";
 $("filaMeta").textContent=pct(g.meta);$("ativas").textContent=r.ativos;$("ativaNota").textContent=g.fase[0]+" antes da janela";
 $("excesso").textContent=g.excesso;$("excessoNota").textContent=g.risco+" com risco não confirmado";
 $("saidas").textContent=g.saidas;$("saidasNota").textContent=r.agendados+" agendados hoje";
 $("falhasTotal").textContent=g.falhas;
 setClass("kpiMedia",g.fechados.media==null?"neutro":g.fechados.media>600?"ruim":g.fechados.media>=480?"atencao":"bom");
 setClass("kpiMeta",g.meta==null?"neutro":g.meta===100?"bom":g.meta>=80?"atencao":"ruim");
 setClass("kpiExcesso",g.excesso?"ruim":g.risco||g.semTempo||g.aprox?"atencao":"neutro");setClass("kpiFalha",g.falhas?"ruim":"neutro");
 const rank=r.setores.filter(s=>s.ativos||s.saidas).sort((a,b)=>b.excesso-a.excesso||(b.fechados.media??-1)-(a.fechados.media??-1));
 const worst=rank.filter(s=>s.fechados.media!=null).sort((a,b)=>b.fechados.media-a.fechados.media)[0],urgent=rank.find(s=>s.excesso);
 setClass("alertaGestao",atraso||futuro||problema?"atencao":urgent||worst?.fechados.media>600?"ruim":g.fechados.n?"bom":"neutro");
 $("alertaTitulo").textContent=atraso||futuro||problema?"ATENÇÃO · DADOS NÃO ATUAIS":urgent?"PRIORIDADE · "+urgent.nome.toUpperCase():worst?.fechados.media>600?"ACIMA DA META · "+worst.nome.toUpperCase():"ACOMPANHAMENTO OPERACIONAL";
 $("alertaTexto").textContent=atraso||futuro||problema?"Confira a última coleta antes de tomar decisões.":urgent?urgent.excesso+" ativos acima de 10h"+(worst?" · Maior fila média: "+worst.nome+" "+dur(worst.fechados.media):""):worst?"Maior fila média: "+worst.nome+" "+dur(worst.fechados.media):"Aguardando saídas com horários válidos";
 const fases=$("fases");fases.replaceChildren();["Aguardando janela","Pátio","Chamados","Na unidade","Na balança","Nota liberada"].forEach((n,i)=>{const c=el("div","exec-fase");c.append(el("span","",n),el("b","",g.fase[i]));fases.append(c);});
 const list=r.setores.filter((s,i)=>i<9||s.ativos||s.saidas).sort((a,b)=>{const order={ruim:0,atencao:1,bom:2,neutro:3};return order[classif(a)]-order[classif(b)]||b.excesso-a.excesso||(b.fechados.media??-1)-(a.fechados.media??-1)||b.ativos-a.ativos;});
 const grid=$("setoresGrade");grid.replaceChildren();grid.classList.toggle("extra",list.length>9);
 const max=Math.max(1200,...list.map(s=>s.fechados.media??0));
 for(const s of list){
   const c=el("article","setor-card "+classif(s)),head=el("div","setor-head"),k=el("div","setor-num"),details=el("div","setor-details"),times=el("div","setor-times");
   head.append(el("h3","",s.nome),el("span","setor-status",statusLabel[classif(s)]));
   k.append(el("strong","",dur(s.fechados.media)),el("span","",s.fechados.n?s.fechados.n+" válidas / "+s.saidas+" saídas":"Sem média válida"));
   const track=el("div","meta-track");track.append(barraTempo(s.fechados.media,max));const mark=el("span","meta-marker");mark.style.left=(600/max*100)+"%";track.append(mark);
   details.append(el("span","","Ativos "+s.ativos),el("b",s.excesso?"num-ruim":"","Acima 10h "+s.excesso),el("span","","Na meta "+pct(s.meta)));
   times.append(el("span","","Pátio "+dur(s.split[0].media)),el("span","","Pós-pátio "+dur(s.split[1].media)));
   const note=el("small","setor-note",s.ativos?"Maior espera "+(s.aprox?"≥ ":"")+dur(s.espera.maior)+(s.risco||s.semTempo?" · horários parciais":""):s.saidas?"Sem veículos ativos":"Sem movimentação no dia");
   c.append(head,k,track,details,times,note);grid.append(c);
 }
 const split=$("splitGeral");split.replaceChildren();const sum=g.split.reduce((a,b)=>a+(b.media??0),0);
 for(const [i,n] of ["Pátio até saída","Após saída do pátio até terminal"].entries()){const d=el("div","split-item"),line=el("div","split-label");line.append(el("span","",n),el("b","",dur(g.split[i].media)));const bar=barraTempo(g.split[i].media,Math.max(sum,600));bar.classList.add(i===0?"patio":"terminal");d.append(line,bar,el("small","",g.split[i].n+" intervalos confirmados"));split.append(d);}
 const pri=$("prioridades");pri.replaceChildren();
 const above=rank.filter(s=>s.excesso||s.risco).slice(0,4);if(!above.length)pri.append(el("p","", "Nenhum excesso confirmado na base."));
 for(const s of above){const line=el("div","prioridade");line.append(el("span","",s.nome),el("b",s.excesso?"num-ruim":"",s.excesso+" acima"+(s.risco?" · "+s.risco+" risco":"")));pri.append(line);}
 const ev=$("eventosDetalhe");ev.replaceChildren();
 if(g.etapas.some(x=>x.n)){ev.append(el("h2","","Etapas com horários confirmados"));["Pátio → chamada","Chamada → entrada","Entrada → pesagem","Operação","Liberação"].forEach((n,i)=>{if(g.etapas[i].n){const l=el("div","prioridade");l.append(el("span","",n),el("b","",dur(g.etapas[i].media)));ev.append(l);}});}
 else ev.append(el("h2","","Cobertura dos eventos"),el("p","","CSV não registra chamada, portaria, pesagens e NF com horários separados. O pós-pátio reúne todas essas etapas."));
 $("qualidadeTempo").textContent=g.fechados.n+" de "+g.saidas+" saídas na média · "+r.excluidosFalha+" com falha · "+r.semSaida+" sem saída/horário · "+g.aprox+" ativos com início parcialmente conhecido · "+g.semTempo+" sem espera calculável · "+r.antigos+" abertos antigos na base"+(r.pendentes?" · "+r.pendentes+" pendências":"");
 $("saude").textContent=demo?"DEMONSTRAÇÃO":problema?"Falha de leitura · última coleta":atraso?"Coleta atrasada":futuro?"Confira o relógio":r.pendentes?"Base parcial":"OneDrive · leitura local";
 $("nota").textContent=problema||"Meta de fila: 10h00 · vermelho = média acima da meta ou ativo acima de 10h · amarelo = atenção / cobertura parcial";
}

async function ler(){
 if(lendo||!handles)return false;lendo=true;const turno=epoch;
 try{
  const v=await L.ler(handles,versao);
  if(turno!==epoch)return false;
  if(!v.igual){resumo=v.resumo;versao=v.versao;}
  if(!resumo)return false;
  status("Leitura local ativa · coleta "+format.format(resumo.quando));
  return true;
 }catch(e){if(turno===epoch)status(e.message||"Não foi possível ler os CSVs. Selecione novamente.",true);return false;}
 finally{lendo=false;if(!tv)$("localEscolher").disabled=false;}
}
async function carregar(){
 try{const h=await L.store("get");epoch++;handles=h?L.validar(h):null;resumo=null;versao="";salvo=!!handles;
 if(!handles){status("No PC das TVs, abra trizy-onedrive.html e autorize os CSVs da pasta DADOS uma vez. Não é necessária chave.",true);return;}await ler();}
 catch(e){status("Não foi possível restaurar os arquivos: "+e.message,true);}
}
if(tv){document.documentElement.className=document.body.className="somente";if(!demo)addEventListener("storage",e=>{if(e.key===TrizyFonte.KEY&&TrizyFonte.fonte(localStorage)==="rede"){location.replace(TrizyFonte.url(localStorage));return;}if(e.key===L.KEY||e.key===null)carregar();});}
else{
 for(const id of ["cabecalho","ajustes","ferramentas","como"])$(id).hidden=false;
 $("localEscolher").onclick=async()=>{
  if(!window.showOpenFilePicker){status("Use Chrome ou Edge atualizado, em HTTPS.",true);return;}
  try{
   const h=L.validar(await window.showOpenFilePicker({multiple:true,types:[{description:"CSV do robô",accept:{"text/csv":[".csv"]}}]}));
   // Salva somente depois de uma leitura e validação bem-sucedidas.
   const v=await L.ler(h);await L.store("put",h);
   epoch++;handles=h;resumo=v.resumo;versao=v.versao;salvo=true;setFlag(true);status("Leitura local ativa · coleta "+format.format(resumo.quando));
  }catch(e){if(e.name!=="AbortError")status(e.message||"Não foi possível selecionar os arquivos.",true);}
 };
 $("localAutorizar").onclick=async()=>{
  try{
   if(!handles)return;
   // A solicitação é feita diretamente a partir do clique, sem pedir escrita.
   const p=await handles[0].requestPermission({mode:"read"});if(p!=="granted")throw Error("Permissão não concedida.");
   if(!(await Promise.all(handles.map(h=>h.queryPermission({mode:"read"})))).every(p=>p==="granted")){status("Selecione novamente os CSVs para autorizar todos.",true);return;}
   if(await ler()&&salvo)setFlag(true);
  }catch(e){status(e.message,true);}
 };
 $("localRemover").onclick=async()=>{try{await L.store("delete");epoch++;handles=null;resumo=null;versao="";salvo=false;setFlag(false);status("Arquivos desvinculados.");}catch(e){status(e.message,true);}};
 $("telaCheia").onclick=()=>{$("visor").requestFullscreen().catch(()=>status("Use F11 para tela cheia.",true));};
}
if(demo){
 const vals=[{a:4,s:5,m:470,e:0},{a:12,s:8,m:530,e:1},{a:6,s:3,m:650,e:1},{a:9,s:4,m:900,e:3},{a:2,s:2,m:390,e:0},{a:3,s:1,m:740,e:1},{a:0,s:0,m:null,e:0},{a:0,s:0,m:null,e:0},{a:0,s:0,m:null,e:0}];
 const stat=(n,media)=>({n,media,maior:media==null?null:media*1.3});
 const setores=FilaGestao.setores.map((nome,i)=>{const v=vals[i]||{a:0,s:0,m:null,e:0};return {nome,ativos:v.a,saidas:v.s,fechados:stat(v.s,v.m),meta:v.s?(v.m>600?50:100):null,espera:stat(v.a,v.m),excesso:v.e,risco:0,semTempo:0,aprox:0,falhas:0,fase:[0,v.a,0,0,0,0],split:[stat(v.s,v.m==null?null:v.m*.3),stat(v.s,v.m==null?null:v.m*.7)],etapas:Array.from({length:5},()=>stat(0,null))};});
 resumo={quando:Date.now(),ativos:setores.reduce((a,s)=>a+s.ativos,0),agendados:50,antigos:4,pendentes:0,semSaida:0,excluidosFalha:0,geral:{fase:[4,7,3,9,10,3],saidas:23,fechados:stat(23,590),meta:78,excesso:6,risco:0,aprox:0,semTempo:0,falhas:2,split:[stat(23,180),stat(23,410)],etapas:Array.from({length:5},()=>stat(0,null))},setores};desenhar();return;
}
carregar();setInterval(()=>{ler();desenhar();},10000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)ler();});
})();
