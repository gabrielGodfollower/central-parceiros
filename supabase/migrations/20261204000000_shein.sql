-- Shein como loja atendida (04/12/2026). A parceira já tem conta de afiliado na Shein.
-- O link de afiliado da Shein só sai do painel da loja: o programa usa o link colado (shein.top, onelink.shein.com
-- ou br.shein.com) dentro do link curto, que conta os cliques.
-- Lista de domínios igual a DOMINIOS em packages/nucleo/src/loja.ts (o teste de contrato em packages/lojas confere).

insert into public.lojas (id, nome) values ('shein', 'Shein') on conflict (id) do nothing;

alter table public.links drop constraint links_destino_de_loja;
alter table public.links add constraint links_destino_de_loja check (
  length(url_afiliada) <= 2000
  and url_afiliada ~* '^https://([a-z0-9-]+\.)*(shopee\.com\.br|shp\.ee|shope\.ee|amazon\.com\.br|amzn\.to|a\.co|mercadolivre\.com\.br|mercadolivre\.com|mercadolibre\.com|meli\.la|magazineluiza\.com\.br|magazinevoce\.com\.br|magalu\.com|shein\.com|shein\.top)(/|\?|$)'
);

alter table public.ofertas drop constraint ofertas_url_de_loja;
alter table public.ofertas add constraint ofertas_url_de_loja check (
  length(url_produto) <= 2000
  and url_produto ~* '^https://([a-z0-9-]+\.)*(shopee\.com\.br|shp\.ee|shope\.ee|amazon\.com\.br|amzn\.to|a\.co|mercadolivre\.com\.br|mercadolivre\.com|mercadolibre\.com|meli\.la|magazineluiza\.com\.br|magazinevoce\.com\.br|magalu\.com|shein\.com|shein\.top)(/|\?|$)'
);
