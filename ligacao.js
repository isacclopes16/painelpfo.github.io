/* Negociação pelo Realtime. Somente oferta e resposta cifradas.
   Os totais usam exclusivamente o canal de dados direto, sem servidores ICE. */
(() => {
  "use strict";
  const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
  const segredo=()=>hex(crypto.getRandomValues(new Uint8Array(16)));
  const normalizar=s=>s.trim().toLowerCase().replace(/[\s-]/g,"");
  const valido=s=>/^[0-9a-f]{32}$/.test(s);
  const hash=s=>crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));
  const esperar=ms=>new Promise(ok=>setTimeout(ok,ms));
  function somenteDados(s) {
    return typeof s==="string" && s.length<20000 && /^m=application .*webrtc-datachannel/m.test(s) &&
      (s.match(/^m=/gm)||[]).length===1 && /^a=candidate:/m.test(s) &&
      s.split(/\r?\n/).filter(l=>l.startsWith("a=candidate:")).every(l=>l.includes(" typ host "));
  }
  async function descricao(pc,tipo) {
    await pc.setLocalDescription(tipo==="offer"?await pc.createOffer():await pc.createAnswer());
    if (pc.iceGatheringState!=="complete") {
      await Promise.race([new Promise(ok=>{
        pc.onicegatheringstatechange=()=>{ if(pc.iceGatheringState==="complete") ok(); };
      }),esperar(5000)]);
    }
    const s=pc.localDescription?.sdp;
    if (!somenteDados(s)) throw new Error("sem-rota");
    return s;
  }
  async function iniciar({chave,origem,estado,dados}) {
    if(!valido(chave) || !globalThis.crypto?.subtle || !globalThis.RTCPeerConnection || !globalThis.supabase)
      throw new Error("indisponivel");
    const canalId=hex(await hash("pfo.trizy.canal.v1."+chave));
    const k=btoa(String.fromCharCode(...new Uint8Array(await hash("pfo.trizy.sinal.v1."+chave))));
    const cfg=window.TV_CONFIG;
    const sb=supabase.createClient(cfg.url,cfg.key,{auth:{persistSession:false,detectSessionInUrl:false,
      autoRefreshToken:false,storageKey:"pfo-trizy-conexao"}});
    const canal=sb.channel("pfo-fila-"+canalId);
    const pares=new Map(), vistos=new Map();
    let ativo=true, sinal=false, pacote='{"resumo":null,"falha":false}', atual="", tentarEm=0;
    const abertos=()=>[...pares.values()].filter(p=>p.dc?.readyState==="open").length;
    function informar(texto) {
      if(!ativo) return;
      const n=abertos();
      estado(n,n?origem?n+" "+(n===1?"tela conectada":"telas conectadas"):"Conexão direta ativa":
        texto || (sinal?origem?"Aguardando as TVs":"Procurando o PC do robô…":"Aguardando acesso ao Supabase Realtime…"));
    }
    async function negociar(id,tipo,sdp) {
      if (!ativo || !sinal || !pares.has(id) || !somenteDados(sdp)) return;
      const envelope=await PFO.cifrar(k,JSON.stringify({id,tipo,sdp,hora:Date.now()}));
      if (!ativo || !sinal || !pares.has(id)) return;
      const ok=await canal.send({type:"broadcast",event:"ligar",payload:{envelope}});
      if(ok!=="ok") informar("Sem sinal de pareamento. Verifique a rede.");
    }
    function remover(id,erro) {
      const p=pares.get(id);
      if(!p) return;
      pares.delete(id);
      if(atual===id) atual="";
      p.pc.close();
      informar(erro);
    }
    function enviar(p) {
      if(!ativo || !origem || !pacote || p.dc?.readyState!=="open" || p.dc.bufferedAmount>16384) return;
      try{p.dc.send(pacote);}catch{remover(p.id);}
    }
    function novo(id) {
      const pc=new RTCPeerConnection({iceServers:[]});
      const p={id,pc,dc:null,desde:Date.now(),ultimo:Date.now()};
      pares.set(id,p);
      pc.onconnectionstatechange=()=>{
        if(["failed","closed"].includes(pc.connectionState)) remover(id,"Conexão direta indisponível. Nova tentativa automática.");
      };
      function preparar(dc) {
        if(dc.label!=="fila-pfo-v1" || p.dc || !pares.has(id)) {dc.close();return;}
        p.dc=dc;
        dc.onopen=()=>{p.ultimo=Date.now();informar();enviar(p);};
        dc.onclose=()=>remover(id);
        dc.onerror=()=>remover(id);
        if(!origem) dc.onmessage=ev=>{
          if(!ativo || atual!==id || typeof ev.data!=="string" || ev.data.length>512) return;
          try {
            const r=JSON.parse(ev.data);
            if((r.resumo!==null && !FilaPFO.valido(r.resumo)) || typeof r.falha!=="boolean") return;
            p.ultimo=Date.now();
            dados(r.resumo,r.falha);
          } catch {}
        };
      }
      if (origem) pc.ondatachannel=e=>preparar(e.channel);
      else preparar(pc.createDataChannel("fila-pfo-v1"));
      return p;
    }
    async function tentar() {
      if (!ativo || origem || !sinal || atual || Date.now()<tentarEm) return;
      const id=atual=segredo();
      tentarEm=Date.now()+15000;
      try {
        const p=novo(id);
        const sdp=await descricao(p.pc,"offer");
        await negociar(id,"offer",sdp);
      } catch {
        if(atual===id) atual="";
        remover(id,"Não foi possível iniciar a conexão local. Verifique o WebRTC com a TI.");
      }
    }
    canal.on("broadcast",{event:"ligar"},async({payload})=>{
      if(!ativo || typeof payload?.envelope!=="string" || payload.envelope.length>32000) return;
      let m;
      try{m=JSON.parse(await PFO.decifrar(k,payload.envelope));}catch{return;}
      if(!ativo || !m || !valido(m.id) || !Number.isSafeInteger(m.hora) || Math.abs(Date.now()-m.hora)>120000 ||
        !somenteDados(m.sdp) || vistos.has(m.id) || m.tipo!==(origem?"offer":"answer")) return;
      if(origem ? pares.size>=10 : m.id!==atual || !pares.has(m.id)) return;
      vistos.set(m.id,Date.now());
      try {
        const p=origem?novo(m.id):pares.get(m.id);
        await p.pc.setRemoteDescription({type:m.tipo,sdp:m.sdp});
        if(origem) {
          const sdp=await descricao(p.pc,"answer");
          await negociar(m.id,"answer",sdp);
        }
      } catch {remover(m.id,"Falha na conexão direta. Nova tentativa automática.");}
    });
    canal.subscribe(status=>{
      if(!ativo) return;
      sinal=status==="SUBSCRIBED";
      informar(); tentar();
    });
    const timer=setInterval(()=>{
      const agora=Date.now();
      for(const [id,t] of vistos) if(agora-t>250000) vistos.delete(id);
      for(const [id,p] of pares) {
        if(p.dc?.readyState==="open") {
          if(!origem && agora-p.ultimo>75000) remover(id,"Sem resposta do PC do robô. Reconectando…");
          else if(origem && agora-p.ultimo>=12000) {enviar(p);p.ultimo=agora;}
        } else if(agora-p.desde>14000) {
          remover(id,origem?"Sem conexão direta com as TVs. Confira a rede.":"Sem conexão. Confira a chave e a rede dos dois PCs. Tentando novamente…");
        }
      }
      tentar();
    },2000);
    return {
      atualizar(resumo,falha=false) {
        if(!origem || !FilaPFO.valido(resumo)) return;
        pacote=JSON.stringify({resumo,falha:!!falha});
        for(const p of pares.values()) enviar(p);
      },
      parar() {
        ativo=false; clearInterval(timer);
        for(const id of pares.keys()) remover(id);
        sb.removeChannel(canal).catch(()=>{}).finally(()=>sb.realtime.disconnect());
      }
    };
  }
  globalThis.RedeFila={iniciar,segredo,normalizar,valido};
})();
