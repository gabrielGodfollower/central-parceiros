import { describe, expect, it } from 'vitest';
import { lerPaginaProduto, numeroDePreco, tirarNomeDaLoja } from '../src/index.ts';

const AMAZON = `<html><head><title>Fone Bluetooth XT-500 | Amazon.com.br</title>
<meta property="og:image" content="https://m.media-amazon.com/images/I/og.jpg"></head><body>
<span id="productTitle" class="a-size-large">   Fone Bluetooth XT-500 &amp; Case   </span>
<div id="corePriceDisplay_desktop_feature_div"><div class="a-section">
<span class="a-price aok-align-center reinventPricePriceToPayMargin priceToPay" data-a-size="xl"><span class="a-offscreen">R$&nbsp;1.189,90</span><span aria-hidden="true">...</span></span>
<span class="a-size-small aok-offscreen"> De: R$ 1.499,00 </span>
<span class="a-size-small a-color-secondary aok-align-center basisPrice">De: <span class="a-price a-text-price" data-a-size="s" data-a-strike="true"><span class="a-offscreen">R$ 1.499,00</span></span></span>
</div></div>
<img alt="Fone" src="https://m.media-amazon.com/images/I/peq.jpg" data-old-hires="https://m.media-amazon.com/images/I/grande.jpg" id="landingImage">
</body></html>`;

const ML = `<html><head><meta property="og:title" content="Fone Xt-500 Bluetooth | Mercado Livre">
<meta property="og:image" content="https://http2.mlstatic.com/D_NQ_NP_123-O.webp">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"Fone Xt-500 Bluetooth","image":"https://http2.mlstatic.com/D_NQ_NP_2X_123-F.webp","offers":{"@type":"Offer","price":189.9,"priceCurrency":"BRL"}}</script>
</head><body><h1 class="ui-pdp-title">Fone Xt-500 Bluetooth</h1>
<s class="andes-money-amount ui-pdp-price__part ui-pdp-price__original-value andes-money-amount--previous andes-money-amount--cents-comma" role="img" aria-label="Antes: 299 reais com 90 centavos"><span>R$</span></s>
</body></html>`;

describe('lerPaginaProduto', () => {
  it('Amazon: título, preço a pagar, preço "De:" e foto grande', () => {
    expect(lerPaginaProduto('amazon', AMAZON, 'https://www.amazon.com.br/dp/B0X')).toEqual({
      nome: 'Fone Bluetooth XT-500 & Case',
      preco: 1189.9,
      precoAnterior: 1499,
      foto: 'https://m.media-amazon.com/images/I/grande.jpg',
    });
  });

  it('Mercado Livre: dados estruturados + preço antes por extenso', () => {
    expect(lerPaginaProduto('mercadolivre', ML, 'https://produto.mercadolivre.com.br/MLB-1')).toEqual({
      nome: 'Fone Xt-500 Bluetooth',
      preco: 189.9,
      precoAnterior: 299.9,
      foto: 'https://http2.mlstatic.com/D_NQ_NP_2X_123-F.webp',
    });
  });

  it('Shopee e outras: usa og: e tira o nome da loja do título', () => {
    const html = `<meta content="Kit 3 Camisetas Básicas | Shopee Brasil" property="og:title"><meta property="og:image" content="https://down-br.img.susercontent.com/file/abc">`;
    expect(lerPaginaProduto('shopee', html, 'https://shopee.com.br/x')).toEqual({
      nome: 'Kit 3 Camisetas Básicas',
      preco: null,
      precoAnterior: null,
      foto: 'https://down-br.img.susercontent.com/file/abc',
    });
  });

  it('Shein: preço de venda e preço cheio do JSON da página', () => {
    const html = `<script>var x={"goods_name":"Vestido Midi \\u00e0 Flor","retailPrice":{"amount":"129.90"},"salePrice":{"amount":"89.90"}}</script>`;
    expect(lerPaginaProduto('shein', html, 'https://br.shein.com/x')).toMatchObject({ nome: 'Vestido Midi à Flor', preco: 89.9, precoAnterior: 129.9 });
  });

  it('página sem nada (ou captcha) não inventa dado; preço antes menor que o preço some', () => {
    expect(lerPaginaProduto('amazon', '<html><body>Digite os caracteres</body></html>', 'https://www.amazon.com.br/dp/B0X')).toEqual({
      nome: null,
      preco: null,
      precoAnterior: null,
      foto: null,
    });
    const r = lerPaginaProduto('magalu', '<script>{"bestPrice":"200.00","fullPrice":"150.00"}</script>', 'https://www.magazineluiza.com.br/x');
    expect(r).toMatchObject({ preco: 200, precoAnterior: null });
  });

  it('foto só em https', () => {
    expect(lerPaginaProduto('shopee', '<meta property="og:image" content="http://x.com/a.jpg">', 'https://shopee.com.br/x').foto).toBeNull();
  });
});

describe('ajudantes', () => {
  it('numeroDePreco', () => {
    expect(numeroDePreco('R$ 1.299,90')).toBe(1299.9);
    expect(numeroDePreco('R$&nbsp;89,90')).toBe(89.9);
    expect(numeroDePreco('1299.90')).toBe(1299.9);
    expect(numeroDePreco('1.299')).toBe(1299);
    expect(numeroDePreco(0)).toBeNull();
    expect(numeroDePreco('grátis')).toBeNull();
  });

  it('tirarNomeDaLoja', () => {
    expect(tirarNomeDaLoja('Fone XT-500 : Amazon.com.br: Eletrônicos')).toBe('Fone XT-500');
    expect(tirarNomeDaLoja('Amazon.com.br : Fone XT-500')).toBe('Fone XT-500');
    expect(tirarNomeDaLoja('Air Fryer 4L - Magazine Luiza')).toBe('Air Fryer 4L');
    expect(tirarNomeDaLoja('Fone XT-500')).toBe('Fone XT-500');
  });
});
