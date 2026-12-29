const {test}=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm"),fs=require("node:fs"),{createHash}=require("node:crypto");
const html=fs.readFileSync(__dirname+"/../local.html","utf8"),js=html.split("<script>")[1].split("</script>")[0];
function pagina(){
 const nodes={},ativos=new Set(),eventos={},timers=new Set();
 const obj=t=>({tagName:t.toUpperCase(),style:{},classList:{toggle(){}},files:[],value:"",replaceChildren(n){this.filho=n},play(){return Promise.resolve()}});
 const el=id=>nodes[id]??=obj("div");
 const ctx=vm.createContext({navigator:{},window:{addEventListener:(k,v)=>eventos[k]=v},document:{getElementById:el,createElement:obj,addEventListener:(k,v)=>eventos[k]=v},URL:{createObjectURL:f=>{assert.ok(!ativos.size);ativos.add(f.name);return "blob:"+f.name},revokeObjectURL:u=>ativos.delete(u.slice(5))},setTimeout:f=>{timers.add(f);return f},clearTimeout:id=>timers.delete(id)});
 vm.runInContext(js,ctx);
 return {el,eventos,ativos,timers};
}
test("a reprodução local bloqueia rede e só executa o código validado",()=>{
 assert.ok(html.includes("sha256-"+createHash("sha256").update(js).digest("base64")));
 assert.match(html,/connect-src 'none'/);assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|localStorage/);
});
test("aviso local em texto, sem executar HTML, sai com Esc",()=>{
 const {el,eventos}=pagina();el("aviso").value="<img> Texto";el("iniciar").onclick();assert.equal(el("tela").filho.textContent,"<img> Texto");eventos.keydown({key:"Escape"});assert.equal(el("tela").hidden,true);
});
test("ordenação, foto, vídeo, volta ao início e libera o arquivo ao sair",()=>{
 const {el,timers,ativos}=pagina();
 el("arquivos").files=[{name:"10.mp4",type:"video/mp4"},{name:"2.jpg",type:"image/jpeg"},{name:"1.html",type:"text/html"}];
 el("iniciar").onclick();const tela=el("tela");assert.equal(tela.filho.src,"blob:2.jpg");tela.filho.onload();[...timers][0]();
 assert.equal(tela.filho.muted,true);assert.equal(tela.filho.src,"blob:10.mp4");tela.filho.onplaying();tela.filho.onended();assert.equal(tela.filho.src,"blob:2.jpg");tela.onclick();assert.equal(ativos.size,0);assert.equal(timers.size,0);
});
test("mídia danificada não entra em repetição acelerada",()=>{
 const {el,timers}=pagina();el("arquivos").files=[{name:"ruim.jpg",type:"image/jpeg"}];el("iniciar").onclick();el("tela").filho.onerror();assert.equal(el("tela").hidden,true);assert.equal(timers.size,0);
});
