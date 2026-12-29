const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("fs"),vm=require("vm");
const inicio=Date.parse("2026-12-29T15:00:00Z");
const base="https://arquivos.example.invalid";
const webp=Buffer.from("RIFFforTest-WEBP");
const slide=n=>base+"/storage/v1/object/sign/tv-slides/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa/bbbbbbbb-cccc-4ddd-aaaa-"+String(n).padStart(12,"0")+".webp?token=";
function ambiente(){
 const e={salvos:new Map(),fila:new Map(),n:0,listas:0,ativo:true,rev:0,hora:inicio,situacao:200,permissoes:0};
 const cache={keys:async()=>[...e.salvos.keys()],delete:async k=>e.salvos.delete(k),match:async k=>e.salvos.get(k)?.clone(),put:async(k,v)=>e.salvos.set(k,v)};
 const locks={request:(k,opts,f)=>{const p=(e.fila.get(k)||Promise.resolve()).then(f);e.fila.set(k,p.catch(()=>{}));return p}};
 const fetch=async u=>{
   if(u.includes("/functions/v1/")){
    const seq=++e.listas;
    const paginas=Array.from({length:19},(_,i)=>slide(i+(!i?e.rev:0))+seq);
    const item={inicio:"2026-12-29",fim:"2026-12-30",atualizado_em:new Date(inicio).toISOString(),id:"x",posicao:1,bloco:1,paginas,segundos:10};
    return Response.json({avisos:e.ativo?[item]:[]},{status:e.situacao});
   }
   if(u.includes('/rest/v1/')){e.permissoes++;return new Response(null,{status:402})}
   e.n++;return new Response(webp,{headers:{"content-type":"image/webp"}});
 };
 class Relogio extends Date {static now(){return e.hora}}
 e.janela=()=>{
  let zona,atual;
  class Imagem{
   constructor(){this.dataset={};this.style={}}
   set src(s){assert.match(s,/^blob:/);this.onload()}
   remove(){if(atual===this)atual=null}
  }
  const dom={append:x=>{atual=x},style:{},replaceChildren:()=>{atual=null}};
  const ctx=vm.createContext({Date:Relogio, URL,URLSearchParams,crypto,TextEncoder,Blob,Response,AbortController,AbortSignal,Image:Imagem,fetch,setTimeout,clearTimeout,caches:{open:async()=>cache},location:{href:"https://painel.example.invalid/?t=FFFF"},navigator:{locks},document:{createElement:()=>dom,body:{append:x=>{zona=x}}}});
  for(const f of ["cache-slides","painel","avisos"])vm.runInContext(fs.readFileSync(__dirname+"/../"+f+".js","utf8"),ctx);
  const player=ctx.AvisosTV.player({url:base},"FFFF",false);
  const bloco={id:1,grade:"2x1"};
  return {ctx,player,ler:()=>player.ler(bloco,true),mostrar:()=>player.exibir(bloco,1,[{n:1}],e.hora,"2026-12-29",()=>false),atual:()=>atual};
 };
 return e;
}
async function estabilizar(e){
 for(let i=0;i<12;i++)await new Promise(r=>setTimeout(r,1));
 await Promise.all(e.fila.values());
 await new Promise(setImmediate);
}
test("19 páginas, 2 janelas, 4 ciclos, recarga e links assinados renovados",async()=>{
 const e=ambiente(),a=e.janela(),b=e.janela();
 for(let i=0;i<76;i++){
  e.hora=inicio+i*10000;
  await Promise.all([a.ler(),b.ler()]);a.mostrar();b.mostrar();await estabilizar(e);
  for(const j of [a,b])assert.equal(j.atual()?.dataset.pagina,"x."+(i%19));
 }
 assert.equal(e.n,19);assert.equal(e.salvos.size,19);
 for(const [k,v] of e.salvos){
  assert.doesNotMatch(k,/token|bbbbbbbb|FFFF/);
  assert.equal(Buffer.from(await v.clone().arrayBuffer()).includes(webp),false);
 }
 const recarga=e.janela();
 e.hora+=10000;await recarga.ler();recarga.mostrar();await estabilizar(e);
 assert.equal(e.n,19);
 e.rev=50;e.hora+=6000;await recarga.ler();recarga.mostrar();await estabilizar(e);
 assert.equal(e.n,20);
 e.hora+=6000;e.ativo=false;await a.ler();a.mostrar();assert.equal(a.atual(),null);
 e.situacao=403;await b.ler();b.mostrar();assert.equal(b.atual(),null);
 e.hora+=180001;recarga.mostrar();assert.equal(recarga.atual(),null);
});
test("recusa chave para arquivo mutável, caminho de outro serviço ou origem diferente",()=>{
 const {ctx}=ambiente().janela(),id=ctx.PFOSlides.chave;
 assert.ok(id(slide(1)+"1",base));assert.equal(id(slide(1)+"2",base),id(slide(1)+"1",base));
 for(const u of [slide(1).split("?")[0],slide(1).replace("tv-slides","outro"),"https://outro.example.invalid/1.webp"])assert.equal(id(u,base),null);
});
test("402 aguarda dez minutos mesmo com sinais de atualização",async()=>{
 const e=ambiente(),{ctx}=e.janela();
 const el={append(){},style:{},classList:{remove(){},add(){}},replaceChildren(){},hidden:true};
 Object.assign(ctx,{location:{href:"https://painel.example.invalid/?t=ZZZZ",hash:"",search:"?t=ZZZZ"},window:{TV_CONFIG:{url:base,fuso:"America/Sao_Paulo"}},document:{getElementById:()=>el,body:el,hidden:true,querySelector:()=>null,createElement:()=>el,addEventListener(){}},addEventListener(){},setTimeout:()=>0,setInterval:()=>0});
 ctx.top=ctx.window;ctx.Filmes={iniciarPlayer:()=>null};ctx.VideoLongo={player:()=>null};
 vm.runInContext(fs.readFileSync(__dirname+"/../tv.js","utf8"),ctx);
 await new Promise(setImmediate);
 for(let i=0;i<120;i++){e.hora=inicio+1000*i;await ctx.sincronizar()}
 assert.equal(e.permissoes,1);
 e.hora+=1001;await ctx.sincronizar();assert.equal(e.permissoes,1);e.hora=inicio+600001;await ctx.sincronizar();assert.equal(e.permissoes,2);
});
