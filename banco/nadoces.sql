-- Banco da NaDoces no Neon.
-- Copie este arquivo inteiro no SQL Editor do Neon e clique em Run. Pode rodar de novo
-- quantas vezes quiser: não apaga pedidos nem o cardápio, só recria as regras.
-- Depois de rodar, clique em "Refresh schema cache" na tela do Data API.
-- Antes, ative o Data API com Neon Auth (veja o LEIA-ME). Os testes (pasta testes/) rodam este
-- mesmo arquivo num Postgres de mentira, sem tocar no Neon.
-- Quem acessa pelo site: "anonymous" (visitante, sem login) e "authenticated" (logado).
-- Atenção: no Neon qualquer pessoa consegue criar conta, então "logado" NÃO quer dizer
-- Natália. Quem manda é a tabela admins.

-- auth.user_id() (quem está logado) vem da extensão pg_session_jwt do Neon
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_session_jwt') then
    create extension if not exists pg_session_jwt;
  end if;
end $$;

-- remove as regras antigas com acento no nome (o Data API do Neon não carregava as tabelas)
do $$
begin
  if to_regclass('public.pedidos') is not null then execute 'drop policy if exists "qualquer pessoa envia pedido" on public.pedidos'; end if;
  if to_regclass('public.cardapio') is not null then execute 'drop policy if exists "só a Natália altera o cardápio" on public.cardapio'; end if;
  if to_regclass('public.pedidos') is not null then execute 'drop policy if exists "só a Natália apaga os pedidos" on public.pedidos'; end if;
  if to_regclass('public.cardapio') is not null then execute 'drop policy if exists "só a Natália cria o cardápio" on public.cardapio'; end if;
  if to_regclass('public.pedidos') is not null then execute 'drop policy if exists "só a Natália responde os pedidos" on public.pedidos'; end if;
  if to_regclass('public.pedidos') is not null then execute 'drop policy if exists "só a Natália vê os pedidos" on public.pedidos'; end if;
  if to_regclass('public.cardapio') is not null then execute 'drop policy if exists "todo mundo lê o cardápio" on public.cardapio'; end if;
end $$;

-- funções internas (gatilhos) ficam no esquema "privado", que o Data API não lê.
-- Versões antigas estavam em public e travavam o "Refresh schema cache"; apaga elas
-- (os gatilhos são recriados mais abaixo).
create schema if not exists privado;
revoke all on schema privado from public;
drop function if exists public.cardapio_carimbo() cascade;
drop function if exists public.pedidos_resposta() cascade;
drop function if exists public.pedidos_limite() cascade;

-- ============ quem pode usar o painel ============
-- Só quem estiver nesta tabela entra no painel. Ninguém lê nem grava nela pelo site:
-- a conta da Natália é colocada aqui pelo SQL Editor (veja o LEIA-ME).
create table if not exists public.admins (
  user_id text primary key
);
alter table public.admins enable row level security;
revoke all on public.admins from public, anonymous, authenticated;

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = (select auth.user_id())) $$;
revoke all on function public.eh_admin() from public;
grant execute on function public.eh_admin() to anonymous, authenticated;
grant usage on schema public to anonymous, authenticated;

-- ============ cardápio (uma linha só) ============
create table if not exists public.cardapio (
  id int primary key default 1 check (id = 1),
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  sabores jsonb not null check (jsonb_typeof(sabores) = 'array' and jsonb_array_length(sabores) > 0),
  docinhos jsonb not null check (jsonb_typeof(docinhos) = 'array'),
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
alter table public.cardapio enable row level security;

drop policy if exists todo_mundo_le_o_cardapio on public.cardapio;
create policy todo_mundo_le_o_cardapio on public.cardapio
  for select to anonymous, authenticated using (true);
drop policy if exists so_a_natalia_cria_o_cardapio on public.cardapio;
create policy so_a_natalia_cria_o_cardapio on public.cardapio
  for insert to authenticated with check ((select public.eh_admin()));
drop policy if exists so_a_natalia_altera_o_cardapio on public.cardapio;
create policy so_a_natalia_altera_o_cardapio on public.cardapio
  for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));

revoke all on public.cardapio from public, anonymous, authenticated;
grant select on public.cardapio to anonymous, authenticated;
grant insert, update on public.cardapio to authenticated;

-- quem salvou e quando: o banco preenche, não o navegador
create or replace function privado.cardapio_carimbo() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := (select auth.user_id());
  return new;
end $$;
drop trigger if exists cardapio_carimbo on public.cardapio;
create trigger cardapio_carimbo before insert or update on public.cardapio
  for each row execute function privado.cardapio_carimbo();

-- ============ pedidos ============
create table if not exists public.pedidos (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'novo' check (status in ('novo', 'aceito', 'recusado')),
  criado_em timestamptz not null default now(),
  -- enviado pelo cliente
  nome text not null check (char_length(nome) between 2 and 80),
  whatsapp text not null,
  data_festa date not null,
  observacoes text not null default '' check (char_length(observacoes) <= 1000),
  tipo text not null check (char_length(tipo) between 1 and 60),
  sabor text not null check (char_length(sabor) between 1 and 80),
  preco_kg numeric(10, 2) not null check (preco_kg > 0 and preco_kg < 10000),
  kg numeric(5, 2) not null check (kg > 0 and kg <= 50),
  pessoas int not null check (pessoas between 0 and 1000),
  docinhos jsonb not null default '[]' check (
    jsonb_typeof(docinhos) = 'array' and jsonb_array_length(docinhos) <= 20 and pg_column_size(docinhos) < 8000),
  valor_estimado numeric(10, 2) not null check (valor_estimado >= 0 and valor_estimado < 100000),
  a_consultar boolean not null default false,
  -- resposta da Natália
  valor_final numeric(10, 2) check (valor_final > 0 and valor_final < 100000),
  motivo text check (motivo in ('agenda', 'prazo', 'outro')),
  resposta text check (char_length(resposta) <= 2000),
  respondido_em timestamptz,
  respondido_por text
);
alter table public.pedidos enable row level security;

-- WhatsApp brasileiro: 55 + DDD + celular (9 dígitos começando com 9) ou fixo (8 dígitos de 2 a 5).
-- Fica fora do create table pra também valer em banco que já existia (rodar de novo atualiza a regra).
alter table public.pedidos drop constraint if exists pedidos_whatsapp_check;
alter table public.pedidos add constraint pedidos_whatsapp_check
  check (whatsapp ~ '^55[1-9]{2}(9[0-9]{8}|[2-5][0-9]{7})$') not valid;

-- qualquer pessoa envia um pedido novo, com data da festa de hoje até 2 anos
-- (a política barra status e resposta mesmo se alguém der permissões a mais na tabela)
drop policy if exists qualquer_pessoa_envia_pedido on public.pedidos;
create policy qualquer_pessoa_envia_pedido on public.pedidos
  for insert to anonymous, authenticated
  with check (status = 'novo' and data_festa between current_date and current_date + 730
              and valor_final is null and motivo is null and resposta is null
              and respondido_em is null and respondido_por is null
              and criado_em > now() - interval '1 minute' and criado_em < now() + interval '1 minute');
-- só a Natália vê, responde e apaga
drop policy if exists so_a_natalia_ve_os_pedidos on public.pedidos;
create policy so_a_natalia_ve_os_pedidos on public.pedidos
  for select to authenticated using ((select public.eh_admin()));
drop policy if exists so_a_natalia_responde_os_pedidos on public.pedidos;
create policy so_a_natalia_responde_os_pedidos on public.pedidos
  for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));
drop policy if exists so_a_natalia_apaga_os_pedidos on public.pedidos;
create policy so_a_natalia_apaga_os_pedidos on public.pedidos
  for delete to authenticated using ((select public.eh_admin()));

-- o site só consegue preencher os campos do cliente (status, datas e resposta ficam de fora)
revoke all on public.pedidos from public, anonymous, authenticated;
grant insert (id, nome, whatsapp, data_festa, observacoes, tipo, sabor, preco_kg, kg, pessoas,
              docinhos, valor_estimado, a_consultar) on public.pedidos to anonymous, authenticated;
grant select, delete on public.pedidos to authenticated;
grant update (status, valor_final, motivo, resposta) on public.pedidos to authenticated;

-- ao responder, o banco anota quando e quem; ao voltar pra "novo", limpa a resposta
create or replace function privado.pedidos_resposta() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'novo' then
    new.valor_final := null;
    new.motivo := null;
    new.resposta := null;
    new.respondido_em := null;
    new.respondido_por := null;
  elsif new.status is distinct from old.status or new.resposta is distinct from old.resposta then
    new.respondido_em := now();
    new.respondido_por := (select auth.user_id());
  end if;
  return new;
end $$;
drop trigger if exists pedidos_resposta on public.pedidos;
create trigger pedidos_resposta before update on public.pedidos
  for each row execute function privado.pedidos_resposta();

-- contra spam: no máximo 5 pedidos por WhatsApp e 60 no total por hora
create or replace function privado.pedidos_limite() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.pedidos
      where whatsapp = new.whatsapp and criado_em > now() - interval '1 hour') >= 5
  or (select count(*) from public.pedidos where criado_em > now() - interval '1 hour') >= 60 then
    raise exception 'muitos pedidos em pouco tempo, tente mais tarde' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists pedidos_limite on public.pedidos;
create trigger pedidos_limite before insert on public.pedidos
  for each row execute function privado.pedidos_limite();

create index if not exists pedidos_criado_em on public.pedidos (criado_em desc);
create index if not exists pedidos_whatsapp on public.pedidos (whatsapp, criado_em);

-- funções internas: ninguém chama pelo site
revoke all on function privado.cardapio_carimbo(), privado.pedidos_resposta(), privado.pedidos_limite() from public;

-- avisa o Data API pra recarregar a lista de tabelas (se ele ouvir; senão use o botão Refresh)
notify pgrst, 'reload schema';
