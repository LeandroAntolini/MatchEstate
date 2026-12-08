import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareSimpleClient, whatsappUrl, propertyPresentation } from '../src/lib/simple-client';
import { useMatchCalculator } from '../src/hooks/useMatchCalculator';
test('short registration requires contact only and does not invent preferences',()=>{
  const client=prepareSimpleClient({nome:' Ana ',telefone:'(27) 99999-1234',email:'',tipo:'',finalidade:'',orcamento:'',cidade:'',bairros:'',origem:'Direto',visibilidade:'Privado'});
  assert.equal(client.nome,'Ana');
  assert.deepEqual(client.perfil_interesse.tipos,[]);
  assert.deepEqual(client.perfil_interesse.finalidade,[]);
  assert.equal(client.perfil_interesse.quartosMin,0);
  assert.equal(client.perfil_interesse.orcamentoMax,0);
  assert.equal(client.perfil_interesse.cidade,'');
  assert.equal(useMatchCalculator().calculateMatchScore(client,{id:'x',bairro:'',cidade:'',quartos:2,area_util:60,caracteristicas:[]}).total,0);
  assert.throws(()=>prepareSimpleClient({nome:' ',telefone:'123'} as any),/nome/i);
});
test('WhatsApp links normalize local, country-prefixed and international numbers safely',()=>{
  for(const phone of ['(27) 99999-1234','+55 (27) 99999-1234','5527999991234'])assert.equal(whatsappUrl(phone),'https://wa.me/5527999991234');
  assert.equal(whatsappUrl('+1 202 555 0123'),'https://wa.me/12025550123');
  for(const phone of ['','123','javascript:27999991234','https://27999991234','00000000000'])assert.equal(whatsappUrl(phone),null);
});
test('property presentation omits private URLs, internal notes and missing measurements',()=>{
  const text=propertyPresentation({titulo:'Apartamento Centro',tipo:'Apartamento',bairro:'Centro',cidade:'Vitória',preco:650000,quartos:2,vagas:1,area_util:70,endereco:'Rua privada',descricao:'Nota interna',fotos:['secret/path'],corretor_id:'internal'});
  assert.match(text,/650\.000/);assert.match(text,/70 m²/);assert.match(text,/Centro/);
  assert.doesNotMatch(text,/Rua privada|Nota interna|secret|internal|http/);
  assert.doesNotMatch(propertyPresentation({titulo:'Casa',preco:0,area_util:0,quartos:0,vagas:0}),/0 m²|0 quarto|R\$\s*0/);
});
