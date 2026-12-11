-- Estoque por Foto: tabelas, regras de acesso e função de entrada.
create table if not exists public.estoque_membros (
  email  text primary key check (email = lower(email)),
  admin  boolean not null default false,
  criado timestamptz not null default now()
);

create table if not exists public.estoque_itens (
  id         text primary key,
  tipo       text,
  marca      text,
  modelo     text,
  pn         text,
  descricao  text,
  area       text,
  barras     text,
  un         text not null default 'un',
  estado     text,
  defeito    text,
  qtd        integer not null default 0 check (qtd >= 0),
  local      text,
  series     text[] not null default '{}',
  obs        text,
  thumb      text check (thumb is null or length(thumb) < 120000),
  fotos      text[] not null default '{}'
             constraint estoque_itens_fotos_limite check (
               cardinality(fotos) <= 6
               and coalesce(octet_length(array_to_string(fotos, '')), 0) < 800000),
  criado     timestamptz not null default now(),
  atualizado timestamptz not null default now(),
  criado_por uuid default auth.uid()
);

alter table public.estoque_membros enable row level security;
alter table public.estoque_itens   enable row level security;

create schema if not exists private;

create or replace function private.estoque_membro() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.estoque_membros m
                 where m.email = lower((select auth.jwt() ->> 'email')));
$$;

create or replace function private.estoque_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.estoque_membros m
                 where m.email = lower((select auth.jwt() ->> 'email')) and m.admin);
$$;

revoke all on function private.estoque_membro() from public;
revoke all on function private.estoque_admin()  from public;
grant usage on schema private to authenticated;
grant execute on function private.estoque_membro() to authenticated;
grant execute on function private.estoque_admin()  to authenticated;

create policy estoque_itens_membros on public.estoque_itens
  for all to authenticated
  using ((select private.estoque_membro()))
  with check ((select private.estoque_membro()));

create policy estoque_membros_ver on public.estoque_membros
  for select to authenticated using ((select private.estoque_membro()));
create policy estoque_membros_incluir on public.estoque_membros
  for insert to authenticated with check ((select private.estoque_admin()));
create policy estoque_membros_remover on public.estoque_membros
  for delete to authenticated using ((select private.estoque_admin()));

-- Chamada pelo site logo após o login. A primeira conta a entrar vira administradora.
create or replace function public.estoque_entrar() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e text := lower(auth.jwt() ->> 'email');
begin
  if e is null or e = '' then
    return jsonb_build_object('membro', false, 'admin', false);
  end if;
  lock table public.estoque_membros in share row exclusive mode;
  if not exists (select 1 from public.estoque_membros) then
    insert into public.estoque_membros (email, admin) values (e, true);
  end if;
  return jsonb_build_object(
    'email', e,
    'membro', exists (select 1 from public.estoque_membros m where m.email = e),
    'admin', coalesce((select m.admin from public.estoque_membros m where m.email = e), false));
end;
$$;

revoke all on function public.estoque_entrar() from public, anon;
grant execute on function public.estoque_entrar() to authenticated;
