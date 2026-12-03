import { describe, expect, it } from 'vitest';
import { formatarPreco, lerPreco } from '../src/index.ts';

describe('lerPreco', () => {
  it.each([
    ['189,90', 189.9],
    ['1.299,90', 1299.9],
    ['R$ 49', 49],
    ['r$49,9', 49.9],
    ['49.90', 49.9],
    ['1.299', 1299],
    ['0', 0],
  ])('%s → %s', (texto, valor) => {
    expect(lerPreco(texto)).toEqual({ ok: true, valor });
  });

  it('vazio é "sem preço"', () => {
    expect(lerPreco('  ')).toEqual({ ok: true, valor: null });
  });

  it.each(['abc', '12,345', '1,2,3', '-5', '1.29,90'])('recusa %s', (texto) => {
    expect(lerPreco(texto)).toEqual({ ok: false });
  });

  it('formata em reais', () => {
    expect(formatarPreco(1299.9).replace(/\s/g, ' ')).toBe('R$ 1.299,90');
  });
});
