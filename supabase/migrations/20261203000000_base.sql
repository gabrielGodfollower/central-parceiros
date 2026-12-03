-- Central Parceiros · Etapa 2 · banco base
-- Organizações, perfis, ofertas, links, publicações e cliques, com RLS por organização E por perfil.
-- Regras de integridade ficam no próprio banco (chaves compostas): destino, link e oferta de uma
-- publicação precisam ser do mesmo perfil; perfil e membro precisam ser da mesma organização.

-- ---------------------------------------------------------------- tipos
create type public.papel_membro as enum ('admin', 'operador', 'parceira');
create type public.tipo_canal as enum ('stories', 'whatsapp', 'telegram');
create type public.modo_link as enum ('direto', 'redirecionado');
create type public.situacao_publicacao as enum (
  'rascunho',          -- preparada, ainda não saiu
  'publicado',         -- Telegram confirmou (guarda mensagem_externa_id)
  'envio_incerto',     -- conexão caiu depois do envio: conferir antes de repetir
  'texto_copiado',     -- WhatsApp: texto foi para a área de transferência
  'envio_confirmado',  -- alguém marcou que enviou / publicou
  'arte_salva',        -- Stories: PNG salvo (PC ou celular)
  'falhou'
);
create type public.tipo_clique as enum ('valido', 'previa', 'robo');

-- ---------------------------------------------------------------- tabelas
create table public.organizacoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) > 0),
  criado_em timestamptz not null default now()
);

create table public.membros (
  organizacao_id uuid not null references public.organizacoes (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  papel public.papel_membro not null default 'operador',
  criado_em timestamptz not null default now(),
  primary key (organizacao_id, usuario_id)
);
create index membros_usuario on public.membros (usuario_id);

create table public.perfis (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes (id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  apelido text,                                   -- ex.: @parceira
  fuso text not null default 'America/Sao_Paulo', -- "hoje" do dashboard
  criado_em timestamptz not null default now(),
  unique (id, organizacao_id)
);
create index perfis_organizacao on public.perfis (organizacao_id);

-- Quem pode ver/operar cada perfil. Os sócios ganham um vínculo por perfil; a parceira só o dela.
create table public.membro_perfil (
  organizacao_id uuid not null,
  usuario_id uuid not null,
  perfil_id uuid not null,
  criado_em timestamptz not null default now(),
  primary key (usuario_id, perfil_id),
  foreign key (organizacao_id, usuario_id) references public.membros (organizacao_id, usuario_id) on delete cascade,
  foreign key (perfil_id, organizacao_id) references public.perfis (id, organizacao_id) on delete cascade
);
create index membro_perfil_perfil on public.membro_perfil (perfil_id);

create table public.lojas (
  id text primary key,
  nome text not null
);
insert into public.lojas (id, nome) values
  ('shopee', 'Shopee'), ('amazon', 'Amazon'), ('mercadolivre', 'Mercado Livre'), ('magalu', 'Magalu');

-- Identificadores de afiliado por perfil e loja (tag, etiqueta, ids). Nunca senha nem token.
create table public.tags_afiliado (
  perfil_id uuid not null,
  organizacao_id uuid not null,
  loja_id text not null references public.lojas (id),
  dados jsonb not null default '{}'::jsonb,
  atualizado_em timestamptz not null default now(),
  primary key (perfil_id, loja_id),
  foreign key (perfil_id, organizacao_id) references public.perfis (id, organizacao_id) on delete cascade
);

-- Cada grupo/canal concreto ("WhatsApp · Grupo 1"). Token do bot fica no Cofre do Windows, não aqui.
create table public.destinos (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null,
  perfil_id uuid not null,
  tipo public.tipo_canal not null,
  nome text not null check (length(trim(nome)) > 0),
  config jsonb not null default '{}'::jsonb,  -- ex.: chat_id do Telegram
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (id, perfil_id, tipo),
  foreign key (perfil_id, organizacao_id) references public.perfis (id, organizacao_id) on delete cascade,
  check (not (config ? 'token'))
);
create index destinos_perfil on public.destinos (perfil_id);

create table public.ofertas (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null,
  perfil_id uuid not null,
  loja_id text not null references public.lojas (id),
  nome text not null check (length(trim(nome)) > 0),
  url_produto text not null,
  preco numeric(12, 2) check (preco >= 0),
  preco_anterior numeric(12, 2) check (preco_anterior >= 0),
  cupom text,
  imagem_url text,
  descricao text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  unique (id, perfil_id),
  foreign key (perfil_id, organizacao_id) references public.perfis (id, organizacao_id) on delete cascade
);
create index ofertas_perfil on public.ofertas (perfil_id, criado_em desc);

-- Um link por publicação que se quer medir. A atribuição (url_afiliada, id_loja) fica congelada:
-- trocar a tag depois não reescreve o histórico.
create table public.links (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null,
  perfil_id uuid not null,
  oferta_id uuid not null,
  canal public.tipo_canal not null,
  modo public.modo_link not null,
  url_afiliada text not null,
  id_loja text,            -- sub_id da Shopee, tag da Amazon etc.
  slug text unique,        -- só no modo redirecionado (ex.: f7k2-st)
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (id, perfil_id),
  unique (id, perfil_id, canal),
  foreign key (oferta_id, perfil_id) references public.ofertas (id, perfil_id) on delete cascade,
  foreign key (perfil_id, organizacao_id) references public.perfis (id, organizacao_id) on delete cascade,
  check ((modo = 'redirecionado') = (slug is not null)),
  check (slug is null or slug ~ '^[a-z0-9][a-z0-9-]{2,40}$')
);
create index links_oferta on public.links (oferta_id);

create table public.publicacoes (
  id uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null,
  perfil_id uuid not null,
  oferta_id uuid not null,
  destino_id uuid not null,
  canal public.tipo_canal not null,
  link_id uuid not null,
  texto_final text,
  preco_divulgado numeric(12, 2),
  cupom_divulgado text,
  situacao public.situacao_publicacao not null default 'rascunho',
  mensagem_externa_id text,    -- id da mensagem no Telegram
  erro text,
  publicado_em timestamptz,
  confirmado_por uuid,
  confirmado_em timestamptz,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  foreign key (perfil_id, organizacao_id) references public.perfis (id, organizacao_id) on delete cascade,
  foreign key (oferta_id, perfil_id) references public.ofertas (id, perfil_id) on delete cascade,
  foreign key (destino_id, perfil_id, canal) references public.destinos (id, perfil_id, tipo),
  foreign key (link_id, perfil_id, canal) references public.links (id, perfil_id, canal),
  check (situacao <> 'publicado' or mensagem_externa_id is not null or canal <> 'telegram'),
  check (situacao <> 'envio_confirmado' or confirmado_em is not null)
);
create index publicacoes_perfil on public.publicacoes (perfil_id, publicado_em desc);
create index publicacoes_oferta on public.publicacoes (oferta_id);

-- Gravado pelo redirecionador (etapa 3). evento_id evita contar duas vezes a mesma gravação.
create table public.cliques (
  id bigint generated always as identity primary key,
  evento_id uuid not null unique,
  link_id uuid not null,
  organizacao_id uuid not null,
  perfil_id uuid not null,
  ocorrido_em timestamptz not null default now(),
  tipo public.tipo_clique not null default 'valido',
  origem text,       -- referer, quando houver
  pais text,
  aparelho text,     -- celular, computador, tablet
  foreign key (link_id, perfil_id) references public.links (id, perfil_id) on delete cascade,
  foreign key (perfil_id, organizacao_id) references public.perfis (id, organizacao_id) on delete cascade
);
create index cliques_link_tempo on public.cliques (link_id, ocorrido_em);
create index cliques_perfil_tempo on public.cliques (perfil_id, ocorrido_em);

-- ---------------------------------------------------------------- funções de acesso
-- security definer + search_path vazio: leem membro_perfil/membros sem depender da RLS delas.
create function public.pode_ver_perfil(p_perfil uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.membro_perfil mp
    where mp.perfil_id = p_perfil and mp.usuario_id = (select auth.uid())
  );
$$;

create function public.eh_membro(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.membros m
    where m.organizacao_id = p_org and m.usuario_id = (select auth.uid())
  );
$$;

create function public.eh_admin(p_org uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.membros m
    where m.organizacao_id = p_org and m.usuario_id = (select auth.uid()) and m.papel = 'admin'
  );
$$;

revoke all on function public.pode_ver_perfil(uuid), public.eh_membro(uuid), public.eh_admin(uuid) from public, anon;
grant execute on function public.pode_ver_perfil(uuid), public.eh_membro(uuid), public.eh_admin(uuid) to authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.organizacoes enable row level security;
alter table public.membros enable row level security;
alter table public.perfis enable row level security;
alter table public.membro_perfil enable row level security;
alter table public.lojas enable row level security;
alter table public.tags_afiliado enable row level security;
alter table public.destinos enable row level security;
alter table public.ofertas enable row level security;
alter table public.links enable row level security;
alter table public.publicacoes enable row level security;
alter table public.cliques enable row level security;

create policy ver on public.organizacoes for select to authenticated using (public.eh_membro(id));

-- Membros: cada um vê o próprio vínculo; admin vê e gerencia os da organização.
create policy ver on public.membros for select to authenticated
  using (usuario_id = (select auth.uid()) or public.eh_admin(organizacao_id));
create policy admin_gerencia on public.membros for all to authenticated
  using (public.eh_admin(organizacao_id)) with check (public.eh_admin(organizacao_id));

-- Perfis: vê quem tem vínculo; só admin cria/edita/apaga.
create policy ver on public.perfis for select to authenticated
  using (public.pode_ver_perfil(id) or public.eh_admin(organizacao_id));
create policy admin_gerencia on public.perfis for all to authenticated
  using (public.eh_admin(organizacao_id)) with check (public.eh_admin(organizacao_id));

-- Vínculos: cada um vê os seus; só admin concede ou tira acesso (parceira não se vincula sozinha).
create policy ver on public.membro_perfil for select to authenticated
  using (usuario_id = (select auth.uid()) or public.eh_admin(organizacao_id));
create policy admin_gerencia on public.membro_perfil for all to authenticated
  using (public.eh_admin(organizacao_id)) with check (public.eh_admin(organizacao_id));

create policy ver on public.lojas for select to authenticated using (true);

-- Dados de operação: tudo liberado para quem tem vínculo com o perfil, nos dois sentidos
-- (USING para a linha atual, WITH CHECK para a linha nova: não dá para mover para outro perfil).
create policy do_perfil on public.tags_afiliado for all to authenticated
  using (public.pode_ver_perfil(perfil_id)) with check (public.pode_ver_perfil(perfil_id));
create policy do_perfil on public.destinos for all to authenticated
  using (public.pode_ver_perfil(perfil_id)) with check (public.pode_ver_perfil(perfil_id));
create policy do_perfil on public.ofertas for all to authenticated
  using (public.pode_ver_perfil(perfil_id)) with check (public.pode_ver_perfil(perfil_id));
create policy do_perfil on public.links for all to authenticated
  using (public.pode_ver_perfil(perfil_id)) with check (public.pode_ver_perfil(perfil_id));
create policy do_perfil on public.publicacoes for all to authenticated
  using (public.pode_ver_perfil(perfil_id)) with check (public.pode_ver_perfil(perfil_id));

-- Cliques: só leitura no programa. Quem grava é o redirecionador (etapa 3), por função própria.
create policy ver on public.cliques for select to authenticated using (public.pode_ver_perfil(perfil_id));

revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------- views do dashboard
-- security_invoker: cada view respeita a RLS de quem consulta (parceira A não soma cliques de B).
create view public.v_cliques_por_dia with (security_invoker = true) as
select c.perfil_id,
       (c.ocorrido_em at time zone p.fuso)::date as dia,
       count(*) as cliques
from public.cliques c
join public.perfis p on p.id = c.perfil_id
where c.tipo = 'valido'
group by c.perfil_id, (c.ocorrido_em at time zone p.fuso)::date;

create view public.v_cliques_por_canal with (security_invoker = true) as
select l.perfil_id, l.canal, count(c.id) filter (where c.tipo = 'valido') as cliques
from public.links l
left join public.cliques c on c.link_id = l.id
where l.modo = 'redirecionado'
group by l.perfil_id, l.canal;

-- medicao_propria = false quando a oferta só tem link direto (ex.: Amazon): "sem medição própria".
create view public.v_cliques_por_oferta with (security_invoker = true) as
select o.perfil_id, o.id as oferta_id, o.nome, o.loja_id,
       coalesce((select bool_or(l.modo = 'redirecionado') from public.links l where l.oferta_id = o.id), false)
         as medicao_propria,
       (select count(*) from public.cliques c join public.links l on l.id = c.link_id
         where l.oferta_id = o.id and c.tipo = 'valido') as cliques,
       (select max(pu.publicado_em) from public.publicacoes pu
         where pu.oferta_id = o.id and pu.situacao in ('publicado', 'envio_confirmado', 'arte_salva'))
         as ultima_publicacao
from public.ofertas o;

create view public.v_historico_publicacoes with (security_invoker = true) as
select pu.id, pu.perfil_id, pu.criado_em, pu.publicado_em, pu.situacao, pu.erro,
       pu.canal, d.nome as destino, o.nome as oferta, l.slug,
       (select count(*) from public.cliques c where c.link_id = pu.link_id and c.tipo = 'valido') as cliques_do_link
from public.publicacoes pu
join public.destinos d on d.id = pu.destino_id
join public.ofertas o on o.id = pu.oferta_id
join public.links l on l.id = pu.link_id;

revoke all on public.v_cliques_por_dia, public.v_cliques_por_canal, public.v_cliques_por_oferta,
  public.v_historico_publicacoes from anon;
grant select on public.v_cliques_por_dia, public.v_cliques_por_canal, public.v_cliques_por_oferta,
  public.v_historico_publicacoes to authenticated;
