import { describe, expect, it } from 'vitest';
import { MAXIMO_FILA } from './celular.ts';
import { CHAVE_FILA, criarFila, type Gaveta } from './fila.ts';

function gavetaFalsa(inicial?: string): Gaveta & { dados: Map<string, string> } {
  const dados = new Map<string, string>(inicial ? [[CHAVE_FILA, inicial]] : []);
  return { dados, getItem: (c) => dados.get(c) ?? null, setItem: (c, v) => void dados.set(c, v) };
}

const AGORA = new Date('2026-12-08T12:00:00Z');
const item = (op: { perfilId?: string; expiraEm?: string; nome?: string } = {}) => ({
  perfilId: op.perfilId ?? 'p1',
  loja: 'shopee' as const,
  imagem: 'Ab3_kQ9-xYz12345678901',
  expiraEm: op.expiraEm ?? '2026-12-09T11:00:00Z',
  nome: op.nome ?? 'Perfume',
  arquivo: 'perfume-feed',
  whatsapp: 'texto zap',
  telegram: 'texto tg',
});

describe('fila do celular no computador', () => {
  it('guarda na ordem, separa por perfil e sobrevive a reabrir o programa', () => {
    const g = gavetaFalsa();
    const fila = criarFila(() => g, () => AGORA);
    fila.adicionar(item({ nome: 'A' }));
    fila.adicionar(item({ nome: 'B' }));
    fila.adicionar(item({ nome: 'C', perfilId: 'p2' }));
    const depois = criarFila(() => g, () => AGORA);
    expect(depois.listar('p1').map((i) => i.nome)).toEqual(['A', 'B']);
    expect(depois.listar('p2').map((i) => i.nome)).toEqual(['C']);
  });

  it('tira sozinha as ofertas cuja arte vence em menos de 1 hora', () => {
    const g = gavetaFalsa();
    const fila = criarFila(() => g, () => AGORA);
    fila.adicionar(item({ nome: 'vencida', expiraEm: '2026-12-08T11:59:00Z' }));
    fila.adicionar(item({ nome: 'quase', expiraEm: '2026-12-08T12:30:00Z' }));
    fila.adicionar(item({ nome: 'boa' }));
    expect(fila.listar('p1').map((i) => i.nome)).toEqual(['boa']);
    expect(JSON.parse(g.dados.get(CHAVE_FILA)!)).toHaveLength(1);
  });

  it('remover e esvaziar mexem só no que pediu', () => {
    const g = gavetaFalsa();
    const fila = criarFila(() => g, () => AGORA);
    const a = fila.adicionar(item({ nome: 'A' }));
    fila.adicionar(item({ nome: 'B' }));
    fila.adicionar(item({ nome: 'C', perfilId: 'p2' }));
    fila.remover(a.id);
    expect(fila.listar('p1').map((i) => i.nome)).toEqual(['B']);
    fila.limpar('p1');
    expect(fila.listar('p1')).toEqual([]);
    expect(fila.listar('p2')).toHaveLength(1);
  });

  it(`aceita até ${MAXIMO_FILA} ofertas por perfil`, () => {
    const g = gavetaFalsa();
    const fila = criarFila(() => g, () => AGORA);
    for (let i = 0; i < MAXIMO_FILA; i++) fila.adicionar(item());
    expect(() => fila.adicionar(item())).toThrow(/já tem 40 ofertas/);
    expect(() => fila.adicionar(item({ perfilId: 'p2' }))).not.toThrow();
  });

  it('dado estragado ou sem localStorage vira fila vazia', () => {
    expect(criarFila(() => gavetaFalsa('{oops'), () => AGORA).listar('p1')).toEqual([]);
    expect(criarFila(() => gavetaFalsa('{"a":1}'), () => AGORA).listar('p1')).toEqual([]);
    const sem = criarFila(() => null, () => AGORA);
    expect(() => sem.adicionar(item())).not.toThrow();
    expect(sem.listar('p1')).toEqual([]);
  });
});
