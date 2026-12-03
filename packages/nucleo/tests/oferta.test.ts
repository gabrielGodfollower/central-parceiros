import { describe, expect, it } from 'vitest';
import { SELO_PUBLICIDADE, calcularOferta, nomeDeArquivo, textoTelegram, textoWhatsApp } from '../src/index.ts';

const base = { nome: 'Fone  Bluetooth\nXT-500', loja: 'mercadolivre' as const, preco: 189.9, precoAnterior: 299, cupom: 'PARCEIRA10' };
const sp = (s: string | null) => s?.replace(/ /g, ' ') ?? null;

describe('calcularOferta', () => {
  it('preço, cupom e selo saem juntos, com desconto para baixo (36,49% = 36%)', () => {
    const c = calcularOferta(base);
    expect(c.nome).toBe('Fone Bluetooth XT-500');
    expect(sp(c.preco)).toBe('R$ 189,90');
    expect(sp(c.anterior)).toBe('R$ 299,00');
    expect(c.desconto).toBe(36);
    expect(sp(c.linhaPreco)).toBe('R$ 189,90 com o cupom PARCEIRA10');
    expect(c.loja).toBe('Mercado Livre');
  });

  it('conta em centavos: 100 → 70 é 30%, não 29%', () => {
    expect(calcularOferta({ ...base, preco: 70, precoAnterior: 100 }).desconto).toBe(30);
    expect(calcularOferta({ ...base, preco: 0.7, precoAnterior: 1 }).desconto).toBe(30);
    expect(calcularOferta({ ...base, preco: 99.99, precoAnterior: 100 }).desconto).toBeNull(); // menos de 1%
  });

  it('sem preço anterior maior não tem selo nem "de"', () => {
    for (const precoAnterior of [null, 189.9, 150]) {
      const c = calcularOferta({ ...base, precoAnterior });
      expect(c.anterior).toBeNull();
      expect(c.desconto).toBeNull();
    }
  });

  it('sem cupom e sem preço', () => {
    expect(sp(calcularOferta({ ...base, cupom: '  ' }).linhaPreco)).toBe('R$ 189,90');
    expect(calcularOferta({ ...base, preco: null }).linhaPreco).toBe('Com o cupom PARCEIRA10');
    expect(calcularOferta({ ...base, preco: null, cupom: null }).linhaPreco).toBeNull();
  });
});

describe('textos por canal', () => {
  it('Telegram', () => {
    expect(textoTelegram(calcularOferta(base), 'https://x.dev/k7m2p-tg')).toBe(
      [
        '🔥 Fone Bluetooth XT-500',
        '',
        'R$ 189,90 com o cupom PARCEIRA10 (de R$ 299,00, 36% OFF)',
        '',
        '👉 https://x.dev/k7m2p-tg',
        '',
        SELO_PUBLICIDADE,
      ].join('\n'),
    );
  });

  it('WhatsApp com negrito, riscado e itálico do WhatsApp', () => {
    expect(textoWhatsApp(calcularOferta(base), 'https://x.dev/k7m2p-wa')).toBe(
      [
        '🔥 *Fone Bluetooth XT-500*',
        '',
        '*R$ 189,90* com o cupom *PARCEIRA10*',
        '~R$ 299,00~ · 36% OFF',
        '',
        '👉 https://x.dev/k7m2p-wa',
        '',
        '_Publicidade · link de afiliada_',
      ].join('\n'),
    );
  });

  it('nome com * ou _ não quebra o negrito do WhatsApp', () => {
    expect(textoWhatsApp(calcularOferta({ ...base, nome: 'Kit *2* fones_pro' }), null)).toContain('🔥 *Kit 2 fonespro*');
  });

  it('sem link avisa no lugar do link; sem preço não deixa linha vazia sobrando', () => {
    const t = textoWhatsApp(calcularOferta({ ...base, preco: null, cupom: null, precoAnterior: null }), null);
    expect(t).toBe(['🔥 *Fone Bluetooth XT-500*', '', '👉 (gere o link do canal)', '', '_Publicidade · link de afiliada_'].join('\n'));
  });

  it('todo texto leva a identificação de publicidade', () => {
    for (const f of [textoTelegram, textoWhatsApp]) expect(f(calcularOferta(base), null)).toContain(SELO_PUBLICIDADE);
  });
});

describe('nomeDeArquivo', () => {
  it('sem acento, espaço ou símbolo', () => {
    expect(nomeDeArquivo('Fone Bluetooth "XT-500" — Promoção!')).toBe('fone-bluetooth-xt-500-promocao');
    expect(nomeDeArquivo('***')).toBe('oferta');
    expect(nomeDeArquivo('a'.repeat(80)).length).toBe(50);
  });
});
