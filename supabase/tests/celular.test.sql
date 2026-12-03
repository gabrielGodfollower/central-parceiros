-- Testes da etapa 6b: pasta "celular" do Storage (story + link do adesivo por 24 h). Transação desfeita no fim.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c1', 'opera@teste.local'),
  ('00000000-0000-0000-0000-0000000000c2', 'outra@teste.local'),
  ('00000000-0000-0000-0000-0000000000c3', 'sem-perfil@teste.local');
insert into public.organizacoes (id, nome) values ('10000000-0000-0000-0000-0000000000c1', 'Parceria C');
insert into public.membros (organizacao_id, usuario_id) values
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c3');
insert into public.perfis (id, organizacao_id, nome) values ('20000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000c1', 'Perfil C');
insert into public.membro_perfil (organizacao_id, usuario_id, perfil_id) values
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c1', '20000000-0000-0000-0000-0000000000c1'),
  ('10000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-0000000000c2', '20000000-0000-0000-0000-0000000000c1');

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'celular' and public and file_size_limit = 10485760
                 and allowed_mime_types = array['image/png', 'application/json']) then
    raise exception 'FALHA C0: pasta celular com configuração errada';
  end if;
end $$;

-- Quem opera um perfil sobe PNG e JSON com nome sorteado (22 caracteres).
-- Com RETURNING, como o Storage faz: a linha nova também precisa passar na regra de leitura (só o dono).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
do $$
declare
  n int;
begin
  with novos as (
    insert into storage.objects (bucket_id, name, owner_id) values
      ('celular', 'AbCdEfGhIjKlMnOpQrStUv.png', '00000000-0000-0000-0000-0000000000c1'),
      ('celular', 'AbCdEfGhIjKlMnOpQrStUv.json', '00000000-0000-0000-0000-0000000000c1')
    returning name
  )
  select count(*) into n from novos;
  if n <> 2 then raise exception 'FALHA C0b: o dono não conseguiu subir os 2 arquivos'; end if;
end $$;

do $$
declare
  ruins text[] := array['curto.png', 'AbCdEfGhIjKlMnOpQrStUv.exe', 'pasta/AbCdEfGhIjKlMnOpQrStUv.png', '../AbCdEfGhIjKlMnOpQrStUv.png', 'AbCdEfGhIjKlMnOpQrStU!.png'];
  n text;
begin
  foreach n in array ruins loop
    begin
      insert into storage.objects (bucket_id, name, owner_id) values ('celular', n, '00000000-0000-0000-0000-0000000000c1');
      raise exception 'FALHA C1: aceitou nome fora do padrão: %', n;
    exception when insufficient_privilege then null; end;
  end loop;
  if (select count(*) from storage.objects where bucket_id = 'celular') <> 2 then
    raise exception 'FALHA C2: o dono deveria ver os 2 arquivos dele';
  end if;
end $$;
reset role;

-- Outra pessoa (mesmo perfil) não vê nem apaga o que não é dela.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  if (select count(*) from storage.objects where bucket_id = 'celular') <> 0 then
    raise exception 'FALHA C3: viu arquivo de outra pessoa (a pasta não pode ser listada)';
  end if;
  delete from storage.objects where bucket_id = 'celular';
end $$;
reset role;
do $$
begin
  if (select count(*) from storage.objects where bucket_id = 'celular') <> 2 then
    raise exception 'FALHA C4: apagou arquivo de outra pessoa';
  end if;
end $$;

-- Conta sem perfil liberado e visitante anônimo não sobem nada.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  insert into storage.objects (bucket_id, name, owner_id) values ('celular', 'ZZCdEfGhIjKlMnOpQrStUv.png', '00000000-0000-0000-0000-0000000000c3');
  raise exception 'FALHA C5: conta sem perfil subiu arquivo';
exception when insufficient_privilege then null;
end $$;
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
do $$
begin
  insert into storage.objects (bucket_id, name) values ('celular', 'YYCdEfGhIjKlMnOpQrStUv.png');
  raise exception 'FALHA C6: visitante anônimo subiu arquivo';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  if (select count(*) from storage.objects) <> 0 then raise exception 'FALHA C7: anônimo listou a pasta'; end if;
end $$;
reset role;

-- O dono apaga os próprios arquivos (limpeza dos que passaram de 24 h).
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
set local role authenticated;
delete from storage.objects where bucket_id = 'celular';
reset role;
do $$
begin
  if (select count(*) from storage.objects where bucket_id = 'celular') <> 0 then
    raise exception 'FALHA C8: o dono não conseguiu apagar os próprios arquivos';
  end if;
end $$;

select 'ok: pasta do celular só recebe story de quem opera perfil, e cada um só vê e apaga o seu' as resultado;
rollback;
