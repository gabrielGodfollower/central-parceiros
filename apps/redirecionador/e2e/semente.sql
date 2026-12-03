-- Dados do teste ponta a ponta do redirecionador (banco temporário, nunca o Supabase).
insert into public.organizacoes (id, nome) values ('10000000-0000-0000-0000-000000000001', 'Parceria 01');
insert into public.perfis (id, organizacao_id, nome) values ('20000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'Parceira A');
insert into public.ofertas (id, organizacao_id, perfil_id, loja_id, nome, url_produto) values
  ('40000000-0000-0000-0000-0000000000a1', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', 'shopee', 'Fone', 'https://shopee.com.br/x');
insert into public.links (organizacao_id, perfil_id, oferta_id, canal, modo, url_afiliada, slug, ativo) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', 'stories', 'redirecionado', 'https://s.shopee.com.br/abc?smtt=1', 'ta-st', true),
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-00000000000a', '40000000-0000-0000-0000-0000000000a1', 'telegram', 'redirecionado', 'https://s.shopee.com.br/old', 'ta-tg', false);
insert into privado.redirecionador_chave (hash)
values (encode(sha256(convert_to('segredo-local-de-teste-com-mais-de-32-caracteres', 'UTF8')), 'hex'));
