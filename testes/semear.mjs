// Prepara o emulador pra testar o painel no navegador ("npm run emulador").
// Cria duas contas de TESTE (só existem no emulador, neste computador):
//   - a da Natália, com o mesmo UID que está em ../firestore.rules (pode salvar)
//   - uma outra conta qualquer (não pode salvar)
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

console.log(`
  Emulador pronto. Deixe esta janela aberta e, em outro terminal, sirva o site:
      cd ..  e  python -m http.server 8765

  Site (modo teste):   http://localhost:8765/?emulador
  Painel (modo teste): http://localhost:8765/45ggmybgvmjq/?emulador
  Ver o banco:         http://127.0.0.1:4000/firestore

  Contas de teste (e-mail e senha estão no começo de testes/semear.mjs):
${CONTAS_TESTE.map((c) => `    - ${c.email}: ${c.quem}`).join('\n')}

  Ctrl+C pra parar.
`);
setInterval(() => {}, 1 << 30); // segura o emulador aberto até o Ctrl+C
