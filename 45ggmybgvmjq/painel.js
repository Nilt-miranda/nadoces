import { SDK, CAMINHO_CARDAPIO, CAMPOS_CONFIG, firebaseConfigurado, configFirebase, usandoEmulador, EMULADOR, cardapioLocal } from '../cardapio.js';

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const telas = { login: $('#tela-login'), carregando: $('#tela-carregando'), editor: $('#tela-editor') };
function mostrar(nome) {
  Object.entries(telas).forEach(([n, el]) => (el.hidden = n !== nome));
}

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

// ---------- início ----------
function abrirEditor(dados, { novo = false } = {}) {
  estado = dados;
  renderTudo();
  $('#aviso-novo').hidden = !novo;
  alterado = false;
  status(novo ? 'Ainda não salvo no painel' : 'Tudo salvo', novo ? 'pendente' : 'ok');
  mostrar('editor');
}

if (!firebaseConfigurado()) {
  $('#aviso-demo').hidden = false;
  abrirEditor(cardapioLocal());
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

  auth.onAuthStateChanged(autenticacao, async (usuario) => {
    $('#conta').hidden = !usuario;
    if (!usuario) {
      salvarNoFirebase = null;
      $('#login-senha').value = '';
      mostrar('login');
      return;
    }
    $('#conta-email').textContent = usuario.email;
    mostrar('carregando');
    salvarNoFirebase = (dados) => fs.setDoc(ref, { ...dados, atualizadoEm: fs.serverTimestamp(), atualizadoPor: usuario.email });
    try {
      const snap = await fs.getDoc(ref);
      if (snap.exists()) {
        const { config = {}, sabores = [], docinhos = [] } = snap.data();
        abrirEditor({ config: { ...cardapioLocal().config, ...config }, sabores, docinhos });
      } else {
        abrirEditor(cardapioLocal(), { novo: true });
      }
    } catch (err) {
      console.error(err);
      telas.carregando.textContent = 'Não deu pra carregar o cardápio. Confira a internet e recarregue a página.';
    }
  });
}
