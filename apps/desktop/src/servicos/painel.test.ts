import { describe, expect, it } from 'vitest';
import { DADOS_VAZIOS, dataCurta, diaCurto, diaLocal, diasDoPeriodo, montarPainel, reais, type DadosPerfil } from './painel.ts';

// 15h de Brasília em 03/12.
const AGORA = new Date('2026-12-03T18:00:00Z');

function dados(): DadosPerfil {
  return {
    ofertas: [
      { id: 'o1', nome: 'Fone', loja: 'mercadolivre', preco: 189.9, precoAnterior: 299, cupom: null, criadoEm: '2026-12-03T12:00:00Z' },
      { id: 'o2', nome: 'Air fryer', loja: 'amazon', preco: 279.9, precoAnterior: null, cupom: null, criadoEm: '2026-11-20T12:00:00Z' },
    ],
    links: [
      { id: 'l1', ofertaId: 'o1', canal: 'whatsapp', modo: 'redirecionado', slug: 'abcde-wa', urlAfiliada: '', criadoEm: '2026-12-03T12:00:00Z' },
      { id: 'l2', ofertaId: 'o1', canal: 'stories', modo: 'redirecionado', slug: 'fghjk-st', urlAfiliada: '', criadoEm: '2026-12-03T12:00:00Z' },
      { id: 'l3', ofertaId: 'o2', canal: 'telegram', modo: 'direto', slug: null, urlAfiliada: '', criadoEm: '2026-11-20T12:00:00Z' },
    ],
    destinos: [
      { id: 'd1', tipo: 'whatsapp', nome: 'Grupo 1', ativo: true },
      { id: 'd2', tipo: 'stories', nome: 'Stories do Instagram', ativo: true },
      { id: 'd3', tipo: 'telegram', nome: 'Canal antigo', ativo: false },
    ],
    publicacoes: [
      { id: 'p1', ofertaId: 'o1', destinoId: 'd1', linkId: 'l1', canal: 'whatsapp', situacao: 'envio_confirmado', publicadoEm: '2026-12-03T13:00:00Z', criadoEm: '2026-12-03T13:00:00Z', erro: null },
      { id: 'p2', ofertaId: 'o1', destinoId: 'd2', linkId: 'l2', canal: 'stories', situacao: 'texto_copiado', publicadoEm: null, criadoEm: '2026-12-03T14:00:00Z', erro: null },
      { id: 'p3', ofertaId: 'o2', destinoId: 'sumiu', linkId: 'l3', canal: 'telegram', situacao: 'publicado', publicadoEm: '2026-11-20T13:00:00Z', criadoEm: '2026-11-20T13:00:00Z', erro: null },
    ],
    cliques: [
      { linkId: 'l1', ocorridoEm: '2026-12-03T13:30:00Z' },
      { linkId: 'l1', ocorridoEm: '2026-12-03T14:00:00Z' },
      { linkId: 'l2', ocorridoEm: '2026-12-03T15:00:00Z' },
      // 23h30 de 02/12 em Brasília (já é 03/12 em UTC): conta no dia anterior.
      { linkId: 'l2', ocorridoEm: '2026-12-03T02:30:00Z' },
      // Link que não é deste perfil: não entra em nada.
      { linkId: 'outro', ocorridoEm: '2026-12-03T15:00:00Z' },
    ],
  };
}

describe('dias no horário de Brasília', () => {
  it('diaLocal usa o fuso de Brasília, não o UTC', () => {
    expect(diaLocal('2026-12-03T02:30:00Z')).toBe('2026-12-02');
    expect(diaLocal('2026-12-03T03:00:00Z')).toBe('2026-12-03');
  });

  it('diasDoPeriodo termina hoje, do mais antigo para o mais novo', () => {
    expect(diasDoPeriodo(1, AGORA)).toEqual(['2026-12-03']);
    const semana = diasDoPeriodo(7, AGORA);
    expect(semana).toHaveLength(7);
    expect(semana[0]).toBe('2026-11-27');
    expect(semana.at(-1)).toBe('2026-12-03');
  });
});

describe('montarPainel', () => {
  it('"Hoje" conta só os cliques do dia de Brasília; o total da oferta conta todos', () => {
    const p = montarPainel(dados(), 1, AGORA);
    expect(p.resumo.cliques).toBe(3);
    expect(p.porDia).toEqual([{ dia: '2026-12-03', cliques: 3 }]);
    const fone = p.ofertas.find((o) => o.id === 'o1')!;
    expect(fone.cliques).toBe(4);
    expect(fone.cliquesPeriodo).toBe(3);
  });

  it('separa os cliques por canal, sempre na mesma ordem', () => {
    const p = montarPainel(dados(), 7, AGORA);
    expect(p.porCanal).toEqual([
      { canal: 'stories', cliques: 2 },
      { canal: 'whatsapp', cliques: 2 },
      { canal: 'telegram', cliques: 0 },
    ]);
    expect(p.porDia.find((d) => d.dia === '2026-12-02')?.cliques).toBe(1);
  });

  it('resumo: publicação só conta quando saiu, e canal só quando está ativo', () => {
    const p = montarPainel(dados(), 30, AGORA);
    expect(p.resumo).toEqual({ ofertas: 2, cliques: 4, publicacoes: 2, canais: 2 });
    expect(montarPainel(dados(), 1, AGORA).resumo).toEqual({ ofertas: 1, cliques: 3, publicacoes: 1, canais: 2 });
  });

  it('ofertas: canais em ordem, medição própria só com link curto, mais nova primeiro', () => {
    const p = montarPainel(dados(), 30, AGORA);
    expect(p.ofertas.map((o) => o.id)).toEqual(['o1', 'o2']);
    expect(p.ofertas[0]).toMatchObject({ canais: ['stories', 'whatsapp'], medicaoPropria: true, publicacoes: 1, ultimaPublicacao: '2026-12-03T13:00:00Z' });
    expect(p.ofertas[1]).toMatchObject({ canais: ['telegram'], medicaoPropria: false, cliques: 0, publicacoes: 1 });
  });

  it('publicações: nome do destino e da oferta, cliques do link, mais recente primeiro', () => {
    const p = montarPainel(dados(), 30, AGORA);
    expect(p.publicacoes.map((x) => x.id)).toEqual(['p2', 'p1', 'p3']);
    expect(p.publicacoes[1]).toMatchObject({ destino: 'Grupo 1', oferta: 'Fone', slug: 'abcde-wa', cliquesDoLink: 2 });
    expect(p.publicacoes[2]).toMatchObject({ destino: '—', slug: null, cliquesDoLink: 0 });
  });

  it('sem dados, tudo zero (nada inventado)', () => {
    const p = montarPainel(DADOS_VAZIOS, 7, AGORA);
    expect(p.resumo).toEqual({ ofertas: 0, cliques: 0, publicacoes: 0, canais: 0 });
    expect(p.porDia).toHaveLength(7);
    expect(p.porDia.every((d) => d.cliques === 0)).toBe(true);
  });
});

describe('formatos', () => {
  it('dinheiro, data e dia em português', () => {
    expect(reais(189.9).replace(/\s/g, ' ')).toBe('R$ 189,90');
    expect(reais(null)).toBe('—');
    expect(dataCurta('2026-12-03T17:05:00Z')).toBe('03/12 14:05');
    expect(dataCurta(null)).toBe('—');
    expect(diaCurto('2026-12-03')).toBe('03/12');
  });
});
