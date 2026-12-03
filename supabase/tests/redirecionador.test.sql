-- Testes do acesso do redirecionador (etapa 3). Transação desfeita no fim.
begin;

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'socio@teste.local');
insert into public.organizacoes (id, nome) values ('10000000-0000-0000-0000-000000000001', 'Parceria 01');
insert into public.membros (organizacao_id, usuario_id, papel) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 'admin');
insert into public.perfis (id, organizacao_id, nome) values
  ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'Parceira A');
insert into public.ofertas (id, organizacao_id, perfil_id, loja_id, nome, url_produto) values
  ('40000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'shopee', 'Fone', 'https://shopee.com.br/x');
insert into public.links (id, organizacao_id, perfil_id, oferta_id, canal, modo, url_afiliada, slug, ativo) values
  ('50000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', 'stories', 'redirecionado', 'https://s.shopee.com.br/abc', 'ta-st', true),
  ('50000000-0000-0000-0000-0000000000a2', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', 'telegram', 'redirecionado', 'https://s.shopee.com.br/old', 'ta-tg', false);

-- R0: slug reservado para a rota de saúde do Worker
do $$
begin
  begin
    insert into public.links (organizacao_id, perfil_id, oferta_id, canal, modo, url_afiliada, slug) values
      ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', 'whatsapp', 'redirecionado', 'https://s.shopee.com.br/r0', 'saude');
    raise exception 'FALHA R0: aceitou o slug reservado "saude"';
  exception when check_violation then null; end;
end $$;

-- segredo de teste (no projeto real ele é gerado na hora de publicar o Worker)
delete from privado.redirecionador_chave;
insert into privado.redirecionador_chave (hash)
values (encode(sha256(convert_to('segredo-de-teste-com-mais-de-32-caracteres', 'UTF8')), 'hex'));

select set_config('request.jwt.claims', '', true);
set local role anon;

do $$
declare
  k constant text := 'segredo-de-teste-com-mais-de-32-caracteres';
  n bigint; u text; a boolean;
begin
  -- chave errada: erro, sem revelar destino e sem gravar
  begin
    perform * from public.registrar_clique('chave-errada-mas-com-mais-de-32-caracteres', 'ta-st', gen_random_uuid(), 'valido');
    raise exception 'FALHA R1: chave errada passou';
  exception when sqlstate '28000' then null; end;
  -- chave curta é recusada mesmo se alguém cadastrar o hash dela
  begin
    perform * from public.registrar_clique('curta', 'ta-st', gen_random_uuid(), 'valido');
    raise exception 'FALHA R2: aceitou chave curta';
  exception when sqlstate '28000' then null; end;
  begin
    perform * from public.registrar_clique(null, 'ta-st', gen_random_uuid(), 'valido');
    raise exception 'FALHA R3: aceitou chave vazia';
  exception when sqlstate '28000' then null; end;

  -- chave certa: destino e clique gravado
  select r.url, r.ativo into u, a
  from public.registrar_clique(k, 'ta-st', '60000000-0000-0000-0000-000000000001', 'valido', now(), 'BR', 'celular', 'instagram.com') r;
  if u is distinct from 'https://s.shopee.com.br/abc' or a is distinct from true then
    raise exception 'FALHA R4: destino errado (%/%)', u, a;
  end if;
  -- mesmo evento de novo: devolve o destino, não duplica
  select r.url into u from public.registrar_clique(k, 'ta-st', '60000000-0000-0000-0000-000000000001', 'valido') r;
  if u is distinct from 'https://s.shopee.com.br/abc' then raise exception 'FALHA R5: repetição não devolveu destino'; end if;
  -- prévia com dados inválidos e horário no futuro
  perform * from public.registrar_clique(k, 'ta-st', gen_random_uuid(), 'previa', now() + interval '1 day', 'brasil', 'geladeira', repeat('x', 500));

  -- link desativado: avisa, sem URL, sem gravar
  select r.url, r.ativo into u, a from public.registrar_clique(k, 'ta-tg', gen_random_uuid(), 'valido') r;
  if a is distinct from false or u is not null then raise exception 'FALHA R6: link desativado (%/%)', u, a; end if;
  -- slug que não existe: nada
  select count(*) into n from public.registrar_clique(k, 'nao-existe', gen_random_uuid(), 'valido');
  if n <> 0 then raise exception 'FALHA R7: slug inexistente devolveu algo'; end if;
  -- só consulta (sem evento): devolve o destino e não grava
  select count(*) into n from public.registrar_clique(k, 'ta-st', null, 'valido');
  if n <> 1 then raise exception 'FALHA R8: consulta sem evento falhou'; end if;

  -- visitante continua sem ler tabelas nem o hash
  begin
    perform 1 from public.cliques;
    raise exception 'FALHA R9: anon leu cliques';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from public.links;
    raise exception 'FALHA R10: anon leu links';
  exception when insufficient_privilege then null; end;
  begin
    perform 1 from privado.redirecionador_chave;
    raise exception 'FALHA R11: anon leu o hash da chave';
  exception when insufficient_privilege then null; end;
  begin
    perform privado.chave_redirecionador_ok(k);
    raise exception 'FALHA R12: anon chamou a função privada';
  exception when insufficient_privilege then null; end;
end $$;

reset role;

-- usuário logado (programa) não chama a função do Worker
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  perform * from public.registrar_clique('segredo-de-teste-com-mais-de-32-caracteres', 'ta-st', gen_random_uuid(), 'valido');
  raise exception 'FALHA R13: authenticated chamou registrar_clique';
exception when insufficient_privilege then null;
end $$;
reset role;

do $$
declare n bigint; r record;
begin
  select count(*) into n from public.cliques;
  if n <> 2 then raise exception 'FALHA R14: deveriam existir 2 cliques (1 válido + 1 prévia), há %', n; end if;
  select * into r from public.cliques where tipo = 'previa';
  if r.ocorrido_em > now() then raise exception 'FALHA R15: aceitou horário no futuro'; end if;
  if r.pais is not null or r.aparelho is not null or length(r.origem) > 120 then
    raise exception 'FALHA R16: não limpou país/aparelho/origem inválidos';
  end if;
  select count(*) into n from public.cliques where pais = 'BR' and aparelho = 'celular' and origem = 'instagram.com';
  if n <> 1 then raise exception 'FALHA R17: não guardou país/aparelho/origem válidos'; end if;
  select count(*) into n from public.cliques c join public.links l on l.id = c.link_id where l.slug = 'ta-tg';
  if n <> 0 then raise exception 'FALHA R18: gravou clique de link desativado'; end if;
end $$;

rollback;
select 'ok: redirecionador conferido' as resultado;
