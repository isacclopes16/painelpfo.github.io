const test=require("node:test"),assert=require("node:assert/strict");require("../fila-onedrive.js");
const head="Data_Janela;Agendamento_ID;Placa;Status_ID;Status_Texto;Evento_Atual;Data_Finalizacao;Agendamento_Integracao;DataHora_Coleta;Produto;Data_Chegada;Inicio_Janela;Data_Chamada;Data_Entrada_Terminal;Data_Pesagem_Entrada;Data_Pesagem_Saida;Data_Saida_Terminal";
const row=(id,evento,chegada,janela,chamada,entrada,p1,p2,saida,falha=0)=>["15/12/2026",id,"ABC1D23",saida?6:2,evento,evento,saida||"",falha,"15/12/2026 18:00:00","Farelo granel",chegada,janela,chamada,entrada,p1,p2,saida].join(";");
const d=h=>"15/12/2026 "+h+":00";
test("janela antecipada com chamada antes, meta, saída real, espera",()=>{
 const csv=[head,row(1,"Saída do terminal",d("05:00"),"08:00",d("07:00"),d("07:30"),d("08:00"),d("14:00"),d("17:00")),row(2,"Saída do terminal",d("05:00"),"08:00",d("09:00"),d("09:30"),d("10:00"),d("15:00"),d("17:30")),row(3,"Chegada",d("13:00"),"14:00","","","","",""),row(4,"Saída do terminal",d("04:00"),"05:00","","","","",d("17:00"),9)].join("\n");
 const t=FilaPFO.calcularLocal(csv).tempos;assert.equal(t.nSaidas,2);assert.equal(t.mediaSaida,585);assert.equal(t.meta,100);assert.equal(t.mediaEspera,240);assert.equal(t.etapas[0].media,30);assert.equal(t.horas[17].n,2);
});
test("sem horários não inventa média; chegada sem janela não conta",()=>{
 const base=head.split(";").slice(0,10).join(";"),l=row(1,"Chegada",d("05:00"),"","","","","","").split(";").slice(0,10).join(";");const t=FilaPFO.calcularLocal(base+"\n"+l).tempos;assert.equal(t.mediaEspera,null);assert.equal(t.mediaSaida,null);assert.equal(t.abertosSemHorario,1);
});
test("complemento movimentos por agendamento e saída explícita",()=>{
 const csv=[head,row(1,"Saída do terminal",d("05:00"),"08:00","","","","","")].join("\n");
 const t=FilaPFO.calcularLocal(csv,null,"agendamento_id;data_saida_terminal\n1;15/12/2026 17:00:00").tempos;assert.equal(t.mediaSaida,540);assert.equal(t.saidas,1);
});

test("fila V17: inclui falha ativa, separa chegada antecipada e abertos antigos",()=>{
 const a=row(1,"Pesagem de saída",d("07:00"),"08:00",d("09:00"),d("09:30"),d("10:00"),d("16:00"),"",9);
 const b=row(2,"Chegada",d("15:00"),"20:00","","","","","");
 const c=row(3,"Chegada",d("05:00"),"08:00","","","","","").replace(/^15\/12\/2026;/,"12/12/2026;");
 const e=row(4,"NF emitida",d("07:00"),"08:00",d("09:00"),d("09:30"),d("10:00"),d("16:00"),"");
 const r=FilaPFO.calcularLocal([head,a,b,c,e].join("\n"));assert.deepEqual(r.etapas,[1,0,0,0,1,1]);assert.equal(r.falhas,1);assert.equal(r.antigos,1);assert.equal(r.tempos.aguardando,1);
});
test("matriz por setor: média e meta com amostra válida; sem estimar etapas",()=>{
 const csv=[head,row(1,"Saída do terminal",d("04:00"),"05:00",d("08:00"),d("08:30"),d("09:00"),d("15:00"),d("17:00")),row(2,"Saída do terminal",d("08:00"),"09:00",d("10:00"),d("11:00"),d("12:00"),d("14:00"),d("16:00")).replace("Farelo granel","Óleo envasado")].join("\n");
 const r=FilaPFO.calcularLocal(csv);assert.equal(r.tempos.produtos[1].media,720);assert.equal(r.tempos.produtos[1].meta,0);assert.equal(r.tempos.produtos[1].etapas[3].media,360);assert.equal(r.tempos.produtos[3].media,420);assert.equal(r.tempos.produtos[3].meta,100);assert.equal(r.tempos.produtos[0].media,null);
});
