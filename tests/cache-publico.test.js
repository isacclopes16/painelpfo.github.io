const {test}=require('node:test'),a=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
test('Quatro telas e um vídeo. Atualização baixa outra vez. URLs particulares ficam fora.',async()=>{
 const code=fs.readFileSync(__dirname+'/../tv.js','utf8'),part=code.slice(code.indexOf('const midiaPFO='),code.indexOf('function anexarMidia'))
 const map=new Map(),cfg={url:'https://teste.example',bucket:'tv-informativos'},cache={keys:async()=>[...map.keys()],match:async k=>map.get(k)?.clone(),put:async(k,v)=>map.set(k,v),delete:async k=>map.delete(k)}
 let fila=Promise.resolve(),n=0
 const tab=()=>vm.runInNewContext(part+'\nmidiaPFO',{cfg,AbortSignal,Response,navigator:{locks:{request:(k,f)=>fila=fila.then(f)}},caches:{open:async()=>cache},fetch:async()=>{n++;return new Response('arquivo',{headers:{'Content-Type':'video/mp4'}})}})
 const url=cfg.url+'/storage/v1/object/public/'+cfg.bucket+'/teste.mp4'
 const telas=[tab(),tab(),tab(),tab()],rodar=async rev=>Promise.all(telas.map(t=>t.obter(url,rev,'video')))
 const resp=await rodar('a');a.equal(resp.length,4);a.equal(n,1);a.equal(await resp[3].text(),'arquivo')
 await rodar('a');a.equal(n,1);await rodar('b');a.equal(n,2)
 await a.rejects(tab().obter(url+'?token=teste','a','video'));a.equal(n,2)
})
