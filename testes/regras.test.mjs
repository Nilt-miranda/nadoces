// Testes das regras do banco (../banco/nadoces.sql) num Postgres de mentira (PGlite),
// que roda dentro do Node: não precisa de internet nem toca no Neon.
// Rodar: npm test (dentro desta pasta).
//
// Imita o Neon: o site entra como "anonymous" (visitante) ou "authenticated" (logado),
// e auth.user_id() devolve o id de quem está logado.
import { readFileSync } from 'node:fs';
import { test, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const UID_NATALIA = 'id-da-natalia';
const NEON = `
  create role anonymous nologin;
  create role authenticated nologin;
  create schema auth;
  create function auth.user_id() returns text language sql stable
    as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub' $$;
  grant usage on schema auth to anonymous, authenticated;
`;
const PERMISSOES_ORIGINAIS = `
  revoke all on public.pedidos, public.cardapio from authenticated;
  grant select, insert, update on public.cardapio to authenticated;
  grant insert (id, nome, whatsapp, data_festa, observacoes, tipo, sabor, preco_kg, kg, pessoas,
    docinhos, valor_estimado, a_consultar) on public.pedidos to authenticated;
  grant select, delete on public.pedidos to authenticated;
  grant update (status, valor_final, motivo, resposta) on public.pedidos to authenticated;
`;
const CARDAPIO = {
  config: { diasAntecedencia: 5, gramasPorPessoa: 100, docinhosPasso: 10 },
  sabores: [{ nome: 'Brigadeiro', icone: '🍫', precoKg: 95, massa: 'Chocolate', recheio: 'Brigadeiro', cobertura: 'Brigadeiro', ativo: true }],
  docinhos: [{ nome: 'Beijinho', desc: 'De coco', precoCento: 130, ativo: true }],
};
const json = (v) => JSON.stringify(v);

let db;
before(async () => {
  db = await PGlite.create();
  await db.exec(NEON);
  const script = readFileSync(new URL('../banco/nadoces.sql', import.meta.url), 'utf8');
  await db.exec(script);
  await db.exec(script); // rodar de novo no SQL Editor não pode dar erro
});
beforeEach(async () => {
  // começa cada teste com o banco limpo, a Natália como admin e o cardápio salvo
  await db.exec('truncate public.pedidos, public.cardapio, public.admins');
  await db.query('insert into public.admins (user_id) values ($1)', [UID_NATALIA]);
  await db.query('insert into public.cardapio (config, sabores, docinhos) values ($1, $2, $3)',
    [json(CARDAPIO.config), json(CARDAPIO.sabores), json(CARDAPIO.docinhos)]);
});

// ---------- quem está usando ----------
// o token de visitante do Neon vem com sub "anonymous"
const visitante = { papel: 'anonymous', claims: { sub: 'anonymous', role: 'anonymous' } };
const outraConta = { papel: 'authenticated', claims: { sub: 'id-de-outra-pessoa', role: 'authenticated' } };
const natalia = { papel: 'authenticated', claims: { sub: UID_NATALIA, role: 'authenticated' } };

// roda o SQL como essa pessoa (igual o Data API do Neon faz)
function como(quem, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claims', $1, true)", [json(quem.claims)]);
    await tx.exec(`set local role ${quem.papel}`);
    return tx.query(sql, params);
  });
}
const consegue = async (promessa) => (await promessa).rows;
const falha = (promessa, motivo) => assert.rejects(promessa, motivo);
// regra que esconde a linha: não dá erro, só não acha nada
async function naoAcha(promessa) {
  const r = await promessa;
  assert.equal(r.affectedRows || r.rows.length, 0);
}
const noBanco = async (sql, params) => (await db.query(sql, params)).rows;

// ---------- cardápio ----------
test('visitante do site consegue ler o cardápio', async () => {
  const [linha] = await consegue(como(visitante, 'select sabores from cardapio where id = 1'));
  assert.equal(linha.sabores[0].nome, 'Brigadeiro');
});

test('visitante NÃO consegue alterar nem apagar o cardápio', async () => {
  await falha(como(visitante, "update cardapio set sabores = '[]'"));
  await falha(como(visitante, 'delete from cardapio'));
});

test('outra conta logada NÃO consegue alterar o cardápio', async () => {
  await naoAcha(como(outraConta, `update cardapio set config = '{"diasAntecedencia": 1}' where id = 1`));
  await falha(como(outraConta, 'delete from cardapio'));
  const [linha] = await noBanco('select config from cardapio');
  assert.equal(linha.config.diasAntecedencia, 5);
});

test('a Natália consegue salvar o cardápio (e o banco anota quem salvou)', async () => {
  const sabores = [{ ...CARDAPIO.sabores[0], precoKg: 99 }];
  // o painel salva com "upsert": cria se não existir, senão atualiza
  await consegue(como(natalia, `insert into cardapio (id, config, sabores, docinhos) values (1, $1, $2, $3)
    on conflict (id) do update set config = excluded.config, sabores = excluded.sabores, docinhos = excluded.docinhos`,
  [json(CARDAPIO.config), json(sabores), json(CARDAPIO.docinhos)]));
  const [linha] = await consegue(como(visitante, 'select sabores from cardapio'));
  assert.equal(linha.sabores[0].precoKg, 99);
  const [carimbo] = await noBanco('select atualizado_por from cardapio');
  assert.equal(carimbo.atualizado_por, UID_NATALIA);
});

test('cardápio sem nenhum sabor é recusado (nem a Natália)', async () => {
  await falha(como(natalia, "update cardapio set sabores = '[]' where id = 1"));
});

test('ninguém pelo site vê ou mexe na lista de admins', async () => {
  await falha(como(visitante, 'select * from admins'));
  await falha(como(outraConta, 'select * from admins'));
  await falha(como(outraConta, "insert into admins values ('id-de-outra-pessoa')"));
  await falha(como(natalia, 'select * from admins'));
});

test('eh_admin() diz quem é a Natália', async () => {
  const resposta = async (quem) => (await consegue(como(quem, 'select public.eh_admin() as sim')))[0].sim;
  assert.equal(await resposta(natalia), true);
  assert.equal(await resposta(outraConta), false);
  assert.equal(await resposta(visitante), false);
});

// ---------- pedidos ----------
const emDias = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
// do jeito que o site envia
const pedido = (mudancas = {}) => ({
  id: crypto.randomUUID(),
  nome: 'Maria Silva',
  whatsapp: '5511987654321',
  data_festa: emDias(12),
  observacoes: 'Tema Frozen, tons de azul',
  tipo: 'Aniversário',
  sabor: 'Brigadeiro',
  preco_kg: 95,
  kg: 2,
  pessoas: 20,
  docinhos: [{ nome: 'Beijinho', qtd: 50, precoCento: 130 }],
  valor_estimado: 255,
  a_consultar: false,
  ...mudancas,
});
function enviar(quem, p) {
  const campos = Object.keys(p);
  const valores = campos.map((c) => (typeof p[c] === 'object' && p[c] !== null ? json(p[c]) : p[c]));
  return como(quem, `insert into pedidos (${campos.join(', ')}) values (${campos.map((_, i) => `$${i + 1}`).join(', ')})`, valores);
}
async function pedidoSalvo() {
  const p = pedido();
  await enviar(visitante, p);
  return p.id;
}

test('visitante consegue enviar um pedido (e ele chega como "novo")', async () => {
  const p = pedido();
  await consegue(enviar(visitante, p));
  const [salvo] = await noBanco('select status, criado_em from pedidos where id = $1', [p.id]);
  assert.equal(salvo.status, 'novo');
  assert.ok(Math.abs(salvo.criado_em - Date.now()) < 60000);
});

test('observações são opcionais', async () => {
  const { observacoes, ...semObs } = pedido();
  await consegue(enviar(visitante, semObs));
});

test('visitante NÃO consegue enviar pedido já aceito, com valor final ou com hora inventada', async () => {
  await falha(enviar(visitante, pedido({ status: 'aceito' })));
  await falha(enviar(visitante, pedido({ valor_final: 1 })));
  await falha(enviar(visitante, pedido({ resposta: 'oi' })));
  await falha(enviar(visitante, pedido({ criado_em: '2020-01-01' })));
});

test('pedido sem nome ou com WhatsApp inválido é recusado', async () => {
  await falha(enviar(visitante, pedido({ nome: '' })));
  await falha(enviar(visitante, pedido({ whatsapp: '11 9 8765-4321' })));
  await falha(enviar(visitante, pedido({ whatsapp: '11987654321' })), 'sem o 55');
  await falha(enviar(visitante, pedido({ whatsapp: '551187654321' })), 'celular sem o 9');
  await falha(enviar(visitante, pedido({ whatsapp: '5511887654321' })), '9 dígitos sem começar com 9');
  await falha(enviar(visitante, pedido({ whatsapp: '5510987654321' })), 'DDD 10 não existe');
  await falha(enviar(visitante, pedido({ whatsapp: '55119876543210' })), 'dígitos a mais');
  await falha(enviar(visitante, pedido({ whatsapp: '9'.repeat(5000) })), 'texto enorme');
  await consegue(enviar(visitante, pedido({ whatsapp: '555133334444' })), 'fixo de Porto Alegre');
  const { nome, ...semNome } = pedido();
  await falha(enviar(visitante, semNome));
});

test('pedido com valores absurdos ou data passada é recusado', async () => {
  await falha(enviar(visitante, pedido({ kg: 0 })));
  await falha(enviar(visitante, pedido({ kg: 500 })));
  await falha(enviar(visitante, pedido({ docinhos: Array(21).fill({ nome: 'x', qtd: 10 }) })));
  await falha(enviar(visitante, pedido({ observacoes: 'x'.repeat(1001) })));
  await falha(enviar(visitante, pedido({ data_festa: emDias(-1) })));
  await falha(enviar(visitante, pedido({ data_festa: emDias(800) })));
});

test('visitante NÃO lê, NÃO altera e NÃO apaga pedidos', async () => {
  const id = await pedidoSalvo();
  await falha(como(visitante, 'select * from pedidos'));
  await falha(como(visitante, "update pedidos set status = 'aceito' where id = $1", [id]));
  await falha(como(visitante, 'delete from pedidos where id = $1', [id]));
});

test('outra conta logada NÃO vê nem responde pedidos', async () => {
  const id = await pedidoSalvo();
  assert.equal((await consegue(como(outraConta, 'select * from pedidos'))).length, 0);
  await naoAcha(como(outraConta, "update pedidos set status = 'aceito' where id = $1", [id]));
  await naoAcha(como(outraConta, 'delete from pedidos where id = $1', [id]));
  const [salvo] = await noBanco('select status from pedidos');
  assert.equal(salvo.status, 'novo');
});

test('a Natália vê, aceita, recusa, volta pra novos e apaga', async () => {
  const id = await pedidoSalvo();
  assert.equal((await consegue(como(natalia, 'select * from pedidos'))).length, 1);

  await consegue(como(natalia, "update pedidos set status = 'aceito', valor_final = 280, resposta = 'Confirmado!' where id = $1", [id]));
  let [p] = await noBanco('select * from pedidos');
  assert.equal(p.status, 'aceito');
  assert.equal(p.respondido_por, UID_NATALIA); // o banco anota quem respondeu
  assert.ok(p.respondido_em);

  await consegue(como(natalia, "update pedidos set status = 'recusado', valor_final = null, motivo = 'agenda' where id = $1", [id]));
  await consegue(como(natalia, "update pedidos set status = 'novo' where id = $1", [id]));
  [p] = await noBanco('select * from pedidos');
  assert.equal(p.status, 'novo');
  assert.equal(p.motivo, null); // voltar pra novos limpa a resposta
  assert.equal(p.respondido_em, null);

  await consegue(como(natalia, 'delete from pedidos where id = $1', [id]));
  assert.equal((await noBanco('select * from pedidos')).length, 0);
});

test('nem a Natália põe um status que não existe ou muda o que o cliente pediu', async () => {
  const id = await pedidoSalvo();
  await falha(como(natalia, "update pedidos set status = 'qualquer' where id = $1", [id]));
  await falha(como(natalia, "update pedidos set nome = 'Outro nome' where id = $1", [id]));
});

test('contra spam: no máximo 5 pedidos do mesmo WhatsApp por hora', async () => {
  for (let i = 0; i < 5; i++) await consegue(enviar(visitante, pedido()));
  await falha(enviar(visitante, pedido()));
  await consegue(enviar(visitante, pedido({ whatsapp: '5521999998888' })));
});

test('mesmo com permissões a mais na tabela, conta logada não cria pedido aceito nem lê pedidos', async () => {
  // simula marcar "Grant public schema access" no Data API do Neon
  await db.exec('grant all on public.pedidos, public.cardapio to authenticated');
  try {
    await falha(enviar(outraConta, pedido({ status: 'aceito' })));
    await falha(enviar(outraConta, pedido({ valor_final: 1 })));
    await falha(enviar(outraConta, pedido({ criado_em: '2020-01-01T00:00:00Z' })));
    await pedidoSalvo();
    assert.equal((await consegue(como(outraConta, 'select * from pedidos'))).length, 0);
    await naoAcha(como(outraConta, `update cardapio set config = '{}' where id = 1`));
  } finally {
    await db.exec(PERMISSOES_ORIGINAIS);
  }
});
