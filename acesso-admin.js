/* Executado apenas no painel administrativo. As solicitações temporárias
 * usam a política já existente de escrita exclusiva para administradores.
 * O PIN nunca é enviado ao servidor. */
(() => {
  "use strict";
  const A=AcessoTV, modal=$("janelaAcesso"), confirmar=$("enviarAcesso"), renovar=$("renovarAcesso");
  const texto=(s="",tipo="")=>msg($("retornoAcesso"),s,tipo);
  const titulo="Autorização temporária de telas";
  let atual=null;
  const vigente=o=>atual===o && modal.open && o.bloco===tvCfg.id && !o.finalizada;
  const valida=o=>vigente(o) && A.valido(o.pedido);
  const aviso=(r,s)=>{r.status.textContent=s;};
  function habilitar(o){
    if(!vigente(o)) return;
    const pendentes=o.linhas.filter(r=>!r.ok);
    const preenchidos=pendentes.filter(r=>!r.envio && r.campo.value);
    confirmar.disabled=!o.pronto || !o.registro || o.ocupado || !A.valido(o.pedido) ||
      !preenchidos.length || preenchidos.some(r=>r.campo.value.length!==6 || !r.pares.size);
    confirmar.textContent=o.ocupado?"Verificando…":preenchidos.length>1?"Liberar "+preenchidos.length+" TVs":
      preenchidos.length===1?"Liberar TV "+preenchidos[0].pos:
      pendentes.some(r=>r.envio)?"Aguardando confirmação…":"Confirmar liberação";
  }
  async function remover(o){
    const id=o.registro;
    if(!id)return;
    o.registro=null;
    try{
      const r=await sb.from("tv_informativos").delete().eq("id",id).eq("bloco_id",o.bloco).eq("titulo",titulo);
      if(!r.error)sinalizar();
    }catch{ /* Mesmo sem conexão a autorização expira pelo relógio. */ }
  }
  function parar(o) {
    if(!o || o.finalizada)return;
    o.finalizada=true;
    clearInterval(o.timer);
    o.rede?.fechar();
    for(const r of o.linhas){r.pares.clear();r.campo.value="";r.campo.disabled=true;}
    o.chave=null;o.admin=null;
    confirmar.disabled=true;
    renovar.disabled=false;
    remover(o);
  }
  function concluir(o){
    if(!vigente(o) || !o.linhas.every(r=>r.ok))return;
    const mensagem=o.linhas.length===1?"Acesso salvo na TV.":"Acesso salvo nas "+o.linhas.length+" TVs.";
    parar(o);
    confirmar.hidden=true;renovar.hidden=true;
    $("validadePIN").textContent="Autorização concluída";
    const cadastro=$("edicao").open;
    texto(mensagem+(cadastro?" Feche esta janela para voltar ao cadastro.":" A programação continua automaticamente."),"ok");
    if(cadastro)msg($("msgForm"),mensagem+" O cadastro ainda precisa ser salvo.","ok");
    notificar(mensagem+" Se o serviço pedir login, use a conta autorizada no PC das TVs.");
    $("fecharAcesso").focus();
  }
  function cancelar(){
    parar(atual);
    atual=null;
  }
  function linha(o,t){
    const pos=t.posicao;
    const div=document.createElement("div"),grupo=document.createElement("div"),campo=document.createElement("input");
    const label=document.createElement("label"),status=document.createElement("span");
    div.className="linhaPIN";
    label.textContent=tvCfg.grade==="2x1"?"TV "+pos+" · "+nomePosicao(pos):"TV "+pos;
    campo.type="text";campo.inputMode="numeric";campo.maxLength=7;campo.autocomplete="off";
    campo.placeholder="000 000";campo.className="digitos";campo.id="pin-"+pos;
    label.htmlFor=campo.id;status.id="pin-estado-"+pos;
    campo.setAttribute("aria-describedby",status.id);
    status.textContent="Aguardando a tela…";
    grupo.append(label,status);div.append(grupo,campo);
    $("linhasAcesso").append(div);
    const r={div,campo,pos,status,codigo:t.codigo,pares:new Map(),erros:0};
    campo.oninput=()=>{
      campo.value=campo.value.replace(/\D/g,"").slice(0,6);
      campo.removeAttribute("aria-invalid");
      if(r.pares.size)aviso(r,"Confira o PIN da tela");
      habilitar(o);
    };
    return r;
  }
  async function receber(o,m){
    if(!valida(o))return;
    const r=o.linhas.find(i=>i.pos===m.pos);
    if(!r || r.ok || tCodigo(r.pos)!==r.codigo)return;
    if(m.tipo==="ok" && A.pacote(m.recibo)){
      const lido=await PFO.decifrar(o.chave,m.recibo);
      if(!valida(o) || lido!=="recebido."+A.contexto(o.pedido,o.bloco,r.pos,r.codigo))return;
      r.ok=true;r.div.classList.add("confirmada");
      r.campo.value="";r.campo.hidden=true;r.campo.disabled=true;r.pares.clear();
      aviso(r,"Acesso salvo no navegador");
      if(!o.linhas.some(i=>!i.ok && i.envio))texto();
      habilitar(o);concluir(o);return;
    }
    if(m.tipo!=="oi" || !A.publica(m.tv) || r.pares.has(m.tv) || r.pares.size>=5)return;
    r.pares.set(m.tv,null);
    try{
      const par=await A.combinar(o.admin,m.tv,o.pedido,o.bloco,r.pos,r.codigo);
      if(!valida(o) || r.ok)return;
      r.pares.set(m.tv,par);
      aviso(r,"PIN exibido na tela");
      habilitar(o);
    }catch{r.pares.delete(m.tv);}
  }
  const tCodigo=pos=>telaEm(pos)?.codigo;
  function relogio(o){
    if(!vigente(o))return;
    const resta=Math.ceil((o.pedido.ate-Date.now())/1000);
    if(resta<=0 || !A.valido(o.pedido)){
      parar(o);$("validadePIN").textContent="PIN expirado";
      texto("Clique em Novo PIN para tentar de novo. As TVs já liberadas mantêm o acesso.","erro");
      return;
    }
    $("validadePIN").textContent="Expira em "+Math.floor(resta/60)+" min "+String(resta%60).padStart(2,"0")+" s";
    for(const r of o.linhas){
      if(r.ok)continue;
      if(r.envio && Date.now()-r.envio>8500){
        r.envio=0;r.campo.disabled=false;
        aviso(r,"Sem confirmação. Tente de novo.");
        texto("Confira os PINs das telas pendentes e tente de novo.","erro");
        habilitar(o);
      }else if(resta<=160 && !r.pares.size)aviso(r,"Sem resposta. Confira se a TV está online e atualizada.");
    }
  }
  async function acessoDoBloco(o){
    const [permitido,resp]=await Promise.all([sb.rpc("tv_is_admin"),sb.from("tv_informativos").select("id,tipo,url").eq("bloco_id",o.bloco)]);
    if(!vigente(o))return;
    if(!permitido.data || permitido.error || resp.error)throw Error("Entre novamente no painel com um usuário administrador.");
    const links=resp.data.filter(i=>i.tipo==="web" && i.url?.startsWith("pfo1."));
    const s=lerChave(o.bloco);
    if(links.length) {
      try{
        if(!A.segredo(s))throw Error();
        await Promise.all(links.map(i=>PFO.decifrar(s,i.url)));
      }catch{throw Error("Use o perfil que cadastrou os relatórios ou importe um link privado em Editar → Recuperar acesso com link privado.");}
    }
    if(!vigente(o))return;
    if(s && !A.segredo(s)) throw Error("A chave deste perfil é inválida. Importe o link privado do bloco.");
    if(!s){
      try{o.chave=chavePara(o.bloco);}catch{throw Error("Não consegui salvar a chave. Verifique o armazenamento deste perfil e atualize o painel.");}
    } else o.chave=s;
    painelAtual();
  }
  async function abrir(){
    cancelar();
    const o=atual={bloco:tvCfg.id,linhas:[],pronto:false,ocupado:false};
    $("linhasAcesso").replaceChildren();
    $("nomeAcesso").textContent=tvCfg.nome;
    $("validadePIN").textContent="Preparando a autorização…";
    renovar.hidden=confirmar.hidden=false;
    renovar.disabled=confirmar.disabled=true;
    confirmar.textContent="Confirmar liberação";texto();
    if(!modal.open)modal.showModal();
    o.linhas=telas.filter(t=>t.bloco_id===o.bloco && t.posicao>=1 && t.posicao<=grade().n)
      .sort((a,b)=>a.posicao-b.posicao).map(t=>linha(o,t));
    try{
      if(!o.linhas.length)throw Error("Conecte as TVs em Configurar TVs antes de liberar os relatórios.");
      o.linhas[0].campo.focus();
      await acessoDoBloco(o);
      if(!vigente(o))return;
      Object.assign(o,await A.abrir(o.chave));
      if(!vigente(o))return;
      await new Promise((resolve,reject)=>{
        const limite=setTimeout(()=>reject(Error("Sem conexão em tempo real. Verifique a rede ou use o link privado.")),12000);
        o.rede=A.canal(sb,o.pedido,m=>receber(o,m),pronto=>{
          if(!vigente(o))return;
          o.pronto=pronto;
          if(pronto){clearTimeout(limite);resolve();}
          if(o.registro){if(!pronto)texto("Reconectando ao serviço em tempo real…","erro");else texto();}
          habilitar(o);
        });
      });
      if(!valida(o))return;
      // Não há nomes de telas, PINs, endereços ou chaves privadas neste registro.
      const dia=hoje();
      const r=await sb.from("tv_informativos").insert({titulo,bloco_id:o.bloco,tipo:"montado",ativo:true,
        parede:false,telas:[],data_inicio:dia,data_fim:somaDias(dia,1),ordem:0,duracao_seg:12,layout:o.pedido}).select("id").single();
      if(r.error || !r.data?.id)throw Error("Não foi possível enviar o pedido às TVs. Verifique a conexão e tente novamente.");
      o.registro=r.data.id;
      if(!valida(o)){await remover(o);return;}
      sinalizar();
      renovar.disabled=false;
      o.timer=setInterval(()=>relogio(o),500);relogio(o);habilitar(o);
    }catch(e){
      if(!vigente(o))return;
      parar(o);$("validadePIN").textContent="Acesso pendente";
      texto(e.message||"Não foi possível iniciar a autorização.","erro");
    }
  }
  $("formAcesso").onsubmit=async e=>{
    e.preventDefault();
    const o=atual;
    if(!o || !valida(o) || o.ocupado || !o.registro || !o.pronto)return;
    const alvos=o.linhas.filter(r=>!r.ok && !r.envio && r.campo.value);
    if(!alvos.length)return;
    const combinar=[];
    for(const r of alvos) {
      const candidatos=[...r.pares].filter(([,par])=>par && par.pin===r.campo.value);
      if(candidatos.length!==1 || tCodigo(r.pos)!==r.codigo){
        r.campo.setAttribute("aria-invalid","true");r.campo.select();
        aviso(r,"Confira o PIN da TV "+r.pos);
        if(++r.erros>=5 || candidatos.length>1){
          parar(o);texto("Solicite um novo PIN para confirmar a tela.","erro");
        }else texto("O PIN da TV "+r.pos+" não confere. Nenhuma autorização foi enviada nesta tentativa.","erro");
        return;
      }
      combinar.push([r,...candidatos[0]]);
    }
    o.ocupado=true;habilitar(o);texto("Aguardando confirmação das TVs…");
    try {
      const acesso=await sb.rpc("tv_is_admin");
      if(!valida(o))return;
      if(acesso.error || !acesso.data || lerChave(o.bloco)!==o.chave)throw Error();
      await Promise.all(combinar.map(async ([r,tv,par])=>{
        const cifra=await PFO.cifrar(par.chave,o.chave);
        if(!valida(o) || r.ok || tCodigo(r.pos)!==r.codigo)return;
        r.envio=Date.now();r.campo.disabled=true;aviso(r,"Confirmando…");
        if(!await o.rede.emitir({tipo:"liberar",pos:r.pos,tv,cifra}) && valida(o) && !r.ok){
          r.envio=0;r.campo.disabled=false;aviso(r,"Falha no envio. Tente novamente.");
          texto("Verifique a conexão e tente de novo.","erro");
        }
      }));
    }catch{if(vigente(o))texto("Não foi possível confirmar a autorização. Confira a sessão do painel e tente novamente.","erro");}
    finally{if(vigente(o)){o.ocupado=false;habilitar(o);}}
  };
  $("btnLiberar").onclick=abrir;
  $("btnLiberarForm").onclick=abrir;
  renovar.onclick=abrir;
  $("fecharAcesso").onclick=()=>modal.close();
  modal.addEventListener("close",cancelar);
  addEventListener("pagehide",cancelar);
})();
