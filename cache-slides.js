// Conteúdo assinado. A chave do cache só é conhecida após obter a lista autorizada.
// Não persistir URLs assinadas, códigos de tela nem imagens em claro.
(() => {
  "use strict";
  const nome="pfo-slides-v1", validade=604800000, max=5242880;
  const sha=texto=>crypto.subtle.digest("SHA-256",new TextEncoder().encode(texto));
  const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,"0")).join("");
  const id=x=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.webp$/i.test(x);
  function chave(url,base) {
    try {
      const u=new URL(url), partes=u.pathname.split("/");
      if(u.origin!==new URL(base).origin||u.username||u.password||
         !u.pathname.startsWith("/storage/v1/object/sign/tv-slides/")||
         !u.searchParams.has("token")||partes.length!==8||
         !/^[a-f0-9-]{36}$/i.test(partes[6])||!id(partes[7]))return null;
      return u.origin+u.pathname;
    } catch {return null}
  }
  async function limparDisco(cache){
    const itens=await cache.keys();
    let total=0;
    for(const item of itens.reverse()){
      const r=await cache.match(item);
      if(!r)continue;
      const n=Number(r.headers.get("X-Bytes"));
      if(!(Number(r.headers.get("X-Ate"))>Date.now())||!n||total+n>64*1024*1024)
        await cache.delete(item);
      else total+=n;
    }
  }
  let proxima=0;
  async function buscar(k,url,sinal){
    const baixar=async()=>{
      const r=await fetch(url,{signal:sinal,credentials:"omit",referrerPolicy:"no-referrer",
        redirect:"error",cache:"no-store"});
      if(!r.ok||!/^image\/webp\b/i.test(r.headers.get("content-type")||"")||
         Number(r.headers.get("content-length"))>max)throw Error("Slide indisponível");
      const b=await r.blob();
      if(!b.size||b.size>max)throw Error("Slide inválido");
      return b;
    };
    if(!globalThis.caches||!globalThis.crypto?.subtle)return baixar();
    let cache, endereco, key;
    try {
      cache=await caches.open(nome);
      if(Date.now()>proxima){
        proxima=Date.now()+3600000;
        limparDisco(cache).catch(()=>{});
      }
      endereco=new URL("./.pfo/"+hex(await sha("id/v1/"+k)),location.href).href;
      key=await crypto.subtle.importKey("raw",await sha("conteudo/v1/"+k),"AES-GCM",false,["encrypt","decrypt"]);
    }catch{return baixar()}
    async function carregar(){
      if(sinal.aborted)throw Error("Cancelado");
      try{
        const r=await cache.match(endereco);
        if(r&&Number(r.headers.get("X-Ate"))>Date.now()){
          const a=new Uint8Array(await r.arrayBuffer());
          const b=await crypto.subtle.decrypt({name:"AES-GCM",iv:a.slice(0,12)},key,a.slice(12));
          return new Blob([b],{type:"image/webp"});
        }
      }catch{ /* Cópia corrompida. Obter de novo usando o link vigente. */ }
      const b=await baixar();
      try{
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,await b.arrayBuffer());
        if(!sinal.aborted)await cache.put(endereco,new Response(new Blob([iv,bytes]),{headers:{
          "X-Ate":String(Date.now()+validade),"X-Bytes":String(b.size)}}));
      }catch{ /* Um navegador sem espaço ainda pode exibir o slide em memória. */ }
      return b;
    }
    return navigator.locks?.request?navigator.locks.request(endereco,{signal:sinal},carregar):carregar();
  }
  function criar(base){
    const lotes=new Map();
    let links=new Map();
    function ajustar(paginas){
      links=new Map(paginas.map(u=>[chave(u,base)||u,u]));
      for(const [k,item] of lotes){
        if(links.has(k))continue;
        lotes.delete(k);item.abort.abort();
        if(item.obj)URL.revokeObjectURL(item.obj);
      }
    }
    function obter(url){
      const k=chave(url,base);
      if(!links.has(k||url))return Promise.reject(Error("Slide fora da programação"));
      if(!k)return Promise.resolve(url);
      const atual=lotes.get(k);
      if(atual&&(!atual.retry||Date.now()<atual.retry))return atual.p;
      const item={abort:new AbortController()};
      lotes.set(k,item);
      const t=setTimeout(()=>item.abort.abort(),20000);
      item.p=buscar(k,links.get(k),item.abort.signal).then(b=>{
        if(lotes.get(k)!==item||item.abort.signal.aborted)throw Error("Slide expirado");
        return item.obj=URL.createObjectURL(b);
      }).catch(e=>{item.retry=Date.now()+60000;throw e}).finally(()=>clearTimeout(t));
      return item.p;
    }
    return {ajustar,obter,id:url=>chave(url,base)||url};
  }
  globalThis.PFOSlides={criar,chave};
})();
