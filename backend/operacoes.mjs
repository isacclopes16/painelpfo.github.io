const recusar=(publico="Acesso negado.",status=403)=>{throw {publico,status}};
const ler=(s,n)=>typeof s==="string"&&s.trim().length<=n?s.trim():"";
const senhaValida=s=>typeof s==="string"&&s.trim().length>=12&&new TextEncoder().encode(s).length<=72;
const erroSenha="Use 12 a 72 caracteres e combine letras, números e símbolos.";
const validarSenha=s=>{if(!senhaValida(s)) recusar(erroSenha,400)};

async function programacao(servidor,codigo,previa){
  const {data,error}=await servidor.rpc("tv_programacao_portal",{p_codigo:codigo,p_previa:previa});
  if(error) throw error;
  const caminhos=[...new Set(data.flatMap(c=>c.paginas))];
  const urls=new Map();
  for(let i=0;i<caminhos.length;i+=80){
    const lote=caminhos.slice(i,i+80);
    const r=await servidor.storage.from("tv-slides").createSignedUrls(lote,1800);
    if(r.error) throw r.error;
    r.data.forEach((x,n)=>{if(x.signedUrl) urls.set(lote[n],x.signedUrl)});
  }
  return {avisos:data.map(c=>({...c,paginas:c.paginas.map(p=>urls.get(p))})).filter(c=>c.paginas.every(Boolean))};
}

export async function operar({corpo:b,token,servidor,cliente,loginTV,trocar}){
  // A TV usa o código do pareamento. A consulta confere o aparelho, a posição atual e a permissão do autor.
  if(b.acao==="exibir"){
    if(typeof b.codigo!=="string"||!/^([A-Z0-9]){4}$/.test(b.codigo)) recusar();
    return programacao(servidor,b.codigo,null);
  }
  // Qualquer outra ação requer autenticação real, inclusive a prévia de todas as telas.
  if(!token) recusar();
  const {data:{user},error}=await cliente.auth.getUser(token);
  if(error||!user) recusar("Entre novamente para continuar.",401);
  const {data:perfil,error:falha}=await cliente.rpc("tv_perfil_portal");
  if(falha||!perfil) recusar();
  const auth=servidor.auth.admin;
  if(b.acao==="trocar"){
    if(perfil.trocar!==true||user.app_metadata?.portal_tv!=="pfo") recusar();
    validarSenha(b.senha);
    if(!await trocar(b.senha)) recusar("Use uma senha nova, diferente da inicial. Se a sessão expirou, entre novamente.",400);
    const r=await auth.updateUserById(user.id,{app_metadata:{tv_inicial:false}});
    if(r.error) recusar("A senha foi alterada. Entre com a nova senha para concluir a ativação.",409);
    return {ok:true};
  }
  if(!perfil.trocar&&("todas" in perfil)&&b.acao==="preparar"){
    if(!Number.isInteger(b.quantidade)||b.quantidade<1||b.quantidade>60) recusar("Quantidade de páginas inválida.",400);
    const bucket="tv-slides";
    let existe=await servidor.storage.getBucket(bucket);
    if(existe.error){
      await servidor.storage.createBucket(bucket,{public:false,fileSizeLimit:5242880,allowedMimeTypes:["image/webp"]});
      existe=await servidor.storage.getBucket(bucket);
    }
    if(existe.data?.public!==false) recusar("Armazenamento indisponível.",503);
    const paginas=[];
    while(paginas.length<b.quantidade){
      const n=Math.min(10,b.quantidade-paginas.length);
      const lote=await Promise.all(Array.from({length:n},async()=>{
        const path=user.id+"/"+crypto.randomUUID()+".webp";
        const r=await servidor.storage.from(bucket).createSignedUploadUrl(path);
        if(r.error)throw r.error;
        return {path,token:r.data.token};
      }));
      paginas.push(...lote);
    }
    return {paginas};
  }
  if(!perfil.trocar&&("todas" in perfil)&&b.acao==="limpar"){
    if(!Array.isArray(b.paginas)||!b.paginas.length||b.paginas.length>60)recusar();
    for(const path of b.paginas){
      if(typeof path!=="string"||!/^([a-f0-9-]{36})\/[a-f0-9-]{36}\.webp$/.test(path)||(!perfil.admin&&!path.startsWith(user.id+"/")))recusar();
    }
    const refs=await servidor.from("tv_comunicados").select("id").overlaps("paginas",b.paginas).limit(1);
    if(refs.error||refs.data.length)recusar();
    const r=await servidor.storage.from("tv-slides").remove(b.paginas);
    if(r.error)throw r.error;
    return {ok:true};
  }
  if(perfil.admin!==true) recusar();
  if(b.acao==="previa"){
    const ref=ler(b.bloco,64);
    if(!ref) recusar();
    return programacao(servidor,null,ref);
  }
  if(!["criar","editar","bloquear","liberar","redefinir"].includes(b.acao)) recusar("Operação inválida.",400);
  const email=ler(b.email,254).toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) recusar("Informe o e-mail da pessoa.",400);
  const alias=await loginTV(email);
  const tabela=()=>servidor.from("tv_portal_perfis");
  const {data:atual,error:erro}=await tabela().select("conta").eq("email",email).maybeSingle();
  if(erro) throw erro;
  if(b.acao==="criar"){
    if(atual) recusar("Já existe um cadastro com esse e-mail. Use Editar.",409);
    validarSenha(b.senha);
  }else{
    if(!atual?.conta||b.conta!==atual.conta) recusar("Atualize a lista de gestores.",409);
    if(b.acao==="redefinir"){
      validarSenha(b.senha);
      const {data:{user:alvo},error}=await auth.getUserById(atual.conta);
      if(error||!alvo||alvo.email!==alias||alvo.app_metadata?.portal_tv!=="pfo"||alvo.id===user.id) recusar();
      const r=await auth.updateUserById(alvo.id,{password:b.senha,app_metadata:{tv_inicial:true,tv_reiniciada:new Date().toISOString()}});
      if(r.error) recusar(erroSenha,400);
      return {ok:true};
    }
    if(b.acao==="bloquear"||b.acao==="liberar"){
      const r=await tabela().update({ativo:b.acao==="liberar"}).eq("conta",atual.conta).select("conta").single();
      if(r.error) throw r.error;
      return {ok:true};
    }
  }
  const nome=ler(b.nome,50),area=ler(b.area,70),todas=b.perfil==="rh";
  if(!nome||!area||!["rh","gestor"].includes(b.perfil)) recusar("Confira o nome, a área e o perfil.",400);
  const tvs=[];
  if(!todas){
    const {data:validas,error}=await cliente.rpc("tv_telas_permitidas");
    if(error) throw error;
    if(!Array.isArray(b.tvs)||!b.tvs.length||b.tvs.length>200) recusar("Marque ao menos uma TV configurada.",400);
    for(const t of b.tvs){
      if(tvs.some(x=>x.id===t.id)||!validas.some(x=>x.id===t.id&&x.bloco===t.bloco))
        recusar("A configuração das TVs mudou. Atualize a lista.",409);
      tvs.push({id:t.id,bloco:t.bloco});
    }
  }
  const cadastro={email,nome,area,todas,destinos:{tvs}};
  if(atual){
    const r=await tabela().update(cadastro).eq("conta",atual.conta).select("conta").single();
    if(r.error) throw r.error;
    return {ok:true};
  }
  const criado=await auth.createUser({email:alias,password:b.senha,email_confirm:true,app_metadata:{portal_tv:"pfo",tv_inicial:true}});
  const id=criado.data?.user?.id;
  if(criado.error||!id) recusar(criado.error?.code==="weak_password"?erroSenha:"Não foi possível criar o acesso. Confira se o e-mail já está cadastrado e use uma senha forte.",409);
  const gravado=await tabela().insert({...cadastro,conta:id});
  if(gravado.error){
    // Reverter apenas a identidade recém-criada e comprovadamente sem perfil.
    const existe=await tabela().select("conta").eq("conta",id).maybeSingle();
    if(!existe.error&&!existe.data) await auth.deleteUser(id);
    if(!existe.data) throw gravado.error;
  }
  return {ok:true};
}
