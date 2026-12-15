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
function desenhar(){
 const r=resumo,atraso=r&&Date.now()-r.quando>35*60000,futuro=r&&r.quando-Date.now()>300000;
 $("numeros").hidden=!r;$("espera").hidden=!!r;
 $("hora").textContent=demo?"PRÉVIA · DADOS ILUSTRATIVOS":r?"Coleta · "+format.format(r.quando):"OneDrive · aguardando leitura";
 $("saude").classList.toggle("aviso",!!(!r||problema||atraso||futuro||r?.pendentes));
 $("visor").classList.toggle("ultimo",!!(r&&(problema||atraso||futuro)));
 if(!r){$("esperaTitulo").textContent="Aguardando dados do OneDrive";$("motivo").textContent=problema||"No PC das TVs, abra trizy-onedrive.html e selecione os CSVs da pasta DADOS.";$("saude").textContent="Sem dados válidos";$("nota").textContent="";return;}
 const total=r.etapas.reduce((s,n)=>s+n,0),t=r.tempos;
 $("total").textContent=r.semPlaca&&!r.caminhoes||!total&&r.pendentes?"—":String(r.caminhoes);
 $("nomeTotal").textContent=r.semPlaca?"Placas identificadas":"Caminhões na fila";$("notaTotal").textContent=r.semPlaca?r.semPlaca+" sem placa válida":"Inclui aguardando janela";
 $("ativas").textContent=total;$("ativaNota").textContent=(t?.aguardando||0)+" antes da janela";
 $("falhasTotal").textContent=r.falhas;$("pendentesTotal").textContent=r.antigos??"—";$("pendenciaNota").textContent="3 dias ou mais · "+r.pendentes+" leituras pendentes";
 document.querySelectorAll(".etapas article").forEach((el,i)=>{el.querySelector("b").textContent=r.etapas[i]??0;const p=el.querySelector("progress");p.max=Math.max(1,total);p.value=r.etapas[i]??0;const avg=t?.faseAtual?.[i];el.querySelector(".fase-media").textContent=i===0?"Antes da janela":avg?.n?"Média atual: "+dur(avg.media):"Média atual: —";});
 $("filaMedia").textContent=dur(t?.mediaSaida);$("filaAmostra").textContent=t?.nSaidas?t.nSaidas+" saídas válidas · meta 10h":"Sem horários suficientes";$("filaMedia").classList.toggle("critico",(t?.mediaSaida??0)>600);
 $("filaMeta").textContent=t?.meta==null?"—":Math.round(t.meta)+"%";$("filaMeta").classList.toggle("critico",t?.meta!=null&&t.meta<100);
 $("esperaMedia").textContent=dur(t?.mediaEspera);$("esperaAmostra").textContent=t?.nEspera?t.nEspera+" veículos com horário":"Sem horários suficientes";
 const tem=Array.isArray(r.produtos),tbody=$("produtosLinhas"),corpoEtapas=$("setoresLinhas");$("produtosTabela").hidden=!tem;$("setoresEtapas").hidden=!tem;$("semProdutos").hidden=tem;tbody.replaceChildren();corpoEtapas.replaceChildren();
 const add=(tr,v,j,classe="")=>{const td=document.createElement(j===0?"th":"td");td.textContent=String(v);if(classe)td.className=classe;tr.append(td);return td;};
 const pct=n=>n==null?"—":Math.round(n)+"%";
 const ranking=tem?r.produtos.map((p,i)=>({i,p,n:p.reduce((a,b)=>a+b,0),k:t?.produtos?.[i]})).filter(x=>x.n||x.k?.saidas).sort((a,b)=>(b.k?.media??-1)-(a.k?.media??-1)||b.n-a.n):[];
 const pior=ranking.find(x=>x.k?.media!=null);
 const destaque=$("piorSetor");destaque.classList.toggle("fora",!!pior&&pior.k.media>600);
 destaque.textContent=pior?"Maior fila média: "+FilaPFO.produtos[pior.i]+" · "+dur(pior.k.media)+" · "+pior.k.saidas+" saída(s) válida(s) · "+(pior.k.media>600?dur(pior.k.media-600)+" acima da meta":"dentro da meta"):"Sem amostra válida para classificar os setores.";
 for(const x of ranking){const k=x.k,tr=document.createElement("tr");[FilaPFO.produtos[x.i],x.n,k?.saidas??"—",dur(k?.media),pct(k?.meta),dur(k?.maior)].forEach((v,j)=>add(tr,v,j,j===3&&k?.media!=null?(k.media>600?"num-ruim":"num-bom"):j===5&&(k?.maior??0)>600?"num-ruim":""));tbody.append(tr);
 const te=document.createElement("tr");const max=Math.max(0,...(k?.etapas||[]).map(e=>e.media??0));add(te,FilaPFO.produtos[x.i],0);for(let i=0;i<5;i++){const e=k?.etapas?.[i],td=add(te,dur(e?.media),i+1,e?.media!=null&&e.media===max&&max>0?"gargalo":"");if(e?.n)td.title=e.n+" intervalo(s) válido(s)";}corpoEtapas.append(te);}
 if(tem&&!ranking.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=6;td.textContent="Nenhuma operação com dados disponíveis.";tr.append(td);tbody.append(tr);}
 $("semProdutos").textContent="Coluna de setor / produto não reconhecida no CSV. Os totais gerais continuam disponíveis.";
 const etapas=$("temposEtapa");etapas.replaceChildren();
 const labels=["Pátio / chamada","Chamada → entrada","Entrada → pesagem","Operação","Liberação / saída"];
 labels.forEach((nome,i)=>{const r=t?.etapas[i],linha=document.createElement("div");linha.className="tempo-linha";const label=document.createElement("span"),p=document.createElement("progress"),v=document.createElement("b");label.textContent=nome;p.max=Math.max(600,...(t?.etapas||[]).map(x=>x.media||0));p.value=r?.media??0;v.textContent=dur(r?.media);if(r?.n)label.title=r.n+" intervalo(s) válido(s)";linha.append(label,p,v);etapas.append(linha);});
 const trend=$("tendencia");trend.replaceChildren();const horas=t?.horas||[],max=Math.max(600,...horas.map(h=>h.media||0));
 for(let i=0;i<24;i++){const box=document.createElement("div"),bar=document.createElement("progress"),lab=document.createElement("span");box.className="hora-barra";bar.max=max;bar.value=horas[i]?.media||0;bar.classList.toggle("acima",(horas[i]?.media??0)>600);bar.setAttribute("aria-label",i+"h: "+dur(horas[i]?.media));lab.textContent=i%4===0?i+"h":"";box.append(bar,lab);trend.append(box);}
 $("qualidadeTempo").textContent=t?.nSaidas||t?.nEspera?((t?.semHorario||0)+" saídas excluídas · "+(t?.abertosSemHorario||0)+" ativos sem horário · "+r.pendentes+" pendências"):"Horários de chegada, janela e saída não encontrados. Se necessário, autorize também TRIZY_MOVIMENTOS.csv.";
 $("saude").textContent=demo?"Demonstração · sem dados reais":problema?"Falha de leitura · última coleta":futuro?"Confira o relógio":atraso?"Coleta atrasada":r.pendentes?"Fila parcial":"OneDrive · leitura local";
 $("nota").textContent=problema||"Meta: 10h · fonte: Trizy / CSVs locais";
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
if(demo){const p=[[0,1,0,1,2,0],[2,3,2,2,6,2],[0,1,0,1,2,1],[0,2,2,1,3,1],[0,0,0,1,2,1],[0,0,0,0,0,0],[0,0,0,0,0,0],[0,0,0,0,0,0]],a=p[0].map((_,i)=>p.reduce((s,r)=>s+r[i],0));resumo={quando:Date.now(),caminhoes:a.reduce((s,v)=>s+v,0),etapas:a,falhas:3,antigos:12,pendentes:2,semPlaca:0,produtos:p,tempos:{aguardando:2,mediaSaida:575,meta:86,mediaEspera:310,nSaidas:21,nEspera:37,semHorario:0,abertosSemHorario:0,etapas:[287,31,47,140,70].map(media=>({media,n:21})),faseAtual:[null,180,35,70,120,42].map(media=>({media,n:media==null?0:4})),horas:Array.from({length:24},(_,i)=>({media:i>=6&&i<19?390+(i%5)*65:null,n:i>=6&&i<19?2:0})),produtos:Array.from({length:8},(_,i)=>({saidas:i<5?i+2:0,maior:i<5?380+i*71:null,media:i<5?390+i*80:null,meta:i<5?100-i*12:null,etapas:[160+i*20,30,50,115+i*12,35].map(media=>({media,n:i<5?i+2:0}))}))}};desenhar();return;}
carregar();setInterval(()=>{ler();desenhar();},10000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)ler();});
})();
