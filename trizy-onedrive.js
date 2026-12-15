(() => {
"use strict";
const $=id=>document.getElementById(id),tv=new URLSearchParams(location.search).has("tv"),L=TrizyLocal;
if(window!==window.top){try{if(!tv||parent.location.origin!==location.origin)return;}catch{return;}}
const format=new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"});
let handles=null,resumo=null,versao="",lendo=false,epoch=0,problema="",salvo=false;
const setFlag=on=>{if(on)localStorage.setItem(L.KEY,"1:"+Date.now());else localStorage.removeItem(L.KEY);};
function status(msg,erro=false){
 problema=erro?msg:"";
 if(!tv){$("localEstado").textContent=msg;$("estado").classList.toggle("ok",!erro&&!!resumo);$("erro").hidden=!erro;$("erro").textContent=erro?msg:"";$("localAutorizar").hidden=!handles||!erro;$("localRemover").hidden=!handles;$("localEscolher").disabled=lendo;}
 desenhar();
}
function desenhar(){
 const r=resumo,atraso=r&&Date.now()-r.quando>35*60000,futuro=r&&r.quando-Date.now()>300000;
 $("numeros").hidden=!r;$("espera").hidden=!!r;
 $("hora").textContent=r?"Coleta · "+format.format(r.quando):"OneDrive · aguardando leitura";
 $("saude").classList.toggle("aviso",!!(!r||problema||atraso||futuro||r?.pendentes));
 $("visor").classList.toggle("ultimo",!!(r&&(problema||atraso||futuro)));
 if(!r){$("esperaTitulo").textContent="Aguardando dados do OneDrive";$("motivo").textContent=problema||"No PC das TVs, abra trizy-onedrive.html e selecione os CSVs da pasta DADOS.";$("saude").textContent="Sem dados válidos";$("nota").textContent="";return;}
 const total=r.etapas.reduce((s,n)=>s+n,0);
 $("total").textContent=r.semPlaca&&!r.caminhoes||!total&&r.pendentes?"—":String(r.caminhoes);
 $("nomeTotal").textContent=r.semPlaca?"Placas identificadas":"Caminhões na fila";$("notaTotal").textContent=r.semPlaca?r.semPlaca+" sem placa válida":"Placas distintas";
 $("ativas").textContent=total;$("falhasTotal").textContent=r.falhas;$("pendentesTotal").textContent=r.pendentes;
 document.querySelectorAll(".etapas article").forEach((el,i)=>{el.querySelector("b").textContent=r.etapas[i];const p=el.querySelector("progress");p.max=Math.max(1,total);p.value=r.etapas[i];});
 const tem=Array.isArray(r.produtos),tbody=$("produtosLinhas");$("produtosTabela").hidden=!tem;$("semProdutos").hidden=tem;tbody.replaceChildren();
 if(tem)r.produtos.forEach((p,i)=>{const soma=p.reduce((a,b)=>a+b,0);if(!soma)return;const tr=document.createElement("tr");[FilaPFO.produtos[i],...p,soma].forEach((v,j)=>{const td=document.createElement(j===0?"th":"td");td.textContent=String(v);tr.append(td);});tbody.append(tr);});
 if(tem&&!total){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=7;td.textContent="Nenhum agendamento ativo.";tr.append(td);tbody.append(tr);}
 $("semProdutos").textContent="Coluna de produto não reconhecida no CSV. Os totais por etapa estão disponíveis.";
 $("saude").textContent=problema?"Falha de leitura · última coleta":futuro?"Confira o relógio":atraso?"Coleta atrasada":r.pendentes?"Fila parcial":"OneDrive · leitura local";
 $("nota").textContent=problema||"Atualização automática · origem: CSVs do robô";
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
 if(!handles){status("Selecione os CSVs no PC das TVs.",true);return;}await ler();}
 catch(e){status("Não foi possível restaurar os arquivos: "+e.message,true);}
}
if(tv){document.documentElement.className=document.body.className="somente";addEventListener("storage",e=>{if(e.key===L.KEY||e.key===null)carregar();});}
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
   if(handles[1]&&await handles[1].queryPermission({mode:"read"})!=="granted"){status("Selecione os dois CSVs novamente para autorizar ambos.",true);return;}
   if(await ler()&&salvo)setFlag(true);
  }catch(e){status(e.message,true);}
 };
 $("localRemover").onclick=async()=>{try{await L.store("delete");epoch++;handles=null;resumo=null;versao="";salvo=false;setFlag(false);status("Arquivos desvinculados.");}catch(e){status(e.message,true);}};
 $("telaCheia").onclick=()=>{$("visor").requestFullscreen().catch(()=>status("Use F11 para tela cheia.",true));};
}
carregar();setInterval(()=>{ler();desenhar();},10000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)ler();});
})();
