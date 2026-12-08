/*
 * Cardápio editável pelo painel: fica num único documento do Firestore (site/cardapio).
 * Sem FIREBASE_CONFIG, ou se o Firebase não responder, o site continua com o que está em dados.js.
 */
export const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';
export const CAMINHO_CARDAPIO = ['site', 'cardapio'];
export const CAMPOS_CONFIG = ['diasAntecedencia', 'gramasPorPessoa', 'docinhosPasso'];

// Teste local: em localhost, abrir a página com ?emulador usa os emuladores do Firebase
// (pasta testes/, "npm run emulador") em vez do projeto real.
export const usandoEmulador = ['localhost', '127.0.0.1'].includes(location.hostname)
  && new URLSearchParams(location.search).has('emulador');
export const EMULADOR = { firestore: ['127.0.0.1', 8085], auth: 'http://127.0.0.1:9099' };

export const firebaseConfigurado = () => usandoEmulador || (typeof FIREBASE_CONFIG !== 'undefined' && FIREBASE_CONFIG != null);
export const configFirebase = () => (usandoEmulador
  ? { apiKey: 'demo', projectId: 'demo-nadoces', authDomain: 'demo-nadoces.firebaseapp.com' }
  : FIREBASE_CONFIG);

// cardápio no formato salvo no Firestore, montado a partir de dados.js
export function cardapioLocal() {
  return structuredClone({
    config: Object.fromEntries(CAMPOS_CONFIG.map((c) => [c, CONFIG[c]])),
    sabores: SABORES.map((s) => ({ ...s, ativo: true })),
    docinhos: DOCINHOS.map((d) => ({ ...d, ativo: true })),
  });
}

const comTempoLimite = (promessa, ms) =>
  Promise.race([promessa, new Promise((_, falhar) => setTimeout(() => falhar(new Error('tempo esgotado')), ms))]);

// Troca o conteúdo de CONFIG, SABORES e DOCINHOS (de dados.js) pelo que está salvo no Firebase.
export async function aplicarCardapioRemoto() {
  if (!firebaseConfigurado()) return false;
  try {
    const [{ initializeApp }, { getFirestore, connectFirestoreEmulator, doc, getDoc }] = await Promise.all([
      import(`${SDK}/firebase-app.js`),
      import(`${SDK}/firebase-firestore-lite.js`),
    ]);
    const db = getFirestore(initializeApp(configFirebase()));
    if (usandoEmulador) connectFirestoreEmulator(db, ...EMULADOR.firestore);
    const snap = await comTempoLimite(getDoc(doc(db, ...CAMINHO_CARDAPIO)), 4000);
    if (!snap.exists()) return false;
    const { config = {}, sabores = [], docinhos = [] } = snap.data();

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
    console.warn('Cardápio do Firebase indisponível, usando dados.js.', erro);
    return false;
  }
}
