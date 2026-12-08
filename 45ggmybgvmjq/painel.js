import { SDK, CAMINHO_CARDAPIO, CAMPOS_CONFIG, firebaseConfigurado, configFirebase, usandoEmulador, EMULADOR, cardapioLocal, numeroPedido } from '../cardapio.js';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const telas = { login: $('#tela-login'), carregando: $('#tela-carregando'), painel: $('#tela-painel') };
function mostrar(nome) {
  Object.entries(telas).forEach(([n, el]) => (el.hidden = n !== nome));
}

// ---------- abas ----------
const ABAS = { pedidos: $('#aba-pedidos'), cardapio: $('#tela-editor') };
function abrirAba(nome) {
  Object.entries(ABAS).forEach(([n, el]) => (el.hidden = n !== nome));
  $$('[data-aba]').forEach((b) => b.setAttribute('aria-selected', b.dataset.aba === nome));
}
$$('[data-aba]').forEach((b) => b.addEventListener('click', () => abrirAba(b.dataset.aba)));

// ---------- estado do cardápio ----------
let estado = null;
let alterado = false;
let salvarNoFirebase = null; // definido quando o Firebase está configurado e ela entrou

const LISTAS = {
  sabores: {
    el: '#lista-sabores',
    temIcone: true,
    placeholder: 'Nome do sabor',
    novo: () => ({ nome: '', icone: '🎂', precoKg: null, massa: '', recheio: '', cobertura: '', ativo: true }),
    campos: [
      { campo: 'precoKg', rotulo: 'Preço por kg (R$)', numero: true },
      { campo: 'massa', rotulo: 'Massa' },
      { campo: 'recheio', rotulo: 'Recheio' },
      { campo: 'cobertura', rotulo: 'Cobertura' },
    ],
  },
  docinhos: {
    el: '#lista-docinhos',
    placeholder: 'Nome do docinho',
    novo: () => ({ nome: '', desc: '', precoCento: null, ativo: true }),
    campos: [
      { campo: 'precoCento', rotulo: 'Preço do cento (R$)', numero: true, vazio: 'consultar valor' },
      { campo: 'desc', rotulo: 'Descrição (opcional)' },
    ],
  },
};

function marcarAlterado() {
  alterado = true;
  status('Alterações não salvas', 'pendente');
}

function status(texto, tipo = '') {
  const el = $('#status');
  el.textContent = texto;
  el.className = tipo ? `status--${tipo}` : '';
}

function criarInput(valor, { numero, vazio } = {}) {
  const input = document.createElement('input');
  if (numero) {
    input.type = 'number';
    input.min = '0';
    input.step = '0.01';
    input.inputMode = 'decimal';
    if (vazio) input.placeholder = vazio;
  }
  input.value = valor ?? '';
  return input;
}

function renderLista(chave) {
  const def = LISTAS[chave];
  const lista = $(def.el);
  lista.replaceChildren();
  estado[chave].forEach((item, i) => {
    const card = document.createElement('div');
    card.className = 'item-edit';
    card.classList.toggle('item-edit--oculto', item.ativo === false);

    const topo = document.createElement('div');
    topo.className = 'item-edit__topo';
    if (def.temIcone) {
      const icone = criarInput(item.icone);
      icone.className = 'item-edit__icone';
      icone.maxLength = 8;
      icone.setAttribute('aria-label', 'Ícone (emoji)');
      icone.addEventListener('input', () => { item.icone = icone.value; marcarAlterado(); });
      topo.append(icone);
    }
    const nome = criarInput(item.nome);
    nome.className = 'item-edit__nome';
    nome.placeholder = def.placeholder;
    nome.setAttribute('aria-label', def.placeholder);
    nome.dataset.erro = `${chave}-${i}-nome`;
    nome.addEventListener('input', () => { item.nome = nome.value; marcarAlterado(); });
    topo.append(nome);

    const acoes = document.createElement('div');
    acoes.className = 'item-edit__acoes';
    const botao = (texto, rotulo, acao, desabilitado) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = texto;
      b.setAttribute('aria-label', `${rotulo} ${item.nome || 'item'}`);
      b.title = rotulo;
      b.disabled = desabilitado;
      b.addEventListener('click', acao);
      acoes.append(b);
    };
    const mover = (delta) => {
      const lista = estado[chave];
      [lista[i], lista[i + delta]] = [lista[i + delta], lista[i]];
      marcarAlterado();
      renderLista(chave);
    };
    botao('↑', 'Subir', () => mover(-1), i === 0);
    botao('↓', 'Descer', () => mover(1), i === estado[chave].length - 1);
    botao('✕', 'Remover', () => {
      if (!confirm(`Remover "${item.nome || 'este item'}"?`)) return;
      estado[chave].splice(i, 1);
      marcarAlterado();
      renderLista(chave);
    }, false);
    topo.append(acoes);
    card.append(topo);

    const campos = document.createElement('div');
    campos.className = 'item-edit__campos';
    def.campos.forEach((c) => {
      const label = document.createElement('label');
      label.textContent = c.rotulo;
      const input = criarInput(item[c.campo], c);
      input.dataset.erro = `${chave}-${i}-${c.campo}`;
      input.addEventListener('input', () => {
        item[c.campo] = c.numero ? (input.value === '' ? null : Number(input.value)) : input.value;
        marcarAlterado();
      });
      label.append(input);
      campos.append(label);
    });
    card.append(campos);

    const check = document.createElement('label');
    check.className = 'item-edit__check';
    const ativo = document.createElement('input');
    ativo.type = 'checkbox';
    ativo.checked = item.ativo !== false;
    ativo.addEventListener('change', () => {
      item.ativo = ativo.checked;
      card.classList.toggle('item-edit--oculto', !ativo.checked);
      marcarAlterado();
    });
    check.append(ativo, ' Mostrar no site');
    card.append(check);

    lista.append(card);
  });
}

function renderTudo() {
  renderLista('sabores');
  renderLista('docinhos');
  $$('[data-config]').forEach((input) => (input.value = estado.config[input.dataset.config] ?? ''));
}

$$('[data-config]').forEach((input) => input.addEventListener('input', () => {
  estado.config[input.dataset.config] = input.value === '' ? null : Number(input.value);
  marcarAlterado();
}));

Object.entries({ sabores: '#add-sabor', docinhos: '#add-docinho' }).forEach(([chave, botao]) => {
  $(botao).addEventListener('click', () => {
    estado[chave].push(LISTAS[chave].novo());
    marcarAlterado();
    renderLista(chave);
    $(`${LISTAS[chave].el} .item-edit:last-child .item-edit__nome`).focus();
  });
});

// ---------- validação ----------
function validar() {
  const erro = (msg, chave) => ({ msg, chave });
  for (const [i, s] of estado.sabores.entries()) {
    if (!s.nome?.trim()) return erro('Todo sabor precisa de um nome.', `sabores-${i}-nome`);
    if (!(s.precoKg > 0)) return erro(`Confira o preço por kg de "${s.nome}".`, `sabores-${i}-precoKg`);
  }
  if (!estado.sabores.some((s) => s.ativo !== false)) return erro('Deixe pelo menos um sabor aparecendo no site.');
  for (const [i, d] of estado.docinhos.entries()) {
    if (!d.nome?.trim()) return erro('Todo docinho precisa de um nome.', `docinhos-${i}-nome`);
    if (d.precoCento != null && !(d.precoCento > 0)) return erro(`Confira o preço do cento de "${d.nome}".`, `docinhos-${i}-precoCento`);
  }
  for (const input of $$('[data-config]')) {
    const v = estado.config[input.dataset.config];
    if (!Number.isInteger(v) || v < +input.min || v > +input.max) {
      return { msg: `"${input.parentElement.firstChild.textContent.trim()}" precisa ser um número entre ${input.min} e ${input.max}.`, input };
    }
  }
  return null;
}

// limpa espaços e garante os tipos antes de salvar
const limpo = () => ({
  config: Object.fromEntries(CAMPOS_CONFIG.map((c) => [c, estado.config[c]])),
  sabores: estado.sabores.map((s) => ({
    nome: s.nome.trim(), icone: (s.icone || '').trim(), precoKg: s.precoKg,
    massa: (s.massa || '').trim(), recheio: (s.recheio || '').trim(), cobertura: (s.cobertura || '').trim(),
    ativo: s.ativo !== false,
  })),
  docinhos: estado.docinhos.map((d) => ({
    nome: d.nome.trim(), desc: (d.desc || '').trim(), precoCento: d.precoCento ?? null, ativo: d.ativo !== false,
  })),
});

$('#salvar').addEventListener('click', async () => {
  $$('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  const problema = validar();
  if (problema) {
    status(problema.msg, 'erro');
    const campo = problema.input ?? (problema.chave && $(`[data-erro="${problema.chave}"]`));
    if (campo) {
      campo.setAttribute('aria-invalid', 'true');
      campo.focus();
    }
    return;
  }
  if (!salvarNoFirebase) {
    status('Modo demonstração: nada foi salvo.', 'erro');
    return;
  }
  const botao = $('#salvar');
  botao.disabled = true;
  status('Salvando…');
  try {
    await salvarNoFirebase(limpo());
    alterado = false;
    $('#aviso-novo').hidden = true;
    const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    status(`Salvo às ${hora}. O site já mostra o cardápio novo.`, 'ok');
  } catch (e) {
    console.error(e);
    status(e.code === 'permission-denied'
      ? 'Esta conta não tem permissão pra salvar. Confira o UID nas regras do Firestore.'
      : 'Não deu pra salvar. Confira a internet e tente de novo.', 'erro');
  } finally {
    botao.disabled = false;
  }
});

window.addEventListener('beforeunload', (e) => {
  if (alterado) e.preventDefault();
});

// ---------- pedidos ----------
let pedidos = [];
let filtro = 'novo';
let acoesPedido = null; // definido quando ela entra (Firebase)

const STATUS = { novo: 'Novo', aceito: 'Aceito', recusado: 'Recusado' };
const MOTIVOS = { agenda: 'Agenda cheia nessa data', prazo: 'Prazo muito curto', outro: 'Outro motivo' };
const kgFmt = (kg) => `${Number(kg).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;
const dataBR = (iso) => new Date(`${iso}T12:00`).toLocaleDateString('pt-BR');
const dataFesta = (iso) => new Date(`${iso}T12:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
const wppFmt = (d = '') => (d.startsWith('55') && d.length >= 12 ? `(${d.slice(2, 4)}) ${d.slice(4, -4)}-${d.slice(-4)}` : d);
const linkWpp = (numero, msg) => `https://wa.me/${numero}${msg ? `?text=${encodeURIComponent(msg)}` : ''}`;
const primeiroNome = (nome) => String(nome).trim().split(/\s+/)[0];

function faltam(iso) {
  const hoje = new Date();
  hoje.setHours(12, 0, 0, 0);
  const dias = Math.round((new Date(`${iso}T12:00`) - hoje) / 864e5);
  if (dias < 0) return 'já passou';
  if (dias === 0) return 'é hoje';
  return dias === 1 ? 'amanhã' : `daqui a ${dias} dias`;
}

function avisoPedidos(texto) {
  const el = $('#pedidos-vazio');
  el.textContent = texto;
  el.hidden = !texto;
}

function receberPedidos(lista) {
  pedidos = lista;
  const novos = pedidos.filter((p) => p.status === 'novo').length;
  const contador = $('#contador-novos');
  contador.textContent = novos;
  contador.hidden = novos === 0;
  document.title = `${novos ? `(${novos}) ` : ''}Painel · NaDoces`;
  $$('[data-filtro]').forEach((b) => {
    const qtd = b.dataset.filtro === 'todos' ? pedidos.length : pedidos.filter((p) => p.status === b.dataset.filtro).length;
    b.dataset.qtd = qtd;
  });
  renderPedidos();
}

const quando = (p) => p.criadoEm?.toDate?.() ?? new Date(0);
const ORDEM = {
  novo: (a, b) => quando(a) - quando(b), // fila: o mais antigo primeiro
  aceito: (a, b) => a.dataFesta.localeCompare(b.dataFesta), // agenda: a festa mais próxima primeiro
  recusado: (a, b) => quando(b) - quando(a),
  todos: (a, b) => quando(b) - quando(a),
};
const VAZIO = {
  novo: 'Nenhum pedido novo por enquanto. Quando alguém pedir pelo site, aparece aqui na hora.',
  aceito: 'Nenhum pedido aceito ainda.',
  recusado: 'Nenhum pedido recusado.',
  todos: 'Nenhum pedido ainda.',
};

function renderPedidos() {
  $$('[data-filtro]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.filtro === filtro));
  const lista = pedidos
    .filter((p) => filtro === 'todos' || p.status === filtro)
    .sort(ORDEM[filtro]);
  if (acoesPedido || pedidos.length) avisoPedidos(lista.length ? '' : VAZIO[filtro]);
  $('#lista-pedidos').innerHTML = lista.map(cartaoPedido).join('');
}

function cartaoPedido(p) {
  const recebido = quando(p).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const linha = (rotulo, valor) => (valor ? `<div><dt>${rotulo}</dt><dd>${valor}</dd></div>` : '');
  const docinhos = (p.docinhos ?? []).map((d) => `${esc(d.qtd)} ${esc(d.nome)}${d.precoCento == null ? ' (consultar)' : ''}`).join('<br>');
  const acoes = p.status === 'novo'
    ? `<button type="button" class="btn btn--primario btn--sm" data-acao="aceitar">Aceitar</button>
       <button type="button" class="btn btn--contorno btn--sm" data-acao="recusar">Recusar</button>`
    : `${p.resposta ? `<a class="btn btn--wpp btn--sm" href="${esc(linkWpp(p.whatsapp, p.resposta))}" target="_blank" rel="noopener">Reenviar mensagem</a>` : ''}
       <button type="button" class="btn btn--contorno btn--sm" data-acao="voltar">Voltar pra novos</button>`;
  return `<article class="pedido-card pedido-card--${esc(p.status)}" data-id="${esc(p.id)}">
    <header class="pedido-card__topo">
      <div>
        <h3>${esc(p.nome)}</h3>
        <p class="pedido-card__meta">Nº ${esc(numeroPedido(p.id))} · recebido ${esc(recebido)}</p>
      </div>
      <span class="selo-status selo-status--${esc(p.status)}">${esc(STATUS[p.status] ?? p.status)}</span>
    </header>
    <dl class="pedido-card__dados">
      ${linha('Festa', `${esc(dataFesta(p.dataFesta))} <small>(${faltam(p.dataFesta)})</small>`)}
      ${linha('Bolo', `${esc(p.tipo)} · <strong>${esc(p.sabor)}</strong><br>${esc(kgFmt(p.kg))} · aprox. ${esc(p.pessoas)} pessoas · ${brl(p.precoKg)}/kg`)}
      ${linha('Docinhos', docinhos)}
      ${linha('Detalhes', p.observacoes ? esc(p.observacoes).replace(/\n/g, '<br>') : '')}
      ${linha('Estimado', `${brl(p.valorEstimado)}${p.aConsultar ? ' <small>+ docinhos a consultar</small>' : ''}`)}
      ${p.status === 'aceito' && p.valorFinal != null ? linha('Valor final', `<strong>${brl(p.valorFinal)}</strong>`) : ''}
      ${p.status === 'recusado' ? linha('Motivo', esc(MOTIVOS[p.motivo] ?? '')) : ''}
      ${linha('WhatsApp', `<a href="${esc(linkWpp(p.whatsapp))}" target="_blank" rel="noopener">${esc(wppFmt(p.whatsapp))}</a>`)}
    </dl>
    <div class="pedido-card__acoes">
      ${acoes}
      <button type="button" class="painel__link pedido-card__apagar" data-acao="apagar">Apagar</button>
    </div>
  </article>`;
}

$$('[data-filtro]').forEach((b) => b.addEventListener('click', () => {
  filtro = b.dataset.filtro;
  renderPedidos();
}));

$('#lista-pedidos').addEventListener('click', async (e) => {
  const botao = e.target.closest('[data-acao]');
  if (!botao || !acoesPedido) return;
  const p = pedidos.find((x) => x.id === botao.closest('[data-id]').dataset.id);
  if (!p) return;
  const acao = botao.dataset.acao;
  if (acao === 'aceitar' || acao === 'recusar') return abrirResposta(p, acao);
  if (acao === 'voltar' && !confirm(`Voltar o pedido de ${p.nome} para "Novos"? O valor e a resposta salvos são apagados.`)) return;
  if (acao === 'apagar' && !confirm(`Apagar o pedido de ${p.nome}? Não dá pra desfazer.`)) return;
  botao.disabled = true;
  try {
    await (acao === 'voltar' ? acoesPedido.voltarParaNovos(p.id) : acoesPedido.apagar(p.id));
  } catch (err) {
    console.error(err);
    botao.disabled = false;
    alert('Não deu pra fazer isso agora. Confira a internet e tente de novo.');
  }
});

// ---------- aceitar / recusar ----------
const dlgResposta = $('#dialogo-resposta');
const formResposta = $('#form-resposta');
let respondendo = null; // { pedido, modo }
let mensagemMexida = false;

function mensagemAceite(p, valor) {
  return [
    `Olá, ${primeiroNome(p.nome)}! Aqui é a ${CONFIG.nomeConfeiteira}, da NaDoces 💜`,
    '',
    `Seu pedido nº ${numeroPedido(p.id)} para ${dataBR(p.dataFesta)} está confirmado! 🎂`,
    `• Bolo de ${p.sabor} (${p.tipo}), ${kgFmt(p.kg)}`,
    ...(p.docinhos ?? []).map((d) => `• ${d.qtd} ${d.nome}`),
    '',
    `Valor: ${valor > 0 ? brl(valor) : 'R$ …'}`,
    '',
    'Me responde por aqui pra combinarmos os detalhes, o pagamento e a retirada. 😊',
  ].join('\n');
}

function mensagemRecusa(p, motivo) {
  const porque = {
    agenda: ', porque minha agenda já está cheia nesse dia',
    prazo: ', porque o prazo ficou curto pra eu preparar com o cuidado que ele merece',
  }[motivo] ?? '';
  return [
    `Olá, ${primeiroNome(p.nome)}! Aqui é a ${CONFIG.nomeConfeiteira}, da NaDoces 💜`,
    '',
    `Obrigada pelo pedido nº ${numeroPedido(p.id)} para ${dataBR(p.dataFesta)}. Infelizmente não vou conseguir atender${porque}. 😔`,
    '',
    'Se quiser, me chama aqui pra vermos outra data. 💜',
  ].join('\n');
}

function atualizarMensagem() {
  if (mensagemMexida || !respondendo) return;
  const { pedido, modo } = respondendo;
  $('#resposta-msg').value = modo === 'aceitar'
    ? mensagemAceite(pedido, Number($('#resposta-valor').value))
    : mensagemRecusa(pedido, formResposta.motivo.value);
}

function erroResposta(texto) {
  const el = $('#resposta-erro');
  el.textContent = texto;
  el.hidden = !texto;
}

function abrirResposta(pedido, modo) {
  respondendo = { pedido, modo };
  mensagemMexida = false;
  const aceitar = modo === 'aceitar';
  $('#resposta-titulo').textContent = `${aceitar ? 'Aceitar' : 'Recusar'} o pedido de ${primeiroNome(pedido.nome)}`;
  $('#resposta-sub').textContent = `${dataFesta(pedido.dataFesta)} · ${pedido.sabor}, ${kgFmt(pedido.kg)} · estimado ${brl(pedido.valorEstimado)}`;
  $$('[data-so]', formResposta).forEach((el) => (el.hidden = el.dataset.so !== modo));
  $('#resposta-valor').value = pedido.valorEstimado ?? '';
  formResposta.motivo.value = 'agenda';
  $('#resposta-confirmar').textContent = aceitar ? 'Aceitar pedido' : 'Recusar pedido';
  $('#resposta-confirmar').className = `btn btn--sm ${aceitar ? 'btn--primario' : 'btn--perigo'}`;
  erroResposta('');
  formResposta.hidden = false;
  $('#resposta-ok').hidden = true;
  atualizarMensagem();
  dlgResposta.showModal();
  (aceitar ? $('#resposta-valor') : formResposta.motivo[0]).focus();
}

$('#resposta-valor').addEventListener('input', atualizarMensagem);
$$('input[name="motivo"]').forEach((r) => r.addEventListener('change', atualizarMensagem));
$('#resposta-msg').addEventListener('input', () => (mensagemMexida = true));
$('#resposta-cancelar').addEventListener('click', () => dlgResposta.close());
$('#resposta-fechar').addEventListener('click', () => dlgResposta.close());
$('#resposta-wpp').addEventListener('click', () => setTimeout(() => dlgResposta.close(), 300));

formResposta.addEventListener('submit', async (e) => {
  e.preventDefault();
  const { pedido, modo } = respondendo;
  const aceitar = modo === 'aceitar';
  const valor = Number($('#resposta-valor').value);
  const mensagem = $('#resposta-msg').value.trim();
  if (aceitar && !(valor > 0)) {
    erroResposta('Coloque o valor final do pedido.');
    $('#resposta-valor').focus();
    return;
  }
  if (!mensagem) {
    erroResposta('Escreva a mensagem pro cliente.');
    $('#resposta-msg').focus();
    return;
  }
  const botao = $('#resposta-confirmar');
  botao.disabled = true;
  erroResposta('');
  try {
    await acoesPedido.responder(pedido.id, aceitar
      ? { status: 'aceito', valorFinal: Math.round(valor * 100) / 100, resposta: mensagem }
      : { status: 'recusado', motivo: formResposta.motivo.value, resposta: mensagem });
    $('#resposta-ok-titulo').textContent = aceitar ? 'Pedido aceito ✓' : 'Pedido recusado';
    $('#resposta-wpp').href = linkWpp(pedido.whatsapp, mensagem);
    formResposta.hidden = true;
    $('#resposta-ok').hidden = false;
    $('#resposta-wpp').focus();
  } catch (err) {
    console.error(err);
    erroResposta(err.code === 'permission-denied'
      ? 'Esta conta não tem permissão pra responder pedidos.'
      : 'Não deu pra salvar. Confira a internet e tente de novo.');
  } finally {
    botao.disabled = false;
  }
});

// ---------- início ----------
function abrirEditor(dados, { novo = false } = {}) {
  estado = dados;
  renderTudo();
  $('#aviso-novo').hidden = !novo;
  alterado = false;
  status(novo ? 'Ainda não salvo no painel' : 'Tudo salvo', novo ? 'pendente' : 'ok');
}

if (!firebaseConfigurado()) {
  $('#aviso-demo').hidden = false;
  abrirEditor(cardapioLocal());
  avisoPedidos('Os pedidos feitos no site aparecem aqui depois que o Firebase estiver configurado.');
  mostrar('painel');
  abrirAba('cardapio');
} else {
  iniciarFirebase();
}

async function iniciarFirebase() {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);
  const app = initializeApp(configFirebase());
  const autenticacao = auth.getAuth(app);
  const db = fs.getFirestore(app);
  if (usandoEmulador) {
    auth.connectAuthEmulator(autenticacao, EMULADOR.auth, { disableWarnings: true });
    fs.connectFirestoreEmulator(db, ...EMULADOR.firestore);
    $('#aviso-emulador').hidden = false;
    $$('a[href="../"]').forEach((a) => (a.href = '../?emulador'));
  }
  const ref = fs.doc(db, ...CAMINHO_CARDAPIO);

  const erroLogin = (texto) => {
    const el = $('#login-erro');
    el.textContent = texto;
    el.hidden = !texto;
  };
  const MENSAGENS = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'Confira o e-mail.',
    'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
    'auth/network-request-failed': 'Sem conexão com a internet.',
  };

  $('#form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    erroLogin('');
    try {
      await auth.signInWithEmailAndPassword(autenticacao, $('#login-email').value.trim(), $('#login-senha').value);
    } catch (err) {
      erroLogin(MENSAGENS[err.code] ?? 'Não deu pra entrar. Tente de novo.');
    }
  });

  $('#esqueci').addEventListener('click', async () => {
    const email = $('#login-email').value.trim();
    if (!email) {
      erroLogin('Digite seu e-mail acima e clique de novo em "Esqueci minha senha".');
      $('#login-email').focus();
      return;
    }
    try {
      await auth.sendPasswordResetEmail(autenticacao, email);
      erroLogin('Se esse e-mail tiver acesso, chega nele um link pra criar uma senha nova.');
    } catch (err) {
      erroLogin(MENSAGENS[err.code] ?? 'Não deu pra enviar o e-mail agora.');
    }
  });

  $('#sair').addEventListener('click', () => {
    if (alterado && !confirm('Tem alterações não salvas. Sair mesmo assim?')) return;
    alterado = false;
    auth.signOut(autenticacao);
  });

  // pedidos: lista ao vivo + ações (aceitar, recusar, voltar, apagar)
  let pararPedidos = null;
  function ouvirPedidos(email) {
    avisoPedidos('Carregando pedidos…');
    const q = fs.query(fs.collection(db, 'pedidos'), fs.orderBy('criadoEm', 'desc'), fs.limit(300));
    pararPedidos = fs.onSnapshot(q, (snap) => {
      receberPedidos(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) })));
    }, (err) => {
      console.error(err);
      receberPedidos([]);
      avisoPedidos(err.code === 'permission-denied'
        ? 'Esta conta não tem acesso aos pedidos. Confira o UID nas regras do Firestore.'
        : 'Não deu pra carregar os pedidos. Confira a internet e recarregue a página.');
    });
    const limparResposta = { valorFinal: fs.deleteField(), motivo: fs.deleteField(), resposta: fs.deleteField(), respondidoEm: fs.deleteField(), respondidoPor: fs.deleteField() };
    acoesPedido = {
      responder: (id, dados) => fs.updateDoc(fs.doc(db, 'pedidos', id), {
        ...limparResposta, ...dados, respondidoEm: fs.serverTimestamp(), respondidoPor: email,
      }),
      voltarParaNovos: (id) => fs.updateDoc(fs.doc(db, 'pedidos', id), { ...limparResposta, status: 'novo' }),
      apagar: (id) => fs.deleteDoc(fs.doc(db, 'pedidos', id)),
    };
  }

  auth.onAuthStateChanged(autenticacao, async (usuario) => {
    $('#conta').hidden = !usuario;
    pararPedidos?.();
    pararPedidos = null;
    acoesPedido = null;
    if (!usuario) {
      receberPedidos([]);
      salvarNoFirebase = null;
      $('#login-senha').value = '';
      mostrar('login');
      return;
    }
    $('#conta-email').textContent = usuario.email;
    mostrar('carregando');
    ouvirPedidos(usuario.email);
    salvarNoFirebase = (dados) => fs.setDoc(ref, { ...dados, atualizadoEm: fs.serverTimestamp(), atualizadoPor: usuario.email });
    try {
      const snap = await fs.getDoc(ref);
      if (snap.exists()) {
        const { config = {}, sabores = [], docinhos = [] } = snap.data();
        abrirEditor({ config: { ...cardapioLocal().config, ...config }, sabores, docinhos });
      } else {
        abrirEditor(cardapioLocal(), { novo: true });
      }
      mostrar('painel');
      abrirAba('pedidos');
    } catch (err) {
      console.error(err);
      telas.carregando.textContent = 'Não deu pra carregar o cardápio. Confira a internet e recarregue a página.';
    }
  });
}
