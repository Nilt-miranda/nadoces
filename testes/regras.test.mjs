// Testes das regras de segurança (../firestore.rules) no emulador do Firestore.
// Rodar: npm test (dentro desta pasta). Não usa o projeto real do Firebase.
import { readFileSync } from 'node:fs';
import { test, before, beforeEach, after } from 'node:test';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';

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

test('ninguém lê nem grava fora do cardápio (nem a Natália)', async () => {
  await assertFails(getDoc(doc(visitante(), 'pedidos/qualquer')));
  await assertFails(setDoc(doc(visitante(), 'pedidos/qualquer'), { teste: true }));
  await assertFails(setDoc(doc(natalia(), 'site/outra-coisa'), { teste: true }));
});
