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

Depois que o Neon estiver configurado, **sabores, docinhos e as regras da calculadora
passam a ser editados pelo painel** (veja abaixo). O que está em `dados.js` vira só o
valor de reserva, usado se o Neon não responder.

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

O banco é o **Neon** (Postgres). Quem protege de verdade é o login e as regras do banco
(`banco/nadoces.sql`): qualquer pessoa lê o cardápio e envia pedido, mas só a conta que
estiver na tabela `admins` (a da Natália) salva o cardápio e vê os pedidos. Enquanto
`neon-config.js` estiver com `null`, o painel abre em modo demonstração e não salva nada.

### Pedidos pelo site

Com o Neon configurado, o botão da calculadora vira **Fazer pedido**: o cliente põe
nome, WhatsApp, data da festa e o tema, e o pedido cai na aba **Pedidos** do painel
(ele confere pedidos novos a cada 30 segundos; o número de novos aparece na aba e no
título da página).

- **Aceitar**: ela confere o valor final e a mensagem, confirma e clica em
  **Enviar no WhatsApp**, que abre a conversa com o cliente e a mensagem pronta.
- **Recusar**: escolhe o motivo (agenda cheia, prazo curto ou outro) e manda a mensagem do
  mesmo jeito.
- **Voltar pra novos** desfaz a resposta; **Apagar** remove o pedido (por exemplo, spam).

O banco só aceita pedidos novos e bem formados (campos certos, data, WhatsApp, tamanhos
limitados) e no máximo 5 por WhatsApp e 60 no total por hora, contra spam. Só a conta
dela lê, responde e apaga. Sem Neon, o site continua com o botão de orçamento no
WhatsApp, como antes.

Ainda **não** existe aviso por e-mail ou celular quando chega pedido novo: por enquanto ela
deixa o painel aberto ou olha de vez em quando. (Dá pra adicionar depois.)

### Configurar o Neon (uma vez só)

O projeto `nadoces` já existe no Neon (console.neon.tech, branch `production`).

1. Menu **Better Auth**: já vem ativo (aparece "Waiting for users to sign up").
2. Menu **Postgres database** → **Data API**: ativar. A **API URL** aparece nessa tela.
3. Menu **SQL Editor**: cole o arquivo `banco/nadoces.sql` inteiro e clique em **Run**.
   Pode rodar de novo sem medo (não apaga nada). Depois volte no **Data API** e clique em
   **Refresh schema cache**.
4. Em **Better Auth** → **Configure Auth** → **Domains**: confira se
   `https://nilt-miranda.github.io` está lá (sem barra no final). Sem isso o login dá erro no site.
5. Endereços no `neon-config.js` (já preenchidos):
   - `dataApi`: a **API URL** da tela do Data API (termina em `/rest/v1`)
   - `auth`: a mesma, trocando `apirest` por `neonauth` e `/rest/v1` por `/auth`
   Não são senhas: podem ficar públicos no site.
6. Conta da Natália: em **Better Auth** → **Create user**, com o e-mail dela e uma senha
   provisória aleatória. Depois a senha de verdade é criada pelo **Esqueci minha senha**
   do painel (chega um link no e-mail dela). O painel não tem botão de criar conta.
7. Libere a conta dela no **SQL Editor** (troque pelo e-mail dela):
   ```sql
   insert into public.admins (user_id)
   select id::text from neon_auth."user" where email = 'email-da-natalia@exemplo.com';
   ```
8. Ela entra, revisa o cardápio na aba **Cardápio** e clica em **Salvar alterações**.
   A partir daí o site usa o que estiver salvo no painel.

Bom saber:
- No plano grátis o Neon "dorme" depois de 5 minutos parado; a primeira visita depois
  disso pode levar alguns segundos a mais (o site mostra o cardápio de `dados.js` enquanto isso).
- "Esqueci minha senha" manda um link por e-mail (vale 1 hora) que abre o painel pra
  criar a senha nova.
- Visitante do site usa um token de "anonymous" que o Neon Auth entrega (sem login).
- Funções internas do banco (gatilhos) ficam no esquema `privado`. Função que devolve
  `trigger` no esquema `public` trava o "Refresh schema cache" do Data API: as tabelas novas
  somem da API (erro PGRST205) mesmo existindo no banco.
- Teste opcional: crie uma branch de teste no Neon, repita os passos 2, 3 e 7 nela e
  coloque os endereços dela em `teste: { dataApi, auth }` no `neon-config.js`. Abrindo o
  site em `localhost` com `?teste` no fim do endereço, ele usa essa branch.

### Testes das regras do banco

A pasta `testes/` roda o `banco/nadoces.sql` num Postgres de mentira dentro do Node
(sem internet e sem tocar no Neon) e confere as regras. Precisa de Node.js:

```bash
cd testes && npm install && npm test
```

Confere, entre outras coisas: visitante lê o cardápio mas não altera; conta qualquer
logada não altera o cardápio nem vê pedidos; a Natália salva o cardápio e vê, aceita,
recusa e apaga pedidos; pedidos malformados, com data passada ou já "aceitos" são
recusados; e o limite contra spam.
