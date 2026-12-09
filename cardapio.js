/*
 * Conversa com o Neon (banco do cardápio e dos pedidos). Usado pelo site e pelo painel.
 * Sem NEON_CONFIG, ou se o Neon não responder, o site continua com o que está em dados.js.
 */
export const CAMPOS_CONFIG = ['diasAntecedencia', 'mesesAgenda', 'gramasPorPessoa', 'docinhosPasso'];
// biblioteca do Neon (só o painel carrega: login da Natália)
export const NEON_JS = 'https://esm.sh/@neon/neon-js@0.10.2/supabase';

// Teste: em localhost, abrir a página com ?teste usa a branch de teste do Neon (NEON_CONFIG.teste).
export const usandoTeste = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).has('teste');

export function configNeon() {
  if (typeof NEON_CONFIG === 'undefined' || !NEON_CONFIG) return null;
  const c = usandoTeste ? NEON_CONFIG.teste : NEON_CONFIG;
  return c?.dataApi && c?.auth ? c : null;
}
export const neonConfigurado = () => !!configNeon();

// cardápio no formato salvo no banco, montado a partir de dados.js
export function cardapioLocal() {
  return structuredClone({
    config: Object.fromEntries(CAMPOS_CONFIG.map((c) => [c, CONFIG[c]])),
    sabores: SABORES.map((s) => ({ ...s, ativo: true })),
    docinhos: DOCINHOS.map((d) => ({ ...d, ativo: true })),
  });
}

const semBarra = (url) => url.replace(/\/$/, '');

// O Data API do Neon só aceita chamada com token. Visitante (sem login) usa o token de
// "anonymous" que o próprio Neon Auth entrega; vale 1 hora e fica guardado na aba.
async function tokenVisitante(tempo) {
  const chave = `nadoces-visitante:${configNeon().auth}`;
  try {
    const guardado = JSON.parse(sessionStorage.getItem(chave));
    if (guardado?.exp - 120 > Date.now() / 1000) return guardado.token;
  } catch { /* sem sessionStorage: pede de novo */ }
  const resposta = await fetch(`${semBarra(configNeon().auth)}/token/anonymous`, { signal: AbortSignal.timeout(tempo) });
  if (!resposta.ok) throw new Error(`token de visitante: erro ${resposta.status}`);
  const { token } = await resposta.json();
  try {
    const { exp } = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    sessionStorage.setItem(chave, JSON.stringify({ token, exp }));
  } catch { /* só não guarda */ }
  return token;
}

// O site fala direto com o Data API do Neon, como visitante.
// O Neon desliga o banco quando fica parado; a primeira chamada pode demorar uns segundos.
async function api(caminho, { tempo = 10000, headers = {}, ...opcoes } = {}) {
  const token = await tokenVisitante(tempo);
  const resposta = await fetch(`${semBarra(configNeon().dataApi)}/${caminho}`, {
    ...opcoes,
    headers: { Authorization: `Bearer ${token}`, ...headers },
    signal: AbortSignal.timeout(tempo),
  });
  if (!resposta.ok) {
    const corpo = await resposta.json().catch(() => ({}));
    throw Object.assign(new Error(corpo.message || `erro ${resposta.status}`), { status: resposta.status, codigo: corpo.code });
  }
  return resposta;
}

// Troca o conteúdo de CONFIG, SABORES e DOCINHOS (de dados.js) pelo que está salvo no Neon.
export async function aplicarCardapioRemoto() {
  if (!neonConfigurado()) return false;
  try {
    const [linha] = await (await api('cardapio?id=eq.1&select=config,sabores,docinhos', { tempo: 6000 })).json();
    if (!linha) return false;
    const { config = {}, sabores = [], docinhos = [] } = linha;

    const saboresAtivos = sabores.filter((s) => s.ativo !== false);
    if (!saboresAtivos.length) return false; // sem sabor a calculadora não funciona: fica com dados.js

    CAMPOS_CONFIG.forEach((c) => {
      if (Number(config[c]) > 0) CONFIG[c] = Number(config[c]);
    });
    SABORES.splice(0, SABORES.length, ...saboresAtivos.map((s) => ({ ...s, precoKg: Number(s.precoKg) })));
    DOCINHOS.splice(0, DOCINHOS.length, ...docinhos
      .filter((d) => d.ativo !== false)
      .map((d) => ({ ...d, precoCento: d.precoCento == null ? null : Number(d.precoCento) })));
    return true;
  } catch (erro) {
    console.warn('Cardápio do Neon indisponível, usando dados.js.', erro);
    return false;
  }
}

// Pedido feito pelo site: vai pra tabela "pedidos" e aparece no painel da Natália.
// Os campos precisam bater com a tabela (banco/nadoces.sql). Devolve o id do pedido.
export async function enviarPedido(pedido) {
  const id = crypto.randomUUID();
  await api('pedidos', {
    method: 'POST',
    tempo: 20000,
    headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ id, ...pedido }),
  });
  return id;
}

// número curto pra mostrar ao cliente e no painel
export const numeroPedido = (id) => id.slice(0, 6).toUpperCase();
