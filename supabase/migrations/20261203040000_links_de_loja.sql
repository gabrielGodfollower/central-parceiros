-- Etapa 5: link curto e oferta só podem apontar para uma loja atendida (ou o encurtador oficial dela).
-- Mesmo que uma conta seja invadida, o redirecionador não vira atalho para site de golpe.
-- Lista de domínios igual a DOMINIOS em packages/nucleo/src/loja.ts (o teste de contrato em packages/lojas confere).

alter table public.links add constraint links_destino_de_loja check (
  length(url_afiliada) <= 2000
  and url_afiliada ~* '^https://([a-z0-9-]+\.)*(shopee\.com\.br|shp\.ee|shope\.ee|amazon\.com\.br|amzn\.to|a\.co|mercadolivre\.com\.br|mercadolivre\.com|mercadolibre\.com|meli\.la|magazineluiza\.com\.br|magazinevoce\.com\.br|magalu\.com)(/|\?|$)'
);

alter table public.ofertas add constraint ofertas_url_de_loja check (
  length(url_produto) <= 2000
  and url_produto ~* '^https://([a-z0-9-]+\.)*(shopee\.com\.br|shp\.ee|shope\.ee|amazon\.com\.br|amzn\.to|a\.co|mercadolivre\.com\.br|mercadolivre\.com|mercadolibre\.com|meli\.la|magazineluiza\.com\.br|magazinevoce\.com\.br|magalu\.com)(/|\?|$)'
);

