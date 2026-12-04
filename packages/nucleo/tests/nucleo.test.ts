import { describe, expect, it } from 'vitest';
import { detectarLoja, lerUrl } from '../src/index.ts';

describe('lerUrl', () => {
  it('aceita link com espaços e sem https', () => {
    const r = lerUrl('  shopee.com.br/produto-i.1.2  ');
    expect(r.ok && r.url.href).toBe('https://shopee.com.br/produto-i.1.2');
  });

  it('tira o www do host', () => {
    const r = lerUrl('https://www.amazon.com.br/dp/B0TESTE');
    expect(r.ok && r.host).toBe('amazon.com.br');
  });

  it('recusa vazio, texto solto e protocolos estranhos', () => {
    expect(lerUrl('   ')).toEqual({ ok: false, motivo: 'vazio' });
    expect(lerUrl('isso não é link')).toEqual({ ok: false, motivo: 'invalido' });
    expect(lerUrl('javascript:alert(1)')).toEqual({ ok: false, motivo: 'protocolo' });
  });
});

describe('detectarLoja', () => {
  it.each([
    ['https://shopee.com.br/Fone-i.123.456', 'shopee'],
    ['https://s.shopee.com.br/abc', 'shopee'],
    ['https://www.amazon.com.br/dp/B0TESTE', 'amazon'],
    ['https://amzn.to/3xyz', 'amazon'],
    ['https://produto.mercadolivre.com.br/MLB-123', 'mercadolivre'],
    ['https://meli.la/abc', 'mercadolivre'],
    ['https://www.magazineluiza.com.br/produto/p/123/', 'magalu'],
    ['https://www.magazinevoce.com.br/loja/produto/p/123/', 'magalu'],
    ['https://br.shein.com/Vestido-p-12345678.html', 'shein'],
    ['https://shein.top/abc123', 'shein'],
    ['https://onelink.shein.com/7/4abcd', 'shein'],
  ])('%s → %s', (link, loja) => {
    expect(detectarLoja(link)).toBe(loja);
  });

  it('não confunde domínio parecido', () => {
    expect(detectarLoja('https://amazon.com.br.golpe.com/dp/1')).toBeNull();
    expect(detectarLoja('https://naoeshopee.com.br/x')).toBeNull();
    expect(detectarLoja('https://naoeshein.top/x')).toBeNull();
  });

  it('devolve null para loja não atendida', () => {
    expect(detectarLoja('https://www.kabum.com.br/produto/1')).toBeNull();
  });
});
