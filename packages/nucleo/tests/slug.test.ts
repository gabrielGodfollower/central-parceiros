import { REGRA_SLUG } from '@central/contratos';
import { describe, expect, it } from 'vitest';
import { ALFABETO_SLUG, ehEncurtador, gerarSlug, linkCurto, slugValido } from '../src/index.ts';

/** Sorteio de mentira: devolve os bytes da lista, em ordem, repetindo. */
function sorteioFixo(bytes: number[]) {
  let i = 0;
  return (n: number) => Uint8Array.from({ length: n }, () => bytes[i++ % bytes.length] ?? 0);
}

describe('gerarSlug', () => {
  it('5 letras/números + o canal, dentro da regra do banco', () => {
    for (const canal of ['stories', 'whatsapp', 'telegram'] as const) {
      const slug = gerarSlug(canal);
      expect(slug).toMatch(/^[a-z2-9]{5}-(st|wa|tg)$/);
      expect(REGRA_SLUG.test(slug)).toBe(true);
    }
    expect(gerarSlug('stories', sorteioFixo([0, 1, 2, 3, 4]))).toBe('abcde-st');
    expect(gerarSlug('telegram', sorteioFixo([30]))).toBe('99999-tg');
  });

  it('nunca usa letras que confundem (i, l, o, 0, 1)', () => {
    expect(ALFABETO_SLUG).not.toMatch(/[ilo01]/);
    const muitos = Array.from({ length: 300 }, () => gerarSlug('whatsapp').slice(0, 5)).join('');
    expect(muitos).not.toMatch(/[ilo01]/);
  });

  it('descarta bytes que deixariam o sorteio torto', () => {
    // 248 a 255 são descartados (256 não é múltiplo de 31); 31 vira "a" de novo.
    expect(gerarSlug('stories', sorteioFixo([255, 250, 248, 31, 32]))).toBe('ababa-st');
  });

  it('desiste em vez de travar se o sorteio só der bytes descartados', () => {
    expect(() => gerarSlug('stories', sorteioFixo([255]))).toThrow();
  });

  it('não aceita código reservado', () => {
    expect(slugValido('saude')).toBe(false);
    expect(slugValido('abcde-st')).toBe(true);
    expect(slugValido('-abc')).toBe(false);
  });
});

describe('linkCurto e encurtadores', () => {
  it('junta endereço e código sem barra dobrada', () => {
    expect(linkCurto('https://x.workers.dev/', 'abcde-st')).toBe('https://x.workers.dev/abcde-st');
    expect(linkCurto('https://x.workers.dev', 'abcde-st')).toBe('https://x.workers.dev/abcde-st');
  });

  it.each([
    ['https://amzn.to/3abc', true],
    ['meli.la/xyz', true],
    ['https://s.shopee.com.br/AbC', true],
    ['https://divulgador.magalu.com/abc', true],
    ['https://www.amazon.com.br/dp/B0TESTE123', false],
    ['https://amzn.to.golpe.com/x', false],
    ['oi', false],
  ])('%s é encurtador? %s', (link, esperado) => {
    expect(ehEncurtador(link)).toBe(esperado);
  });
});
