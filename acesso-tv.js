(() => {
  "use strict";
  // Não há pedidos em prévias, em links de bloco ou em uma TV sem posição.
  const A=AcessoTV;
  function criar(cliente,codigo,atualizar) {
    const el=id=>document.getElementById(id);
    let ativa=null;
    function encerrar(){
      if(ativa){
        clearInterval(ativa.timer);
        ativa.rede?.fechar();
      }
      ativa=null;
      el("liberacao").hidden=true;el("pinTV").textContent="";
    }
    function iniciar(q,bloco,pos) {
      const atual=ativa={q,bloco,pos};
      const vigente=()=>ativa===atual && A.valido(q);
      const nome="pfo.relatorio."+bloco;
      const confirmacao="recebido."+A.contexto(q,bloco,pos,codigo);
      let par,parceria,recibo,pronto=false,processando=false,checando=false;
      let consultado,ultimo=0;
      function indicar(){
        if(!vigente())return;
        el("liberacao").hidden=!!recibo || !parceria;
        if(recibo || !parceria) {el("pinTV").textContent="";return;}
        el("ladoTV").textContent="TV "+pos+"  ·  "+codigo;
        el("pinTV").textContent=parceria.pin.slice(0,3)+" "+parceria.pin.slice(3);
        el("restaTV").textContent=pronto?"Expira em "+Math.ceil((q.ate-Date.now())/1000)+" s":"Reconectando ao painel…";
      }
      function avisar(){
        if(!vigente() || !pronto || !atual.rede)return;
        ultimo=Date.now();
        if(recibo) atual.rede.emitir({tipo:"ok",pos,recibo});
        else if(parceria) atual.rede.emitir({tipo:"oi",pos,tv:par.publica});
      }
      async function reconhecer(s) {
        if(!vigente() || !(await A.confere(q,s)) || !vigente())return false;
        const prova=await PFO.cifrar(s,confirmacao);
        if(!vigente())return false;
        recibo=prova;parceria=null;par=null;
        indicar();avisar();return true;
      }
      async function conferir(){
        if(!vigente() || recibo || checando)return;
        checando=true;
        try {
          let salvo=null;
          try{salvo=localStorage.getItem(nome);}catch{}
          if(consultado===salvo && parceria)return;
          consultado=salvo;
          if(await reconhecer(salvo) || !vigente() || recibo || parceria)return;
          const chaves=await A.par();
          const combinado=await A.combinar(chaves,q.painel,q,bloco,pos,codigo);
          if(!vigente() || recibo)return;
          par=chaves;parceria=combinado;indicar();avisar();
        } catch {
          if(vigente())encerrar();
        } finally {checando=false;}
      }
      async function mensagem(m){
        if(!vigente() || !parceria || processando || recibo || m.tipo!=="liberar" ||
            m.pos!==pos || m.tv!==par?.publica || !A.pacote(m.cifra))return;
        processando=true;
        try {
          const s=await PFO.decifrar(parceria.chave,m.cifra);
          if(!vigente() || !(await A.confere(q,s)) || !vigente())return;
          try{
            localStorage.setItem(nome,s);
            if(localStorage.getItem(nome)!==s)throw Error();
          } catch {
            el("dicaPIN").textContent="O navegador não permitiu salvar o acesso neste perfil.";
            return;
          }
          if(await reconhecer(s)) atualizar();
        } finally {processando=false;}
      }
      el("dicaPIN").textContent="Digite este PIN em Liberar TVs no painel administrativo.";
      atual.rede=A.canal(cliente,q,mensagem,ok=>{pronto=ok;indicar();if(ok)avisar();});
      atual.timer=setInterval(()=>{
        if(!vigente()) {if(ativa===atual)encerrar();return;}
        indicar();conferir();
        if(Date.now()-ultimo>2900)avisar();
      },1000);
      conferir();
    }
    return {
      encerrar,
      verificar(linhas,bloco,pos){
        const q=linhas.filter(A.ehPedido).map(i=>i.layout).filter(i=>A.valido(i)).sort((a,b)=>b.ate-a.ate)[0];
        if(!q || !pos || !bloco) {encerrar();return;}
        if(ativa?.q.sessao===q.sessao && ativa.bloco===bloco && ativa.pos===pos)return;
        encerrar();
        try{iniciar(q,bloco,pos);}catch{encerrar();}
      }
    };
  }
  globalThis.CriarReceptorTV=criar;
})();
