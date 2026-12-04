-- Testes da etapa 5: link curto e oferta só levam a loja atendida. Transação desfeita no fim.
begin;

insert into public.organizacoes (id, nome) values ('10000000-0000-0000-0000-000000000051', 'Parceria L');
insert into public.perfis (id, organizacao_id, nome) values
  ('20000000-0000-0000-0000-000000000051', '10000000-0000-0000-0000-000000000051', 'Perfil L');
insert into public.ofertas (id, organizacao_id, perfil_id, loja_id, nome, url_produto) values
  ('40000000-0000-0000-0000-000000000051', '10000000-0000-0000-0000-000000000051', '20000000-0000-0000-0000-000000000051', 'mercadolivre', 'Fone', 'https://produto.mercadolivre.com.br/MLB-123456789-fone-_JM'),
  -- Shein: loja nova (migração de 04/12), o banco aceita a loja e o endereço do produto.
  ('40000000-0000-0000-0000-000000000052', '10000000-0000-0000-0000-000000000051', '20000000-0000-0000-0000-000000000051', 'shein', 'Vestido', 'https://br.shein.com/Vestido-p-12345678.html');

do $$
declare
  boas text[] := array[
    'https://s.shopee.com.br/AbC123',
    'https://shopee.com.br/Fone-i.1.2',
    'https://www.amazon.com.br/dp/B0TESTE123?tag=suatag-20',
    'https://amzn.to/3abc',
    'https://produto.mercadolivre.com.br/MLB-123?matt_word=x&matt_tool=1',
    'https://meli.la/abc',
    'https://www.magazineluiza.com.br/fone/p/abc123/el/fone/?promoter_id=1',
    'https://www.MAGAZINEVOCE.com.br/loja/p/1/',
    'https://magalu.com',
    'https://shein.top/abc123',
    'https://onelink.shein.com/7/4abcd1234',
    'https://br.shein.com/Vestido-p-12345678.html?url_from=afiliada'
  ];
  ruins text[] := array[
    'https://golpe.com/shopee.com.br/x',
    'https://shopee.com.br.golpe.com/x',
    'https://shopee.com.br@golpe.com/x',
    'https://naoeshopee.com.br/x',
    'http://shopee.com.br/x',
    'javascript:alert(1)//shopee.com.br',
    'https://amazon.com/dp/B0TESTE123',
    'https://shopee.com.br:8443/x',
    'https://shopee.com.br/' || repeat('a', 2000),
    'https://shein.top.golpe.com/x',
    'https://naoeshein.com/x',
    'https://shein.com.br/x'
  ];
  u text;
  i int := 0;
begin
  foreach u in array boas loop
    i := i + 1;
    insert into public.links (organizacao_id, perfil_id, oferta_id, canal, modo, url_afiliada, slug)
    values ('10000000-0000-0000-0000-000000000051', '20000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-000000000051',
            'stories', 'redirecionado', u, 'boa' || i || '-st');
  end loop;

  foreach u in array ruins loop
    begin
      insert into public.links (organizacao_id, perfil_id, oferta_id, canal, modo, url_afiliada, slug)
      values ('10000000-0000-0000-0000-000000000051', '20000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-000000000051',
              'stories', 'redirecionado', u, 'ruim-st');
      raise exception 'FALHA L1: link aceitou destino fora das lojas: %', left(u, 60);
    exception when check_violation then null; end;
    begin
      insert into public.ofertas (organizacao_id, perfil_id, loja_id, nome, url_produto)
      values ('10000000-0000-0000-0000-000000000051', '20000000-0000-0000-0000-000000000051', 'shopee', 'X', u);
      raise exception 'FALHA L2: oferta aceitou endereço fora das lojas: %', left(u, 60);
    exception when check_violation then null; end;
  end loop;

  -- modo direto (Amazon) também passa pela regra
  insert into public.links (organizacao_id, perfil_id, oferta_id, canal, modo, url_afiliada)
  values ('10000000-0000-0000-0000-000000000051', '20000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-000000000051',
          'telegram', 'direto', 'https://www.amazon.com.br/dp/B0TESTE123?tag=suatagtg-20');
  begin
    insert into public.links (organizacao_id, perfil_id, oferta_id, canal, modo, url_afiliada)
    values ('10000000-0000-0000-0000-000000000051', '20000000-0000-0000-0000-000000000051', '40000000-0000-0000-0000-000000000051',
            'telegram', 'direto', 'https://golpe.com');
    raise exception 'FALHA L3: link direto aceitou destino fora das lojas';
  exception when check_violation then null; end;
end $$;

select 'ok: links e ofertas só levam a lojas atendidas' as resultado;
rollback;
