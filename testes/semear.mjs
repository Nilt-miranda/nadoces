// Prepara o emulador pra testar o painel no navegador ("npm run emulador").
// Cria duas contas de TESTE (só existem no emulador, neste computador):
//   - a da Natália, com o mesmo UID que está em ../firestore.rules (pode salvar)
//   - uma outra conta qualquer (não pode salvar)
// e três pedidos de exemplo pra ver a aba Pedidos do painel.
import { readFileSync } from 'node:fs';

const CONTAS_TESTE = [
  { quem: 'Natália (pode salvar)', email: 'natalia@teste.local', senha: 'FRWWYFUvdt', uid: null },
  { quem: 'outra conta (NÃO pode salvar)', email: 'outra@teste.local', senha: 'ESgB2PLFJ9', uid: 'uid-de-outra-pessoa' },
];

const regras = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
CONTAS_TESTE[0].uid = regras.match(/uid in \['([^']+)'\]/)[1];

const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-nadoces/accounts';
for (const conta of CONTAS_TESTE) {
  const resposta = await fetch(AUTH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, // "owner" = admin no emulador
    body: JSON.stringify({ localId: conta.uid, email: conta.email, password: conta.senha }),
  });
  if (!resposta.ok) throw new Error(`não deu pra criar ${conta.email}: ${await resposta.text()}`);
}

// ---------- pedidos de exemplo ----------
const emDias = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const horasAtras = (h) => new Date(Date.now() - h * 3600e3);
const PEDIDOS = [
  {
    status: 'novo', criadoEm: horasAtras(26), nome: 'Maria Silva', whatsapp: '5511987654321', dataFesta: emDias(12),
    observacoes: 'Tema Frozen, tons de azul e branco. Escrever "Alice 5 anos".',
    tipo: 'Aniversário', sabor: 'Ninho com Morango', precoKg: 110, kg: 2, pessoas: 20,
    docinhos: [{ nome: 'Brigadeiro', qtd: 50, precoCento: 130 }, { nome: 'Beijinho', qtd: 50, precoCento: 130 }],
    valorEstimado: 350, aConsultar: false,
  },
  {
    status: 'novo', criadoEm: horasAtras(3), nome: 'João Pereira', whatsapp: '5521998765432', dataFesta: emDias(6),
    observacoes: '', tipo: 'Temáticos', sabor: 'Brigadeiro', precoKg: 95, kg: 3, pessoas: 30,
    docinhos: [{ nome: 'Brigadeiro com confeito de chocolate', qtd: 100, precoCento: null }],
    valorEstimado: 285, aConsultar: true,
  },
  {
    status: 'aceito', criadoEm: horasAtras(72), nome: 'Ana Costa', whatsapp: '5511912345678', dataFesta: emDias(20),
    observacoes: 'Batizado, tons de branco e dourado.', tipo: 'Temáticos', sabor: 'Merengue de Morango', precoKg: 115,
    kg: 1.5, pessoas: 15, docinhos: [], valorEstimado: 172.5, aConsultar: false,
    valorFinal: 190, resposta: 'Olá, Ana! Seu pedido está confirmado 🎂', respondidoEm: horasAtras(70), respondidoPor: 'natalia@teste.local',
  },
];

// formato de valores da API REST do Firestore
function valor(v) {
  if (v === null) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(valor) } };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'object') return { mapValue: { fields: campos(v) } };
  return { stringValue: String(v) };
}
const campos = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, valor(v)]));

const FIRESTORE = 'http://127.0.0.1:8085/v1/projects/demo-nadoces/databases/(default)/documents/pedidos';
for (const pedido of PEDIDOS) {
  const resposta = await fetch(FIRESTORE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, // passa por cima das regras
    body: JSON.stringify({ fields: campos(pedido) }),
  });
  if (!resposta.ok) throw new Error(`não deu pra criar o pedido de exemplo: ${await resposta.text()}`);
}

console.log(`
  Emulador pronto. Deixe esta janela aberta e, em outro terminal, sirva o site:
      cd ..  e  python -m http.server 8765

  Site (modo teste):   http://localhost:8765/?emulador
  Painel (modo teste): http://localhost:8765/45ggmybgvmjq/?emulador
  Ver o banco:         http://127.0.0.1:4000/firestore

  Contas de teste (e-mail e senha estão no começo de testes/semear.mjs):
${CONTAS_TESTE.map((c) => `    - ${c.email}: ${c.quem}`).join('\n')}

  ${PEDIDOS.length} pedidos de exemplo criados (aba Pedidos do painel).

  Ctrl+C pra parar.
`);
setInterval(() => {}, 1 << 30); // segura o emulador aberto até o Ctrl+C
