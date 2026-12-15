/* Leitura local, somente os dois arquivos explicitamente autorizados. */
(function(root){
"use strict";
const A="TRIZY_AGENDAMENTOS.CSV",S="TRIZY_STATUS_REAL.CSV",M="TRIZY_MOVIMENTOS.CSV",KEY="pfo.trizy.onedrive.1";
function validar(h){
 if(!Array.isArray(h)||h.length<1||h.length>3||h.some(x=>x?.kind!=="file"||typeof x.name!=="string"))throw Error("Selecione apenas os CSVs de agendamentos e, opcionalmente, status real.");
 const a=h.find(x=>x.name.toUpperCase()===A),s=h.find(x=>x.name.toUpperCase()===S),m=h.find(x=>x.name.toUpperCase()===M);
 if(!a||h.length!==1+Number(!!s)+Number(!!m))throw Error("Selecione agendamentos, status real e, se disponível, movimentos na pasta DADOS.");
 return [a,s,m].filter(Boolean);
}
const marca=fs=>fs.map(f=>[f.name,f.lastModified,f.size].join("/")).join("|");
async function ler(handles,anterior="",agora=Date.now()){
 const h=validar(handles);
 if(!(await Promise.all(h.map(x=>x.queryPermission({mode:"read"})))).every(p=>p==="granted"))throw Error("Permissão de leitura necessária. Abra a configuração no PC das TVs.");
 const pegar=()=>Promise.all(h.map(x=>x.getFile()));
 const fs=await pegar(),versao=marca(fs);
 if(versao===anterior)return {versao,igual:true};
 if(fs.some(f=>f.size===0||f.size>120*1024*1024))throw Error("CSV vazio ou acima do limite de leitura.");
 if(fs.some(f=>agora-f.lastModified>=0&&agora-f.lastModified<2500))throw Error("OneDrive está sincronizando. Aguardando o arquivo estabilizar.");
 const textos=await Promise.all(fs.map(f=>f.text()));
 const porNome=Object.fromEntries(h.map((x,i)=>[x.name.toUpperCase(),textos[i]]));
 const resumo=root.FilaPFO.calcularLocal(porNome[A],porNome[S],porNome[M]);
 if(versao!==marca(await pegar()))throw Error("O arquivo mudou durante a leitura. Tentaremos novamente.");
 return {resumo,versao,igual:false};
}
function db(){
 return new Promise((resolve,reject)=>{
   const r=indexedDB.open("pfo-trizy-local-v1",1);
   r.onupgradeneeded=()=>r.result.createObjectStore("permissoes");
   r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
   r.onblocked=()=>reject(Error("Feche as outras abas de configuração e tente novamente."));
 });
}
async function store(tipo,h){
 const d=await db();try{return await new Promise((resolve,reject)=>{
   const tx=d.transaction("permissoes",tipo==="get"?"readonly":"readwrite"),s=tx.objectStore("permissoes");
   const r=tipo==="get"?s.get("csvs"):tipo==="put"?s.put(h,"csvs"):s.delete("csvs");
   tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error("Armazenamento cancelado."));
 });}finally{d.close();}
}
root.TrizyLocal={validar,ler,store,KEY};
})(globalThis);
