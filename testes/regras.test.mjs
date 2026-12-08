// Testes das regras de segurança (../firestore.rules) no emulador do Firestore.
// Rodar: npm test (dentro desta pasta). Não usa o projeto real do Firebase.
import { readFileSync } from 'node:fs';
import { test, before, beforeEach, after } from 'node:test';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, collection, serverTimestamp } from 'firebase/firestore';

const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
// usa o mesmo UID que estiver escrito nas regras (o texto de exemplo ou o UID real dela)
const UID_NATALIA = regras.match(/uid in \['([^']+)'\]/)[1];

const CARDAPIO = {
  config: { diasAntecedencia: 5, gramasPorPessoa: 100, docinhosPasso: 10 },
  sabores: [{ nome: 'Brigadeiro', icone: '🍫', precoKg: 95, massa: 'Chocolate', recheio: 'Brigadeiro', cobertura: 'Brigadeiro', ativo: true }],
  docinhos: [{ nome: 'Beijinho', desc: 'De coco', precoCento: 130, ativo: true }],
};

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-nadoces',
    firestore: { rules: regras, host: '127.0.0.1', port: 8085 },
  });
});
beforeEach(async () => {
  await env.clearFirestore();
  // cardápio já salvo, criado por fora das regras
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'site/cardapio'), CARDAPIO));
});
after(() => env.cleanup());

const visitante = () => env.unauthenticatedContext().firestore();
const outraConta = () => env.authenticatedContext('uid-de-outra-pessoa', { email: 'outra@exemplo.com' }).firestore();
const natalia = () => env.authenticatedContext(UID_NATALIA, { email: 'natalia@exemplo.com' }).firestore();

test('visitante do site consegue ler o cardápio', async () => {
  await assertSucceeds(getDoc(doc(visitante(), 'site/cardapio')));
});

test('visitante NÃO consegue alterar o cardápio', async () => {
  await assertFails(setDoc(doc(visitante(), 'site/cardapio'), { ...CARDAPIO, sabores: [] }));
});

test('visitante NÃO consegue apagar o cardápio', async () => {
  await assertFails(deleteDoc(doc(visitante(), 'site/cardapio')));
});

test('outra conta logada NÃO consegue alterar o cardápio', async () => {
  await assertFails(setDoc(doc(outraConta(), 'site/cardapio'), { ...CARDAPIO, sabores: [] }));
});

test('a Natália consegue salvar o cardápio', async () => {
  const novo = { ...CARDAPIO, sabores: [{ ...CARDAPIO.sabores[0], precoKg: 99 }] };
  await assertSucceeds(setDoc(doc(natalia(), 'site/cardapio'), novo));
  const salvo = await getDoc(doc(visitante(), 'site/cardapio'));
  if (salvo.data().sabores[0].precoKg !== 99) throw new Error('o preço novo não foi salvo');
});

test('ninguém lê nem grava fora do cardápio e dos pedidos (nem a Natália)', async () => {
  await assertFails(getDoc(doc(visitante(), 'outra/qualquer')));
  await assertFails(setDoc(doc(visitante(), 'outra/qualquer'), { teste: true }));
  await assertFails(setDoc(doc(natalia(), 'site/outra-coisa'), { teste: true }));
});

// ---------- pedidos ----------
// do jeito que o site envia (a hora vem do servidor)
const pedido = (mudancas = {}) => ({
  status: 'novo',
  criadoEm: serverTimestamp(),
  nome: 'Maria Silva',
  whatsapp: '5511987654321',
  dataFesta: '2026-12-20',
  observacoes: 'Tema Frozen, tons de azul',
  tipo: 'Aniversário',
  sabor: 'Brigadeiro',
  precoKg: 95,
  kg: 2,
  pessoas: 20,
  docinhos: [{ nome: 'Beijinho', qtd: 50, precoCento: 130 }],
  valorEstimado: 255,
  aConsultar: false,
  ...mudancas,
});
const pedidos = (db) => collection(db, 'pedidos');
// pedido que já está no banco, criado por fora das regras
async function pedidoSalvo() {
  await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'pedidos/p1'), { ...pedido(), criadoEm: new Date() }));
  return 'pedidos/p1';
}

test('visitante consegue enviar um pedido', async () => {
  await assertSucceeds(addDoc(pedidos(visitante()), pedido()));
});

test('observações são opcionais', async () => {
  const { observacoes, ...semObs } = pedido();
  await assertSucceeds(addDoc(pedidos(visitante()), semObs));
});

test('visitante NÃO consegue enviar pedido já aceito', async () => {
  await assertFails(addDoc(pedidos(visitante()), pedido({ status: 'aceito' })));
});

test('pedido sem nome ou com WhatsApp inválido é recusado', async () => {
  await assertFails(addDoc(pedidos(visitante()), pedido({ nome: '' })));
  await assertFails(addDoc(pedidos(visitante()), pedido({ whatsapp: '11 9 8765-4321' })));
  const { nome, ...semNome } = pedido();
  await assertFails(addDoc(pedidos(visitante()), semNome));
});

test('pedido com campo a mais (ex.: valor final) é recusado', async () => {
  await assertFails(addDoc(pedidos(visitante()), pedido({ valorFinal: 1 })));
});

test('pedido com hora inventada é recusado', async () => {
  await assertFails(addDoc(pedidos(visitante()), pedido({ criadoEm: new Date('2020-01-01') })));
});

test('pedido com valores absurdos é recusado', async () => {
  await assertFails(addDoc(pedidos(visitante()), pedido({ kg: 0 })));
  await assertFails(addDoc(pedidos(visitante()), pedido({ kg: 500 })));
  await assertFails(addDoc(pedidos(visitante()), pedido({ docinhos: Array(21).fill({ nome: 'x', qtd: 10 }) })));
  await assertFails(addDoc(pedidos(visitante()), pedido({ observacoes: 'x'.repeat(1001) })));
});

test('visitante NÃO lê, NÃO altera e NÃO apaga pedidos', async () => {
  const caminho = await pedidoSalvo();
  await assertFails(getDoc(doc(visitante(), caminho)));
  await assertFails(getDocs(pedidos(visitante())));
  await assertFails(updateDoc(doc(visitante(), caminho), { status: 'aceito' }));
  await assertFails(deleteDoc(doc(visitante(), caminho)));
});

test('outra conta logada NÃO lê nem responde pedidos', async () => {
  const caminho = await pedidoSalvo();
  await assertFails(getDocs(pedidos(outraConta())));
  await assertFails(updateDoc(doc(outraConta(), caminho), { status: 'aceito' }));
});

test('a Natália vê, aceita, recusa e apaga pedidos', async () => {
  const caminho = await pedidoSalvo();
  await assertSucceeds(getDocs(pedidos(natalia())));
  await assertSucceeds(updateDoc(doc(natalia(), caminho), { status: 'aceito', valorFinal: 280, respondidoEm: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(natalia(), caminho), { status: 'recusado', motivo: 'agenda' }));
  await assertSucceeds(deleteDoc(doc(natalia(), caminho)));
});

test('nem a Natália põe um status que não existe', async () => {
  const caminho = await pedidoSalvo();
  await assertFails(updateDoc(doc(natalia(), caminho), { status: 'qualquer' }));
});
