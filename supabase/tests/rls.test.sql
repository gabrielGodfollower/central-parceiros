-- Testes de isolamento e integridade do banco (etapa 2).
-- Roda tudo numa transação e desfaz no fim: pode rodar no Supabase de verdade sem deixar lixo.
-- Cenário: na mesma organização, parceira A tem 2 cliques válidos, parceira B tem 7;
-- o sócio vinculado aos dois perfis vê 9. Uma segunda organização (C) não aparece para ninguém de fora.
begin;

-- ------------------------------------------------------------ dados (como dono das tabelas)
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'socio@teste.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'parceira.a@teste.local'),
  ('00000000-0000-0000-0000-0000000000a3', 'parceira.b@teste.local'),
  ('00000000-0000-0000-0000-0000000000a4', 'parceira.c@teste.local');

insert into public.organizacoes (id, nome) values
  ('10000000-0000-0000-0000-000000000001', 'Parceria 01'),
  ('10000000-0000-0000-0000-000000000002', 'Outra organização');

insert into public.membros (organizacao_id, usuario_id, papel) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'admin'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', 'parceira'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a3', 'parceira'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a4', 'parceira');

insert into public.perfis (id, organizacao_id, nome, apelido) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'Parceira A', '@a'),
  ('20000000-0000-0000-0000-00000000000b', '10000000-0000-0000-0000-000000000001', 'Parceira B', '@b'),
  ('20000000-0000-0000-0000-00000000000c', '10000000-0000-0000-0000-000000000002', 'Parceira C', '@c');

insert into public.membro_perfil (organizacao_id, usuario_id, perfil_id) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-00000000000a'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', '20000000-0000-0000-0000-00000000000b'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-00000000000a'),
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-00000000000b'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a4', '20000000-0000-0000-0000-00000000000c');

insert into public.destinos (id, organizacao_id, perfil_id, tipo, nome) values
  ('30000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'stories', '@a'),
  ('30000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'whatsapp', 'Grupo 1'),
  ('30000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000b', 'stories', '@b');

insert into public.ofertas (id, organizacao_id, perfil_id, loja_id, nome, url_produto, preco, preco_anterior, cupom) values
  ('40000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'shopee', 'Fone XT-500', 'https://shopee.com.br/x', 189.90, 299.00, 'PARCEIRA10'),
  ('40000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'amazon', 'Air fryer', 'https://www.amazon.com.br/dp/B0TESTE', 279.00, null, null),
  ('40000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000b', 'shopee', 'Kit skincare', 'https://shopee.com.br/y', 99.90, null, null);

insert into public.links (id, organizacao_id, perfil_id, oferta_id, canal, modo, url_afiliada, id_loja, slug) values
  ('50000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', 'stories', 'redirecionado', 'https://s.shopee.com.br/abc', 'stories', 'ta-st'),
  ('50000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a2', 'stories', 'direto', 'https://www.amazon.com.br/dp/B0TESTE?tag=a-20', 'a-20', null),
  ('50000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-0000000000b1', 'stories', 'redirecionado', 'https://s.shopee.com.br/def', 'stories', 'tb-st');

insert into public.publicacoes (organizacao_id, perfil_id, oferta_id, destino_id, canal, link_id, situacao, publicado_em) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', '30000000-0000-0000-0000-0000000000a1', 'stories', '50000000-0000-0000-0000-0000000000a1', 'arte_salva', now()),
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000b', '40000000-0000-0000-0000-0000000000b1', '30000000-0000-0000-0000-0000000000b1', 'stories', '50000000-0000-0000-0000-0000000000b1', 'arte_salva', now());

-- A: 2 válidos (um às 01:00 UTC de 03/12 = 22:00 de 02/12 em São Paulo) + 1 prévia automática.
insert into public.cliques (evento_id, link_id, organizacao_id, perfil_id, ocorrido_em, tipo) values
  (gen_random_uuid(), '50000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '2026-12-03 01:00:00+00', 'valido'),
  (gen_random_uuid(), '50000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '2026-12-03 15:00:00+00', 'valido'),
  (gen_random_uuid(), '50000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '2026-12-03 15:00:01+00', 'previa');
-- B: 7 válidos.
insert into public.cliques (evento_id, link_id, organizacao_id, perfil_id, tipo)
select gen_random_uuid(), '50000000-0000-0000-0000-0000000000b1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000b', 'valido'
from generate_series(1, 7);

-- ------------------------------------------------------------ integridade (vale para qualquer papel)
do $$ begin
  -- publicação com link de A e destino de B
  begin
    insert into public.publicacoes (organizacao_id, perfil_id, oferta_id, destino_id, canal, link_id)
    values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1',
            '30000000-0000-0000-0000-0000000000b1', 'stories', '50000000-0000-0000-0000-0000000000a1');
    raise exception 'FALHA integridade 1: aceitou destino de outro perfil';
  exception when foreign_key_violation then null; end;
  -- destino de WhatsApp com link de Stories
  begin
    insert into public.publicacoes (organizacao_id, perfil_id, oferta_id, destino_id, canal, link_id)
    values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1',
            '30000000-0000-0000-0000-0000000000a2', 'whatsapp', '50000000-0000-0000-0000-0000000000a1');
    raise exception 'FALHA integridade 2: aceitou link de outro canal';
  exception when foreign_key_violation then null; end;
  -- perfil de uma organização ligado a membro de outra
  begin
    insert into public.membro_perfil (organizacao_id, usuario_id, perfil_id)
    values ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a4', '20000000-0000-0000-0000-00000000000a');
    raise exception 'FALHA integridade 3: vinculou perfil de outra organização';
  exception when foreign_key_violation then null; end;
  -- link redirecionado sem slug
  begin
    insert into public.links (organizacao_id, perfil_id, oferta_id, canal, modo, url_afiliada)
    values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', 'telegram', 'redirecionado', 'https://s.shopee.com.br/sem-slug');
    raise exception 'FALHA integridade 4: link redirecionado sem slug';
  exception when check_violation then null; end;
  -- token no banco
  begin
    insert into public.destinos (organizacao_id, perfil_id, tipo, nome, config)
    values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'telegram', 'Canal', '{"token":"123:abc"}');
    raise exception 'FALHA integridade 5: aceitou token em destinos.config';
  exception when check_violation then null; end;
  -- mesmo clique gravado duas vezes
  begin
    insert into public.cliques (evento_id, link_id, organizacao_id, perfil_id)
    select evento_id, link_id, organizacao_id, perfil_id from public.cliques limit 1;
    raise exception 'FALHA integridade 6: contou o mesmo evento duas vezes';
  exception when unique_violation then null; end;
end $$;

-- ------------------------------------------------------------ parceira A
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n bigint;
begin
  select count(*) into n from public.perfis;
  if n <> 1 then raise exception 'FALHA A1: parceira A deveria ver 1 perfil, viu %', n; end if;
  select count(*) into n from public.organizacoes;
  if n <> 1 then raise exception 'FALHA A2: parceira A deveria ver 1 organização, viu %', n; end if;
  select coalesce(sum(cliques), 0) into n from public.v_cliques_por_dia;
  if n <> 2 then raise exception 'FALHA A3: total de A deveria ser 2 (sem a prévia), foi %', n; end if;
  select count(*) into n from public.cliques;
  if n <> 3 then raise exception 'FALHA A4: A deveria ver só os 3 eventos dela, viu %', n; end if;
  select count(*) into n from public.v_historico_publicacoes;
  if n <> 1 then raise exception 'FALHA A5: A deveria ver 1 publicação, viu %', n; end if;
  if not exists (select 1 from public.v_cliques_por_dia where dia = date '2026-12-02') then
    raise exception 'FALHA A6: clique das 22h de 02/12 (horário de Brasília) caiu no dia errado';
  end if;
  if (select medicao_propria from public.v_cliques_por_oferta where oferta_id = '40000000-0000-0000-0000-0000000000a2') then
    raise exception 'FALHA A7: oferta só com link direto deveria aparecer sem medição própria';
  end if;
  select coalesce(sum(cliques), 0) into n from public.v_cliques_por_canal;
  if n <> 2 then raise exception 'FALHA A8: cliques por canal de A deveriam somar 2, somaram %', n; end if;

  -- não consegue se dar acesso ao perfil B
  begin
    insert into public.membro_perfil (organizacao_id, usuario_id, perfil_id)
    values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2', '20000000-0000-0000-0000-00000000000b');
    raise exception 'FALHA A9: parceira se vinculou a outro perfil';
  exception when insufficient_privilege then null; end;
  -- não consegue mover a oferta dela para B
  begin
    update public.ofertas set perfil_id = '20000000-0000-0000-0000-00000000000b' where id = '40000000-0000-0000-0000-0000000000a1';
    raise exception 'FALHA A10: moveu oferta para outro perfil';
  exception when insufficient_privilege then null; end;
  -- não enxerga (nem altera) oferta de B
  update public.ofertas set nome = 'invadido' where id = '40000000-0000-0000-0000-0000000000b1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALHA A11: alterou oferta de B'; end if;
  -- não grava clique pelo programa
  begin
    insert into public.cliques (evento_id, link_id, organizacao_id, perfil_id)
    values (gen_random_uuid(), '50000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a');
    raise exception 'FALHA A12: programa gravou clique direto';
  exception when insufficient_privilege then null; end;
  -- pode trabalhar no próprio perfil
  insert into public.destinos (organizacao_id, perfil_id, tipo, nome)
  values ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'telegram', 'Canal da A');
end $$;

reset role;

-- ------------------------------------------------------------ sócio (admin, vinculado a A e B)
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n bigint;
begin
  select coalesce(sum(cliques), 0) into n from public.v_cliques_por_dia;
  if n <> 9 then raise exception 'FALHA S1: sócio deveria ver 9 cliques, viu %', n; end if;
  select count(*) into n from public.perfis;
  if n <> 2 then raise exception 'FALHA S2: sócio deveria ver 2 perfis (não o da outra organização), viu %', n; end if;
  -- admin concede acesso
  insert into public.membro_perfil (organizacao_id, usuario_id, perfil_id)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a3', '20000000-0000-0000-0000-00000000000a');
end $$;

reset role;

-- ------------------------------------------------------------ visitante sem login
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$ begin
  begin
    perform 1 from public.perfis;
    raise exception 'FALHA V1: visitante sem login leu perfis';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

select 'ok: isolamento e integridade conferidos' as resultado;
rollback;
