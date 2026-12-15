/* A única parte pública da solicitação é a chave efêmera do painel e uma
 * prova cifrada. Cada janela gera outro par de chaves. O PIN é calculado
 * localmente e serve para conferir o destinatário, nunca para cifrar a chave.
 */
(() => {
  "use strict";
  const algoritmo={name:"ECDH",namedCurve:"P-256"};
  const utf8=new TextEncoder();
  const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  const bytes=s=>Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
  const ehPedido=i=>i.tipo==="montado" && i.layout?.pfo==="acesso-v4" && !i.parede && !i.telas?.length;
  const publica=s=>typeof s==="string" && /^B[A-Za-z0-9_-]{86}$/.test(s);
  const pacote=s=>typeof s==="string" && s.length<512 && /^pfo1\.[\w-]{16}\.[\w-]+$/.test(s);
  const segredo=s=>typeof s==="string" && /^[\w-]{43}$/.test(s);
  const valido=(q,agora=Date.now())=>!!q && segredo(q.sessao) && publica(q.painel) && pacote(q.prova) &&
    Number.isSafeInteger(q.ate) && q.ate>agora && q.ate-agora<=210000;
  const contexto=(q,b,p,c)=>["pfo-v4",q.sessao,q.painel,q.ate,b,p,c].join(".");
  async function par(){
    const chaves=await crypto.subtle.generateKey(algoritmo,false,["deriveBits"]);
    return {privada:chaves.privateKey,publica:b64(await crypto.subtle.exportKey("raw",chaves.publicKey))};
  }
  async function abrir(s){
    if(!segredo(s)) throw Error("Chave do bloco indisponível.");
    const admin=await par(), sessao=PFO.gerarChave();
    const prova=await PFO.cifrar(s,"bloco."+sessao);
    return {admin,pedido:{pfo:"acesso-v4",painel:admin.publica,sessao,prova,ate:Date.now()+180000,elementos:[]}};
  }
  async function confere(q,s){
    if(!valido(q)||!segredo(s))return false;
    try{return await PFO.decifrar(s,q.prova)==="bloco."+q.sessao;}catch{return false;}
  }
  async function combinar(local,outra,q,b,p,c){
    if(!valido(q)||!publica(outra)||outra===local.publica||
        (local.publica!==q.painel && outra!==q.painel)) throw Error("Pedido inválido.");
    const chave=await crypto.subtle.importKey("raw",bytes(outra),algoritmo,false,[]);
    const tv=local.publica===q.painel?outra:local.publica;
    const bits=await crypto.subtle.deriveBits({name:"ECDH",public:chave},local.privada,256);
    const fonte=await crypto.subtle.importKey("raw",bits,"HKDF",false,["deriveBits"]);
    const info=utf8.encode(contexto(q,b,p,c)+"."+tv);
    const material=await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt:bytes(q.sessao),info},fonte,288);
    return {chave:b64(material.slice(0,32)),pin:String(new DataView(material).getUint32(32)%1000000).padStart(6,"0")};
  }
  function canal(cliente,q,mensagem,estado) {
    let pronto=false, fechado=false;
    const recurso=cliente.channel("pfo-acesso-"+q.sessao,{config:{broadcast:{self:false,ack:true}}});
    recurso.on("broadcast",{event:"pfo"},({payload:m})=>{
      if(fechado || !valido(q) || !m || !Number.isInteger(m.pos) || m.pos<1 || m.pos>8) return;
      Promise.resolve(mensagem(m)).catch(()=>{});
    });
    recurso.subscribe(status=>{
      if(fechado) return;
      pronto=status==="SUBSCRIBED";
      estado(pronto);
    });
    return {
      async emitir(payload){
        if(!pronto || fechado || !valido(q)) return false;
        try{return await recurso.send({type:"broadcast",event:"pfo",payload})==="ok";}catch{return false;}
      },
      fechar(){
        if(fechado)return;
        fechado=true;
        cliente.removeChannel(recurso).catch(()=>{});
      }
    };
  }
  globalThis.AcessoTV={par,abrir,combinar,confere,canal,ehPedido,publica,pacote,segredo,valido,contexto};
})();
