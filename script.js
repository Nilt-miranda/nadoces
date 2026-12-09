import { aplicarCardapioRemoto, enviarPedido, numeroPedido, neonConfigurado } from './cardapio.js?v=1.0.0';

// cardápio salvo pelo painel (Neon); se não der, segue com dados.js
await aplicarCardapioRemoto();

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // textos do cardápio vêm do painel
const linkWpp = (msg) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(msg)}`;

// ---------- textos vindos da configuração ----------
$$('.js-nome').forEach((el) => (el.textContent = CONFIG.nomeConfeiteira));
const precoMinimo = Math.min(...SABORES.map((s) => s.precoKg));
$$('.js-preco-kg').forEach((el) => (el.textContent = brl(precoMinimo)));
$('#ano').textContent = new Date().getFullYear();
$$('.js-wpp').forEach((a) => {
  a.href = linkWpp('Olá! Vim pelo site da NaDoces e gostaria de fazer uma encomenda 🎂');
  a.target = '_blank';
  a.rel = 'noopener';
});

// ---------- foto que ainda não existe vira um espaço reservado ----------
function placeholder(img, texto) {
  const div = document.createElement('div');
  div.className = 'foto-vazia';
  div.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 6c-2 0-3.5 1.6-3.5 3.5 0 1.5.9 2.8 2.2 3.3V18H16a6 6 0 0 0-6 6v6h44v-6a6 6 0 0 0-6-6H33.3v-5.2a3.5 3.5 0 0 0 2.2-3.3C35.5 7.6 34 6 32 6ZM10 34v8c3 0 4.5-2 7.3-2s4.4 2 7.3 2 4.4-2 7.4-2 4.4 2 7.3 2 4.4-2 7.3-2S51 42 54 42v-8Zm0 12v12h44V46c-3.2-.3-4.7-2-6.7-2-2.9 0-4.4 2-7.3 2s-4.4-2-7.3-2-4.4 2-7.4 2-4.4-2-7.3-2c-2 0-3.5 1.7-8 2Z"/></svg><span>${texto}</span>`;
  img.replaceWith(div);
}
function imgComFallback(src, alt, textoVazio) {
  const img = new Image();
  img.src = src;
  img.alt = alt;
  img.loading = 'lazy';
  img.addEventListener('error', () => placeholder(img, textoVazio), { once: true });
  return img;
}
$$('img[data-placeholder]').forEach((img) => {
  const trocar = () => placeholder(img, img.dataset.placeholder);
  if (img.complete && img.naturalWidth === 0) trocar();
  else img.addEventListener('error', trocar, { once: true });
});

// ---------- cards de tipos ----------
const tiposLista = $('#tipos-lista');
TIPOS.forEach((t) => {
  const qtd = BOLOS.filter((b) => b.tipo === t.id).length;
  const a = document.createElement('a');
  a.href = '#galeria';
  a.className = 'tipo';
  a.innerHTML = `<span class="tipo__icone">${t.icone}</span><h3>${t.nome}</h3><p>${t.desc}</p><span class="tipo__link">Ver ${qtd} foto${qtd === 1 ? '' : 's'} →</span>`;
  a.addEventListener('click', () => filtrar(t.id));
  tiposLista.append(a);
});

// ---------- galeria + filtros ----------
const grid = $('#galeria-grid');
const filtros = $('#filtros');
const nomeTipo = Object.fromEntries(TIPOS.map((t) => [t.id, t.nome]));

[{ id: 'todos', nome: 'Todos' }, ...TIPOS].forEach((t) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'filtro';
  b.role = 'tab';
  b.dataset.tipo = t.id;
  b.textContent = t.nome;
  b.addEventListener('click', () => filtrar(t.id));
  filtros.append(b);
});

BOLOS.forEach((bolo) => {
  const fig = document.createElement('figure');
  fig.className = 'item';
  fig.dataset.tipo = bolo.tipo;
  fig.tabIndex = 0;
  fig.append(imgComFallback(bolo.foto, bolo.nome, 'Foto em breve'));
  const cap = document.createElement('figcaption');
  cap.innerHTML = `<span class="item__tag">${nomeTipo[bolo.tipo] ?? ''}</span>${bolo.nome}`;
  fig.append(cap);
  const abrir = () => abrirLightbox(fig, bolo);
  fig.addEventListener('click', abrir);
  fig.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), abrir()));
  grid.append(fig);
});

function filtrar(tipo) {
  $$('.filtro', filtros).forEach((b) => b.setAttribute('aria-selected', b.dataset.tipo === tipo));
  $$('.item', grid).forEach((f) => (f.hidden = tipo !== 'todos' && f.dataset.tipo !== tipo));
}
filtrar('todos');

// ---------- lightbox ----------
const lightbox = $('#lightbox');
function abrirLightbox(fig, bolo) {
  const img = $('img', fig);
  if (!img) return; // ainda sem foto
  $('img', lightbox).src = img.src;
  $('img', lightbox).alt = bolo.nome;
  $('.lightbox__legenda', lightbox).textContent = bolo.nome;
  lightbox.showModal();
}
$('.lightbox__fechar').addEventListener('click', () => lightbox.close());
lightbox.addEventListener('click', (e) => e.target === lightbox && lightbox.close());

// ---------- sabores ----------
const minuscula = (t) => t[0].toLowerCase() + t.slice(1); // mantém "Ninho" com maiúscula
const descSabor = (s) => `Massa de ${minuscula(s.massa)}, recheio de ${minuscula(s.recheio)} e cobertura de ${minuscula(s.cobertura)}.`;
SABORES.forEach((s) => {
  const card = document.createElement('article');
  card.className = 'sabor';
  card.innerHTML = `<span class="sabor__icone" aria-hidden="true">${esc(s.icone)}</span><h3>${esc(s.nome)}</h3>
    <dl><div><dt>Massa</dt><dd>${esc(s.massa)}</dd></div><div><dt>Recheio</dt><dd>${esc(s.recheio)}</dd></div><div><dt>Cobertura</dt><dd>${esc(s.cobertura)}</dd></div></dl>
    <p class="sabor__preco">${brl(s.precoKg)}<small>/kg</small></p>`;
  $('#lista-sabores').append(card);
});
const precoDocinho = (d) => (d.precoCento == null ? 'consultar valor' : `${brl(d.precoCento)} o cento`);
const precosCento = [...new Set(DOCINHOS.map((d) => d.precoCento).filter((p) => p != null))];
// se todos têm o mesmo preço, mostra uma vez só em cima da lista
const precoUnico = precosCento.length === 1 ? precosCento[0] : null;
if (precoUnico != null) $('#docinhos-preco').textContent = `${brl(precoUnico)} o cento`;
DOCINHOS.forEach((d) => {
  const sufixo = d.precoCento == null || precoUnico == null ? ` · ${precoDocinho(d)}` : '';
  $('#lista-docinhos').append(Object.assign(document.createElement('li'), { textContent: d.nome + sufixo }));
});

const avisoAgenda = `Encomendas com pelo menos ${CONFIG.diasAntecedencia} dias de antecedência. A confirmação depende da disponibilidade da agenda.`;
$$('.js-aviso-agenda').forEach((el) => (el.textContent = avisoAgenda));

// ---------- calculadora ----------
const form = $('#calc-form');
const inPessoas = $('#pessoas');
const inPeso = $('#peso');
const selTipo = $('#tipo');
const inData = $('#data');
const selSabor = $('#sabor');
TIPOS.filter((t) => t.calc !== false).forEach((t) => selTipo.append(new Option(t.nome, t.id)));
SABORES.forEach((s, i) => selSabor.append(new Option(`${s.nome} · ${brl(s.precoKg)}/kg`, i)));
const dataISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const primeiraData = new Date();
primeiraData.setDate(primeiraData.getDate() + CONFIG.diasAntecedencia);
inData.min = dataISO(primeiraData);
// a agenda abre até CONFIG.mesesAgenda meses pra frente (a Natália muda no painel);
// o banco aceita no máximo 2 anos, então o site nunca passa de 720 dias
const ultimaData = new Date();
ultimaData.setMonth(ultimaData.getMonth() + Math.min(Math.max(1, CONFIG.mesesAgenda || 3), 23));
const limiteBanco = new Date();
limiteBanco.setDate(limiteBanco.getDate() + 720);
if (ultimaData > limiteBanco) ultimaData.setTime(limiteBanco.getTime());
inData.max = dataISO(ultimaData);
const dataLonga = (d) => d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
const avisoDataLonge = `A agenda está aberta até ${dataLonga(ultimaData)}. Pra datas mais distantes, chame a ${CONFIG.nomeConfeiteira} no WhatsApp.`;

const qtdDocinhos = DOCINHOS.map((d, i) => {
  const linha = document.createElement('div');
  linha.className = 'docinho';
  linha.innerHTML = `<label class="docinho__nome" for="docinho-${i}">${esc(d.nome)}<small>${esc([d.desc, precoDocinho(d)].filter(Boolean).join(' · '))}</small></label>
    <div class="qtd">
      <button type="button" aria-label="Menos ${esc(d.nome)}">−</button>
      <input type="number" id="docinho-${i}" min="0" step="${CONFIG.docinhosPasso}" value="0" inputmode="numeric">
      <button type="button" aria-label="Mais ${esc(d.nome)}">+</button>
    </div>`;
  const input = $('input', linha);
  const [menos, mais] = $$('button', linha);
  const mudar = (delta) => {
    input.value = Math.max(0, (+input.value || 0) + delta);
    calcular();
  };
  menos.addEventListener('click', () => mudar(-CONFIG.docinhosPasso));
  mais.addEventListener('click', () => mudar(CONFIG.docinhosPasso));
  $('#calc-docinhos').append(linha);
  return input;
});

const kgFmt = (kg) => `${kg.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg`;
const dataBR = (iso) => new Date(iso + 'T12:00').toLocaleDateString('pt-BR');

let ultimo = null; // último cálculo, usado no pedido

// mensagem pronta pro WhatsApp com o que foi montado na calculadora
function mensagemWpp(p, { nome, data, observacoes } = {}) {
  return [
    'Olá! Vim pelo site da NaDoces e gostaria de um orçamento 🎂',
    '',
    ...(nome ? [`• Nome: ${nome}`] : []),
    `• Tipo: ${p.tipo}`,
    `• Sabor: ${p.sabor.nome} (${brl(p.sabor.precoKg)}/kg)`,
    `• Tamanho: ${kgFmt(p.kg)} (aprox. ${p.pessoas} pessoas)`,
    ...(p.docinhos.length ? ['• Docinhos:', ...p.docinhos.map((d) => `   - ${d.qtd} ${d.nome} (${d.precoCento == null ? 'consultar valor' : brl((d.qtd * d.precoCento) / 100)})`)] : []),
    `• Data da festa: ${data ? dataBR(data) : 'a combinar'}`,
    ...(observacoes ? [`• Detalhes: ${observacoes}`] : []),
    `• Valor estimado no site: ${brl(p.valor)}${p.aConsultar ? ' (fora os docinhos a consultar)' : ''}`,
  ].join('\n');
}

function calcular() {
  const modo = form.modo.value;
  $$('[data-modo]', form).forEach((c) => (c.hidden = c.dataset.modo !== modo));

  const sabor = SABORES[selSabor.value];
  $('#sabor-desc').textContent = descSabor(sabor);

  let kg, pessoas;
  if (modo === 'pessoas') {
    pessoas = +inPessoas.value;
    kg = Math.max(1, Math.ceil((pessoas * CONFIG.gramasPorPessoa) / 500) / 2); // arredonda pra cima de 0,5 em 0,5 kg
  } else {
    kg = +inPeso.value;
    pessoas = Math.floor((kg * 1000) / CONFIG.gramasPorPessoa);
  }
  const docinhos = DOCINHOS
    .map((d, i) => ({ ...d, qtd: Math.max(0, Math.floor(+qtdDocinhos[i].value || 0)) }))
    .filter((d) => d.qtd > 0);
  const totalDocinhos = docinhos.reduce((soma, d) => soma + d.qtd, 0);
  const docinhosConsultar = docinhos.filter((d) => d.precoCento == null);
  const valorDocinhos = docinhos.reduce((soma, d) => soma + (d.qtd * (d.precoCento ?? 0)) / 100, 0);
  const valor = kg * sabor.precoKg + valorDocinhos;

  $('#pessoas-out').textContent = inPessoas.value;
  $('#peso-out').textContent = kgFmt(+inPeso.value);
  $('#calc-valor').textContent = brl(valor);
  $('#calc-detalhe').textContent = `${kgFmt(kg)} · serve aprox. ${pessoas} pessoas · ${brl(sabor.precoKg)}/kg`;
  const extra = $('#calc-extra');
  extra.hidden = totalDocinhos === 0;
  extra.textContent = [
    `+ ${totalDocinhos} docinhos`,
    valorDocinhos > 0 && `${brl(valorDocinhos)} incluídos`,
    docinhosConsultar.length && `${docinhosConsultar.map((d) => d.nome).join(', ')}: consultar valor`,
  ].filter(Boolean).join(' · ');

  const dataCedo = inData.value && inData.value < inData.min;
  const dataLonge = inData.value && inData.value > inData.max;
  const aviso = $('#data-aviso');
  aviso.classList.toggle('alerta', !!(dataCedo || dataLonge));
  aviso.textContent = dataCedo
    ? `Essa data é muito próxima: as encomendas precisam de pelo menos ${CONFIG.diasAntecedencia} dias de antecedência.`
    : dataLonge ? avisoDataLonge : avisoAgenda;

  ultimo = {
    tipo: selTipo.options[selTipo.selectedIndex].text,
    sabor, kg, pessoas, docinhos, valor,
    aConsultar: docinhosConsultar.length > 0,
  };
  $('#calc-wpp').href = linkWpp(mensagemWpp(ultimo, { data: inData.value }));
}
form.addEventListener('input', calcular);
calcular();

// ---------- pedido pelo site ----------
// Com o Neon configurado, o pedido vai direto pro painel da Natália, que aceita ou recusa.
// Sem Neon, continua o botão de orçamento no WhatsApp.
if (neonConfigurado()) {
  $('#calc-pedido').hidden = false;
  $('#calc-wpp').hidden = true;
  $('#calc-duvida').hidden = false;
  $('#calc-aviso').textContent = `Valor aproximado. O preço final depende da decoração e dos detalhes do tema: a ${CONFIG.nomeConfeiteira} confere e te responde pelo WhatsApp.`;
  $('#passo3-titulo').textContent = 'Envie o pedido';
  $('#passo3-texto').textContent = `Conta a data e o tema. A ${CONFIG.nomeConfeiteira} confere a agenda e responde no seu WhatsApp.`;
}

const dlgPedido = $('#pedido');
const formPedido = $('#form-pedido');
const botaoEnviar = $('#pedido-enviar');

// com campo: a mensagem aparece logo embaixo dele; sem campo (erro no envio): perto do botão
function erroPedido(texto, linkWhatsapp, campo) {
  const el = $('#pedido-erro');
  if (campo) campo.after(el);
  else botaoEnviar.before(el);
  el.textContent = texto;
  if (linkWhatsapp) {
    const a = Object.assign(document.createElement('a'), { href: linkWhatsapp, target: '_blank', rel: 'noopener', textContent: 'mande pelo WhatsApp' });
    el.append(' Tente de novo ou ', a, '.');
  }
  el.hidden = !texto;
}

// ---------- WhatsApp brasileiro ----------
// Celular: DDD + 9 dígitos começando com 9 (desde 2016 em todo o Brasil, Sul incluído).
// Fixo (tem gente com WhatsApp Business no fixo): DDD + 8 dígitos começando com 2 a 5.
const DDDS = new Set(`11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49
  51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99`.split(/\s+/));
const EXEMPLO_WPP = 'por exemplo (11) 98765-4321';
// só os dígitos do número nacional (DDD + número), sem 0 de operadora nem +55
function digitosWpp(texto) {
  let d = texto.replace(/\D/g, '').replace(/^0+/, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  return d;
}
// devolve { numero: '5511987654321' } ou { erro: 'mensagem pro cliente' }
function conferirWpp(texto) {
  const d = digitosWpp(texto);
  if (!d) return { erro: `Digite seu WhatsApp com DDD, ${EXEMPLO_WPP}.` };
  if (d.length <= 9) return { erro: `Faltou o DDD (os 2 números da cidade), ${EXEMPLO_WPP}.` };
  if (d.length > 11) return { erro: `Esse número tem dígitos a mais. Use DDD + número, ${EXEMPLO_WPP}.` };
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (!DDDS.has(ddd)) return { erro: `O DDD ${ddd} não existe. Confira os 2 primeiros números.` };
  if (resto.length === 9 && resto[0] !== '9') return { erro: 'Celular tem 9 dígitos e começa com 9. Confira o número.' };
  if (resto.length === 8 && /^[6-9]/.test(resto)) {
    return { erro: `Parece um celular sem o 9 na frente. Coloque o 9: (${ddd}) 9${resto.slice(0, 4)}-${resto.slice(4)}.` };
  }
  if (resto.length === 8 && !/^[2-5]/.test(resto)) return { erro: 'Confira o número: está faltando algum dígito.' };
  return { numero: '55' + d };
}
const wppFmt = (d) => `(${d.slice(2, 4)}) ${d.slice(4, -4)}-${d.slice(-4)}`;
// máscara enquanto digita: (11) 98765-4321 / (11) 3456-7890, sem deixar passar do tamanho
function mascararWpp(texto) {
  const d = digitosWpp(texto).slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  const ddd = d.slice(0, 2);
  const n = d.slice(2);
  const corte = n.length > 8 ? 5 : 4;
  return n.length <= corte ? `(${ddd}) ${n}` : `(${ddd}) ${n.slice(0, corte)}-${n.slice(corte)}`;
}
formPedido.whatsapp.addEventListener('input', (e) => {
  const campo = e.target;
  const antes = campo.value;
  const depois = mascararWpp(antes);
  if (depois !== antes) campo.value = depois;
  campo.removeAttribute('aria-invalid');
});
let erroWppMostrado = '';
formPedido.whatsapp.addEventListener('blur', (e) => {
  const campo = e.target;
  if (!campo.value) return;
  const { erro } = conferirWpp(campo.value);
  if (erro) {
    campo.setAttribute('aria-invalid', 'true');
    erroPedido(erro, null, campo);
  } else if ($('#pedido-erro').textContent === erroWppMostrado) {
    erroPedido(''); // só apaga a mensagem se ela era do WhatsApp
  }
  erroWppMostrado = erro || '';
});

$('#calc-pedido').addEventListener('click', () => {
  calcular();
  const p = ultimo;
  const linhas = [
    `<strong>${esc(p.tipo)} · ${esc(p.sabor.nome)}</strong>`,
    `${kgFmt(p.kg)} · serve aprox. ${p.pessoas} pessoas`,
    ...p.docinhos.map((d) => `${d.qtd} ${esc(d.nome)}`),
    `Valor estimado: <strong>${brl(p.valor)}</strong>${p.aConsultar ? ' + docinhos a consultar' : ''}`,
  ];
  $('#pedido-resumo').innerHTML = linhas.map((l) => `<p>${l}</p>`).join('');
  formPedido.dataFesta.min = inData.min;
  formPedido.dataFesta.max = inData.max;
  formPedido.dataFesta.value = inData.value;
  $$('[aria-invalid]', formPedido).forEach((el) => el.removeAttribute('aria-invalid'));
  erroPedido('');
  formPedido.hidden = false;
  $('#pedido-ok').hidden = true;
  dlgPedido.showModal();
});

function pedidoEnviado(numero, whatsapp) {
  $('#pedido-numero').textContent = numero;
  $('#pedido-wpp').textContent = wppFmt(whatsapp);
  formPedido.hidden = true;
  formPedido.observacoes.value = '';
  $('#pedido-ok').hidden = false;
  $('#pedido-fechar-ok').focus();
}

formPedido.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = formPedido;
  const nome = f.nome.value.trim().replace(/\s+/g, ' ');
  const wpp = conferirWpp(f.whatsapp.value);
  const whatsapp = wpp.numero;
  const dataFesta = f.dataFesta.value;
  const observacoes = f.observacoes.value.trim().slice(0, 1000);
  const problema =
    nome.length < 2 ? [f.nome, 'Digite seu nome.']
    : wpp.erro ? [f.whatsapp, wpp.erro]
    : !dataFesta ? [f.dataFesta, 'Escolha a data da festa.']
    : !/^\d{4}-\d{2}-\d{2}$/.test(dataFesta) ? [f.dataFesta, 'Confira a data da festa.']
    : dataFesta < f.dataFesta.min ? [f.dataFesta, `Essa data é muito próxima: as encomendas precisam de pelo menos ${CONFIG.diasAntecedencia} dias de antecedência.`]
    : dataFesta > f.dataFesta.max ? [f.dataFesta, avisoDataLonge]
    : null;
  $$('[aria-invalid]', f).forEach((el) => el.removeAttribute('aria-invalid'));
  erroPedido('');
  if (problema) {
    problema[0].setAttribute('aria-invalid', 'true');
    erroPedido(problema[1], null, problema[0]);
    problema[0].focus();
    return;
  }
  if (f.site.value) return pedidoEnviado('—', whatsapp); // robô preencheu o campo escondido

  const p = ultimo;
  botaoEnviar.disabled = true;
  botaoEnviar.textContent = 'Enviando…';
  try {
    const id = await enviarPedido({
      nome, whatsapp, observacoes,
      data_festa: dataFesta,
      tipo: p.tipo,
      sabor: p.sabor.nome,
      preco_kg: p.sabor.precoKg,
      kg: p.kg,
      pessoas: p.pessoas,
      docinhos: p.docinhos.map((d) => ({ nome: d.nome, qtd: d.qtd, precoCento: d.precoCento ?? null })),
      valor_estimado: Math.round(p.valor * 100) / 100,
      a_consultar: p.aConsultar,
    });
    pedidoEnviado(numeroPedido(id), whatsapp);
  } catch (erro) {
    console.error('Pedido não enviado', erro);
    erroPedido(/muitos pedidos/.test(erro.message)
      ? 'Recebemos muitos pedidos deste número agora há pouco.'
      : [400, 401, 403].includes(erro.status)
        ? 'O pedido não passou na conferência: confira nome, WhatsApp e data.'
        : 'Não deu pra enviar o pedido agora.', linkWpp(mensagemWpp(p, { nome, data: dataFesta, observacoes })));
  } finally {
    botaoEnviar.disabled = false;
    botaoEnviar.textContent = 'Enviar pedido';
  }
});

$('.pedido__fechar').addEventListener('click', () => dlgPedido.close());
$('#pedido-fechar-ok').addEventListener('click', () => dlgPedido.close());
dlgPedido.addEventListener('click', (e) => e.target === dlgPedido && dlgPedido.close());

// ---------- menu mobile ----------
const btnMenu = $('.topo__menu');
const nav = $('.topo__nav');
btnMenu.addEventListener('click', () => {
  const aberto = nav.classList.toggle('aberto');
  btnMenu.setAttribute('aria-expanded', aberto);
});
$$('a', nav).forEach((a) => a.addEventListener('click', () => {
  nav.classList.remove('aberto');
  btnMenu.setAttribute('aria-expanded', false);
}));
