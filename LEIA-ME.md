# Site NaDoces

Site estático (HTML + CSS + JS), sem build. Para ver localmente:

```bash
cd ~/nadoces-site && python3 -m http.server 8765
```

## Como editar

Tudo que muda com frequência fica em **`dados.js`**:

- `CONFIG.nomeConfeiteira`: nome que aparece em "Prazer, eu sou a ..."
- `TIPOS`: tipos de bolo (cards, filtros da galeria e opções da calculadora)
- `BOLOS`: fotos da galeria (adicione quantas linhas quiser)
- `SABORES`: cardápio com massa, recheio, cobertura e preço por kg (seção Sabores e calculadora)
- `DOCINHOS`: docinhos que dá pra adicionar na calculadora, com `precoCento` (preço do cento).
  Com `null` aparece como "consultar valor" e não soma no valor estimado
- `CONFIG.diasAntecedencia`: dias mínimos de antecedência (a calculadora não deixa escolher antes)

Depois que o Firebase estiver configurado, **sabores, docinhos e as regras da calculadora
passam a ser editados pelo painel** (veja abaixo). O que está em `dados.js` vira só o
valor de reserva, usado se o Firebase não responder.

## Fotos

Coloque as fotos na pasta `fotos/` com os nomes usados em `dados.js`
(ex.: `fotos/copa.jpg`). A foto da confeiteira é `fotos/confeiteira.jpg`.
Enquanto uma foto não existir, aparece um espaço reservado no lugar.
Dica: fotos em pé (4:5) de no máximo ~1200px ficam melhores e carregam mais rápido.

## Publicar de graça

Arraste a pasta inteira em https://app.netlify.com/drop, ou suba num
repositório do GitHub e ative o GitHub Pages.

## Painel da Natália (pedidos e cardápio)

O painel fica em `45ggmybgvmjq/` (de propósito, sem link no site e sem `/admin`):
https://nilt-miranda.github.io/nadoces/45ggmybgvmjq/

Quem protege de verdade é o login e as regras do banco (`firestore.rules`): qualquer
pessoa lê o cardápio, mas só a conta da Natália consegue salvar. Enquanto
`firebase-config.js` estiver com `null`, o painel abre em modo demonstração e não salva nada.

### Pedidos pelo site

Com o Firebase configurado, o botão da calculadora vira **Fazer pedido**: o cliente põe
nome, WhatsApp, data da festa e o tema, e o pedido cai na aba **Pedidos** do painel na hora
(o número de pedidos novos aparece na aba e no título da página).

- **Aceitar**: ela confere o valor final e a mensagem, confirma e clica em
  **Enviar no WhatsApp**, que abre a conversa com o cliente e a mensagem pronta.
- **Recusar**: escolhe o motivo (agenda cheia, prazo curto ou outro) e manda a mensagem do
  mesmo jeito.
- **Voltar pra novos** desfaz a resposta; **Apagar** remove o pedido (por exemplo, spam).

O banco só aceita pedidos novos e bem formados (campos certos, data, WhatsApp, tamanhos
limitados); só a conta dela lê, responde e apaga. Sem Firebase, o site continua com o
botão de orçamento no WhatsApp, como antes.

Ainda **não** existe aviso por e-mail ou celular quando chega pedido novo: por enquanto ela
deixa o painel aberto ou olha de vez em quando. (Dá pra adicionar depois.)

### Configurar o Firebase (uma vez só)

1. Entre em https://console.firebase.google.com com a conta Google da NaDoces e clique em
   **Criar projeto** (nome: `nadoces`). O Google Analytics pode ficar desligado.
2. **Authentication** → **Começar** → **E-mail/senha** → ativar e salvar.
3. Ainda em Authentication, aba **Usuários** → **Adicionar usuário**: e-mail da Natália e
   uma senha (ela mesma digita). Depois copie o **UID** que aparece na lista.
4. Authentication → **Configurações** → **Domínios autorizados** → adicionar
   `nilt-miranda.github.io`.
5. **Firestore Database** → **Criar banco de dados** → modo **produção** → local
   `southamerica-east1 (São Paulo)`.
6. Firestore → aba **Regras**: cole o conteúdo de `firestore.rules`, troque
   `COLE_AQUI_O_UID_DA_NATALIA` pelo UID do passo 3 e clique em **Publicar**.
7. **Configurações do projeto** (engrenagem) → **Seus apps** → ícone **</>** (Web) →
   registre o app (sem Firebase Hosting) e copie o bloco `firebaseConfig`.
8. Cole esse bloco em `firebase-config.js` no lugar do `null` e publique o site.
9. A Natália abre o painel, entra com o e-mail e a senha, revisa o cardápio e clica em
   **Salvar alterações**. A partir daí o site usa o que estiver salvo no painel.


### Testar antes de usar o Firebase de verdade

A pasta `testes/` roda o banco e o login **no próprio computador** (emulador do Firebase),
sem tocar no projeto real. Precisa de Node.js e Java instalados. Na primeira vez:

```bash
cd testes && npm install
```

- **`npm test`**: testa as regras de segurança (`firestore.rules`): visitante lê o
  cardápio mas não altera nem apaga, outra conta não altera, a Natália salva, e ninguém
  mexe fora do cardápio. Nos pedidos: visitante envia pedido válido mas não lê nem altera,
  pedidos malformados são recusados, outra conta não vê, e a Natália vê, responde e apaga.
- **`npm run emulador`**: liga o emulador com duas contas de teste (e-mail e senha no
  começo de `testes/semear.mjs`) e três pedidos de exemplo. Com o site servido em outro terminal
  (`python -m http.server 8765` na pasta do site), abra:
  - painel em modo teste: http://localhost:8765/45ggmybgvmjq/?emulador
  - site em modo teste: http://localhost:8765/?emulador
  - o banco por dentro: http://127.0.0.1:4000/firestore
- **`npm run parar`**: fecha o emulador se ele ficar aberto (acontece no Windows).
