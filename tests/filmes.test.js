const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
require("../filmes.js");
const F=globalThis.Filmes;
const layout={pfo:"filme-v6",arquivo:"pfo-"+crypto.randomUUID()+".mp4",bytes:2**31,segundos:3600,selo:"a".repeat(64),grade:"2x2",intervalo:60};
const i={tipo:"montado",layout,telas:[3],parede:false,inicioLocal:1000};
test("A cópia preserva os bytes e não inclui o nome de origem",async()=>{
 const f=new File([new Uint8Array(17*1024**2).fill(25),new Uint8Array([1,5,7])],"drone.MP4");
 const partes=[];
 const d={getFileHandle:async()=>({createWritable:async()=>({write:b=>partes.push(b),close:()=>{}}),getFile:()=>new Blob(partes)})};
 const m=await F.copiar(d,f);
 assert.equal(m.bytes,f.size);assert(!m.arquivo.includes("drone"));assert(F.nomeOk(m.arquivo));
 assert.equal(partes.length,3);assert(partes.every(b=>b.size<=8*1024**2));
 assert.deepEqual(await new Blob(partes).arrayBuffer(),await f.arrayBuffer());
 await assert.rejects(F.validar(new Blob([f.slice(0,-1),"x"]),m));
});
test("Cancelar interrompe a escrita",async()=>{
 const ac=new AbortController();let cancelou=false;
 const d={getFileHandle:async()=>({createWritable:async()=>({write:()=>ac.abort(),abort:async()=>{cancelou=true}})})};
 await assert.rejects(F.copiar(d,new File(["vídeo"],"a.mp4"),()=>{},ac.signal),{name:"AbortError"});
 assert(cancelou);
});
test("Somente arquivo de mídia válido e pasta dedicada",async()=>{
 assert(!F.valida({...layout,arquivo:"../"+layout.arquivo}));
 assert.throws(()=>F.formato({name:"a.exe",size:5}));
 assert.throws(()=>F.formato({name:"a.mov",size:8*1024**3+1}));
 globalThis.showDirectoryPicker=async()=>({name:"Documentos"});
 try{await assert.rejects(F.escolher(),/TV-PFO/)}finally{delete globalThis.showDirectoryPicker}
});
test("Destino individual e grade correta para panorama",()=>{
 assert(F.destino(i,3,"2x2"));assert(!F.destino(i,1,"2x2"));
 const p={...i,parede:true,telas:[]};
 assert(F.destino(p,1,"2x2"));assert(!F.destino(p,1,"2x1"));
 assert(!F.destino(p,0,"2x2"));
 assert.equal(F.posicao({grade:"2x2"},3),"Inferior esquerda");
 assert.equal(F.posicao({grade:"3x1"},2),"Centro");
});
test("Uma hora inteira, pausa de 60 s e reinício",()=>{
 assert.equal(F.plano([i],999,true),null);
 assert.equal(F.plano([i],3600999,true).ms,3599999);
 assert.equal(F.plano([i],3601000,true),null);
 assert.equal(F.plano([i],3661000,true).ms,0);
 assert.equal(F.plano([i],3601000,false).ms,0);
});
test("Fila de vídeos contínuos e sem intervalos",()=>{
 const j={...i,layout:{...layout,intervalo:0}};
 const k={...j,id:2};
 assert.equal(F.plano([j,k],3601000,true).i.id,2);
 assert.equal(F.plano([j,k],7201000,true).i,j);
 assert.equal(F.plano([],1,false),null);
});
test("Controles de acesso e componentes dos diálogos",()=>{
 const ler=p=>fs.readFileSync(require.resolve("../"+p),"utf8");
 const html=ler("admin.html"),js=ler("gestao-tv.js");
 const ids=Array.from(html.matchAll(/\sid="([^"]+)"/g),m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 for(const [,id] of js.matchAll(/\$\("([^"]+)"\)/g))assert(ids.includes(id),id);
 assert.match(ler("admin.js"),/acessoVideo\.data\?\.dono===true/);
 assert.match(js,/sb\.rpc\("tv_is_admin"\)/);
 assert.match(js,/if\(cancelar\|\|!donoVideo\)return/);
});
