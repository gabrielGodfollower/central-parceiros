import { describe, expect, it } from 'vitest';
import {
  ADAPTADORES,
  lerLinkDeLoja,
  linkComoEsta,
  lojaConfigurada,
  montarLink,
  normalizarDados,
  subIdsShopee,
  validarDados,
  type Montagem,
} from '../src/index.ts';

function lido(texto: string) {
  const r = lerLinkDeLoja(texto);
  if (!r.ok) throw new Error(`não leu: ${r.mensagem}`);
  return r;
}

function pronto(m: Montagem) {
  if (m.tipo !== 'pronto') throw new Error(`esperava link pronto, veio ${JSON.stringify(m)}`);
  return m;
}

describe('lerLinkDeLoja', () => {
  it('Amazon vira /dp/ASIN sem o afiliado de ninguém', () => {
    const r = lido('https://www.amazon.com.br/Fone-Bluetooth/dp/b0testE123/ref=sr_1_1?tag=outro-20&linkCode=ll1&th=1#x');
    expect(r.loja).toBe('amazon');
    expect(r.produto).toBe('B0TESTE123');
    expect(r.url.toString()).toBe('https://www.amazon.com.br/dp/B0TESTE123');
  });

  it('Mercado Livre tira matt_* e utm, mantém o que escolhe o anúncio', () => {
    const r = lido('https://www.mercadolivre.com.br/fone/p/MLB123456789?pdp_filters=item_id:MLB987654321&matt_word=outro&matt_tool=999&utm_source=x#reco');
    expect(r.loja).toBe('mercadolivre');
    expect(r.produto).toBe('MLB123456789');
    expect(r.url.toString()).toBe('https://www.mercadolivre.com.br/fone/p/MLB123456789?pdp_filters=item_id%3AMLB987654321');
  });

  it('Shopee tira sp_atk, xptdk e utm', () => {
    const r = lido('https://shopee.com.br/Fone-Bluetooth-i.123456.7891011?sp_atk=abc&xptdk=def&utm_source=an_1&mmp_pid=an_1');
    expect(r.loja).toBe('shopee');
    expect(r.produto).toBe('123456.7891011');
    expect(r.url.toString()).toBe('https://shopee.com.br/Fone-Bluetooth-i.123456.7891011');
  });

  it('Magalu vira o link do produto, sem o divulgador de outra pessoa', () => {
    const r = lido('https://www.magazinevoce.com.br/magazineoutro/fone-bluetooth/p/abc123de/el/fobt/?promoter_id=999&partner_id=1&seller_id=loja1');
    expect(r.loja).toBe('magalu');
    expect(r.produto).toBe('abc123de');
    expect(r.url.toString()).toBe('https://www.magazineluiza.com.br/fone-bluetooth/p/abc123de/el/fobt/?seller_id=loja1');
  });

  it('link encurtado pede para abrir antes', () => {
    for (const t of ['https://amzn.to/3abc', 'https://meli.la/xyz', 'https://s.shopee.com.br/AbC', 'https://divulgador.magalu.com/abc']) {
      expect(lerLinkDeLoja(t)).toMatchObject({ ok: false, motivo: 'encurtado' });
    }
  });

  it('explica texto que não é link e loja não atendida', () => {
    expect(lerLinkDeLoja('')).toMatchObject({ ok: false, motivo: 'vazio' });
    expect(lerLinkDeLoja('oi tudo bem')).toMatchObject({ ok: false, motivo: 'invalido' });
    expect(lerLinkDeLoja('https://www.kabum.com.br/produto/1')).toMatchObject({ ok: false, motivo: 'loja' });
    expect(lerLinkDeLoja('https://amazon.com.br.golpe.com/dp/B0TESTE123')).toMatchObject({ ok: false, motivo: 'loja' });
  });
});

describe('montarLink', () => {
  const amazon = { tag: 'suatag-20', tag_telegram: 'suatagtg-20' };

  it('Amazon: tag geral, ou a do canal quando existe', () => {
    const { url, loja } = lido('https://www.amazon.com.br/dp/B0TESTE123');
    expect(pronto(montarLink(loja, url, { canal: 'stories', slug: null, dados: amazon }))).toEqual({
      tipo: 'pronto',
      url: 'https://www.amazon.com.br/dp/B0TESTE123?tag=suatag-20',
      idLoja: 'suatag-20',
    });
    expect(pronto(montarLink(loja, url, { canal: 'telegram', slug: null, dados: amazon })).url).toBe(
      'https://www.amazon.com.br/dp/B0TESTE123?tag=suatagtg-20',
    );
  });

  it('Amazon sem tag ou sem produto explica o que falta', () => {
    const { url } = lido('https://www.amazon.com.br/dp/B0TESTE123');
    expect(montarLink('amazon', url, { canal: 'stories', slug: null, dados: {} })).toMatchObject({ tipo: 'erro', motivo: 'sem-config' });
    const busca = lido('https://www.amazon.com.br/s?k=fone');
    expect(montarLink('amazon', busca.url, { canal: 'stories', slug: null, dados: amazon })).toMatchObject({ tipo: 'erro', motivo: 'sem-produto' });
  });

  it('Mercado Livre põe a sua etiqueta no lugar da de outra pessoa', () => {
    const { url } = lido('https://produto.mercadolivre.com.br/MLB-123456789-fone-_JM?matt_word=outro&matt_tool=1');
    const m = pronto(montarLink('mercadolivre', url, { canal: 'whatsapp', slug: 'abcde-wa', dados: { etiqueta: 'suaetiqueta', ferramenta: '12345678' } }));
    expect(m.url).toBe('https://produto.mercadolivre.com.br/MLB-123456789-fone-_JM?matt_word=suaetiqueta&matt_tool=12345678');
    expect(m.idLoja).toBe('suaetiqueta');
    expect(m.aviso).toBeUndefined();
  });

  it('Mercado Livre sem código de produto avisa, mas gera', () => {
    const { url } = lido('https://www.mercadolivre.com.br/ofertas');
    const m = pronto(montarLink('mercadolivre', url, { canal: 'stories', slug: 'abcde-st', dados: { etiqueta: 'x1', ferramenta: '12' } }));
    expect(m.aviso).toMatch(/Não achei o código/);
  });

  it('Magalu no formato do portal, com os seus códigos', () => {
    const { url } = lido('https://www.magazineluiza.com.br/fone-bluetooth/p/abc123de/el/fobt/');
    const m = pronto(montarLink('magalu', url, { canal: 'stories', slug: 'abcde-st', dados: { promoter: '1234567', partner: '3440' } }));
    expect(m.url).toBe(
      'https://www.magazineluiza.com.br/fone-bluetooth/p/abc123de/el/fobt/?seller_id=magazineluiza&partner_id=3440&promoter_id=1234567&utm_source=divulgador&utm_medium=magalu&utm_campaign=1234567',
    );
    expect(m.idLoja).toBe('1234567');
  });

  it('Magalu de oferta de outro divulgador também vira o seu link', () => {
    const { url } = lido('https://www.magazinevoce.com.br/magazineoutro/divulgador/oferta/abc123de/');
    expect(lerLinkDeLoja(url.toString())).toMatchObject({ ok: true, produto: 'abc123de' });
  });

  it('Shopee pede o link à API com canal e código do link curto nos sub_ids', () => {
    const { url } = lido('https://shopee.com.br/Fone-i.123.456?sp_atk=x');
    expect(montarLink('shopee', url, { canal: 'stories', slug: 'k7m2p-st', dados: { app_id: '18300000000' } })).toEqual({
      tipo: 'api-shopee',
      appId: '18300000000',
      originUrl: 'https://shopee.com.br/Fone-i.123.456',
      subIds: ['stories', 'k7m2pst'],
    });
    expect(montarLink('shopee', url, { canal: 'stories', slug: 'k7m2p-st', dados: {} })).toMatchObject({ tipo: 'erro', motivo: 'sem-config' });
  });

  it('sub_ids só com letras e números, no máximo 5', () => {
    expect(subIdsShopee('whatsapp', 'ab-cd-wa')).toEqual(['whatsapp', 'abcdwa']);
    expect(subIdsShopee('telegram', null)).toEqual(['telegram']);
  });
});

describe('dados de afiliado (Configurações)', () => {
  it('valida campo a campo', () => {
    expect(validarDados('amazon', { tag: 'suatag-20' })).toEqual({});
    expect(validarDados('amazon', { tag: 'suatag' })).toEqual({ tag: 'A tag termina com -20 (ex.: suatag-20).' });
    expect(validarDados('amazon', { tag: 'suatag-20', tag_stories: 'errada' })).toHaveProperty('tag_stories');
    expect(validarDados('mercadolivre', {})).toEqual({ etiqueta: 'Preencha este campo.', ferramenta: 'Preencha este campo.' });
    expect(validarDados('shopee', { app_id: 'abc' })).toEqual({ app_id: 'O App ID tem só números.' });
    expect(validarDados('magalu', { promoter: '1', partner: '2' })).toEqual({});
  });

  it('guarda só campos conhecidos, sem espaços e sem vazios', () => {
    expect(normalizarDados('amazon', { tag: ' suatag-20 ', tag_stories: '', senha: 'x' })).toEqual({ tag: 'suatag-20' });
  });

  it('diz se a loja está pronta para gerar link', () => {
    expect(lojaConfigurada('amazon', undefined)).toBe(false);
    expect(lojaConfigurada('amazon', { tag: 'suatag-20' })).toBe(true);
    expect(lojaConfigurada('shopee', { app_id: '18300000000' })).toBe(true);
  });

  it('nenhum campo pede senha (senha da Shopee só no Cofre)', () => {
    for (const a of Object.values(ADAPTADORES)) {
      for (const c of a.campos) expect(c.chave).not.toMatch(/senha|segredo|secret|token/i);
    }
    expect(ADAPTADORES.shopee.usaSegredo).toBe(true);
    expect(ADAPTADORES.amazon.modo).toBe('direto');
  });
});

describe('linkComoEsta', () => {
  it('aceita link da própria loja (inclusive encurtado) e força https', () => {
    expect(linkComoEsta('http://s.shopee.com.br/AbC', 'shopee')).toBe('https://s.shopee.com.br/AbC');
    expect(linkComoEsta(' https://meli.la/xyz ', 'mercadolivre')).toBe('https://meli.la/xyz');
  });

  it('recusa link de outra loja ou de fora', () => {
    expect(linkComoEsta('https://amzn.to/x', 'shopee')).toBeNull();
    expect(linkComoEsta('https://bit.ly/x', 'shopee')).toBeNull();
  });
});
