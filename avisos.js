// Comunicação por dispositivo. O espelho e o panorama são aplicados somente à programação de fundo.
(()=>{
  function selecionar(lista,pos,agora,hoje,base){
    const fila=lista.filter(i=>i.posicao===pos&&i.inicio<=hoje&&i.fim>=hoje&&i.paginas?.length);
    if(!fila.length)return null;
    const duracao=i=>i.segundos*1000*i.paginas.length;
    const total=fila.reduce((s,i)=>s+duracao(i),base?60000:0);
    const inicio=Math.max(Date.parse(fila[0].atualizado_em),Date.parse(fila[0].inicio+"T00:00:00-03:00"));
    let ms=Math.max(0,agora-inicio)%total;
    for(const i of fila){
      if(ms<duracao(i)){
        const n=Math.floor(ms/(1000*i.segundos));
        return {id:i.id+"."+n,url:i.paginas[n],proxima:i.paginas[n+1]};
      }
      ms-=duracao(i);
    }
    return null;
  }
  // Chave pública de exibição (anon), validada pelo gateway. Não é uma sessão de gestor.
  const visitante="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhjbWNzb2huenNzZ3ZsY2Jibm5pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE2ODI2ODAsImV4cCI6MjA5NzI1ODY4MH0.J5QZyvuYEm6NldE9YgLOv609nQiAEufOuNCgnerQNJs";
  function player(cfg,codigo,previa){
    const el=document.createElement("div");el.id="boletins";document.body.append(el);
    let itens=[],ref="",ultima=0,buscando=false,versao=0,expira=0;
    const imagens=new Map(),acervo=PFOSlides.criar(cfg.url);
    let proxima=0;
    function limpar(){
      ref="";versao++;ultima=0;proxima=0;expira=0;itens=[];imagens.clear();el.replaceChildren();acervo.ajustar([]);
    }
    function guardar(dados){
      itens=dados.filter(i=>i.bloco===ref&&i.paginas.every(p=>typeof p==="string"&&p.startsWith(cfg.url+"/storage/v1/")));
      acervo.ajustar(itens.flatMap(i=>i.paginas));
      expira=Date.now()+180000;
    }
    if(previa&&window!==parent)addEventListener("message",e=>{
      if(e.origin===location.origin&&e.source===parent&&e.data?.tipo==="previaAvisos"&&e.data.ref===ref)guardar(e.data.avisos);
    });
    async function ler(bloco,forcar=false){
      if(ref!==bloco.id){limpar();ref=bloco.id}
      if(buscando||Date.now()<proxima||Date.now()-ultima<(forcar?5000:55000))return;
      ultima=Date.now();
      if(previa&&window!==parent){parent.postMessage({tipo:"consultarAvisos",ref},location.origin);return}
      if(!codigo)return;
      const v=versao;buscando=true;
      try{
        const r=await fetch(cfg.url+"/functions/v1/tv-painel",{method:"POST",headers:{"Content-Type":"application/json",apikey:visitante,Authorization:"Bearer "+visitante},
          body:JSON.stringify({acao:"exibir",codigo}),signal:AbortSignal.timeout(12000),cache:"no-store"});
        if(!r.ok){
          if(v===versao){
            if([401,403,404].includes(r.status))guardar([]);
            if([402,429].includes(r.status))proxima=Date.now()+120000;
          }
          throw Error();
        }
        const dados=await r.json();
        if(v===versao)guardar(dados.avisos);
      }catch{if(v===versao)ultima=Date.now()-25000}
      finally{buscando=false}
    }
    function exibir(bloco,pos,zonas,agora,hoje,base){
      if(agora>=expira&&itens.length){itens=[];acervo.ajustar([])}
      if(!itens.length&&!imagens.size)return;
      const {c,r}=PFO.grade(bloco.grade);
      el.style.gridTemplateColumns="repeat("+(pos?1:c)+",1fr)";
      el.style.gridTemplateRows="repeat("+(pos?1:r)+",1fr)";
      for(const z of zonas){
        const a=agora<expira&&selecionar(itens,z.n,agora,hoje,base(z.n));
        const atual=imagens.get(z.n);
        if(!a){atual?.remove();imagens.delete(z.n);continue}
        const rota=acervo.id(a.url);
        if(atual?.dataset.pagina===a.id&&atual._rota===rota)continue;
        const img=new Image();
        img.dataset.pagina=a.id;img._rota=rota;
        img.style.gridColumn=pos?1:1+(z.n-1)%c;
        img.style.gridRow=pos?1:1+Math.floor((z.n-1)/c);
        atual?.remove();imagens.set(z.n,img);
        const valido=()=>imagens.get(z.n)===img&&Date.now()<expira;
        img.onload=()=>{if(valido())el.append(img)};
        img.onerror=()=>{if(valido())setTimeout(()=>{
          if(imagens.get(z.n)===img)imagens.delete(z.n);
        },30000)};
        acervo.obter(a.url).then(src=>{if(valido())img.src=src}).catch(img.onerror);
        if(a.proxima)acervo.obter(a.proxima).catch(()=>{});
      }
    }
    return {limpar,ler,exibir,confirmar(){if(itens.length)expira=Date.now()+180000},receber(b,a){ref=b.id;if(!previa)guardar(a||[])}};
  }
  globalThis.AvisosTV={selecionar,player};
})();
