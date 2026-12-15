const test=require("node:test");
const assert=require("node:assert/strict");
require("../fila.js");
const {calcular,valido,etapa}=FilaPFO;
const hora="15/12/2026 10:20:02";
const csv=linhas=>"\ufeff"+[["Data_Janela","Agendamento_ID","Placa","Status_ID","Status_Texto","Evento_Atual","Data_Finalizacao","Agendamento_Integracao","DataHora_Coleta","Motorista"],
  ...linhas.map(([id,event,placa="AAA1234",status=2,fim="",integracao=0,t=hora,dia="15/12/2026"])=>[dia,id,placa,status,event,event,fim,integracao,t,'Dado "privado" ; somente \nlocal'])].map(l=>l.map(s=>'"'+String(s).replaceAll('"','""')+'"').join(";")).join("\r\n")+"\r\n";
test("cinco etapas da fila por setor, sem dados de identificação na saída",()=>{
  const r=calcular(csv([[1,"01. Chegada"],[2,"Chamado","ABC1D23"],[3,"Entrada no terminal","AAA-1234"],
    [4,"Pesagem de entrada","BBB2345"],[5,"Pesagem de Saída",""]]));
  assert.deepEqual(r,{quando:Date.parse("2026-12-15T13:20:02Z"),etapas:[1,1,1,1,1],caminhoes:3,semPlaca:1,pendentes:0,falhas:0});
  assert.ok(valido(r));assert.ok(!valido({...r,placa:"AAA1234"}));assert.ok(!valido({...r,etapas:[1]}));
  assert.ok(!valido({...r,caminhoes:5}));assert.ok(!valido({...r,falhas:-1}));
  assert.ok(!JSON.stringify(r).includes("privado"));
});
test("não inclui previstas sem chegada, canceladas, finalizadas, recusadas ou com erro de integração",()=>{
  const r=calcular(csv([[1,"Agendado"],[2,"Saída do terminal"],[3,"Chamado","AAA1234",6],[4,"Chamada","AAA1234",1,hora],
    [5,"Cancelado"],[6,"Chegada","AAA1234",2,"",'{"status_id":9}'],[7,"Recusado"],[8,"Em trânsito para terminal"],
    [9,"Aguardando chegada"],[10,"Pátio","AAA1234",2,"",9],[11,""],[12,"Finalizado"]]));
  assert.deepEqual(r.etapas,[0,0,0,0,0]);assert.equal(r.falhas,2);
  assert.equal(r.caminhoes,0);assert.equal(r.pendentes,0);
});
test("uma linha por agendamento e prioridade do status terminal no segundo CSV",()=>{
  const txt=csv([[1,"Em trânsito"],[1,"No pátio",undefined,2,"",0,"15/12/2026 10:10:00"],[2,"Portaria de entrada"],[3,"Saída da balança"]]);
  const cache="Agendamento_ID;Status_Trizy;Placa_Trizy\r\n2;CANCELADO;ABC1234\r\n3;Finalizado;ZZZ0000\r\n";
  assert.deepEqual(calcular(txt,cache).etapas,[0,1,0,0,0]);
  assert.deepEqual(calcular(txt).etapas,[0,1,1,0,1]);
});
test("marca evento desconhecido e linha antiga que o robô não atualizou",()=>{
  const r=calcular(csv([[1,"Chamada",undefined,2,"",0,"14/12/2026 21:22:10","12/12/2026"],[2,"Entrada na balança"],[3,"Status especial"]]));
  assert.equal(r.pendentes,2);assert.equal(r.caminhoes,1);assert.equal(etapa("Saída da planta"),-1);
});
test("arquivo ausente, truncado, data inválida e cabeçalho errado não geram fila vazia",()=>{
  assert.throws(()=>calcular(""));assert.throws(()=>calcular(csv([])));
  assert.throws(()=>calcular(csv([[1,"Chamado"]]).slice(0,-5)));
  assert.throws(()=>calcular(csv([[1,"Chamado"]]).replace("10:20","29:70")));
  assert.throws(()=>calcular(csv([[1,"Chamado"]]),"coluna;outra"));
});
