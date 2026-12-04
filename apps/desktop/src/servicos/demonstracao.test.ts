import { slugValido } from '@central/nucleo';
import { describe, expect, it } from 'vitest';
import type { Ponte } from './afiliados.ts';
import { autenticacaoDemo, bancoDemo, celularDemo, dadosDeExemplo, perfilDemo, ponteDemo } from './demonstracao.ts';
import { montarPainel } from './painel.ts';

const AGORA = new Date('2026-12-03T18:00:00Z');

describe('dados de exemplo', () => {
  it('são sempre os mesmos (a apresentação não muda de uma vez para outra)', () => {
    expect(dadosDeExemplo(AGORA)).toEqual(dadosDeExemplo(AGORA));
  });

  it('respeitam as regras do banco: destino e link do mesmo canal da publicação', () => {
    const d = dadosDeExemplo(AGORA);
    const destinos = new Map(d.destinos.map((x) => [x.id, x]));
    const links = new Map(d.links.map((x) => [x.id, x]));
    expect(d.publicacoes.length).toBeGreaterThan(0);
    for (const p of d.publicacoes) {
      expect(destinos.get(p.destinoId)?.tipo).toBe(p.canal);
      expect(links.get(p.linkId)?.canal).toBe(p.canal);
      expect(links.get(p.linkId)?.ofertaId).toBe(p.ofertaId);
    }
  });

  it('links curtos no formato de verdade; Amazon, Mercado Livre e Shopee são link direto e não têm clique medido', () => {
    const d = dadosDeExemplo(AGORA);
    const diretas = new Set(d.ofertas.filter((o) => o.loja === 'amazon' || o.loja === 'mercadolivre' || o.loja === 'shopee').map((o) => o.id));
    expect(diretas.size).toBeGreaterThan(1);
    for (const l of d.links) {
      if (diretas.has(l.ofertaId)) expect(l).toMatchObject({ modo: 'direto', slug: null });
      else expect(slugValido(l.slug ?? '')).toBe(true);
    }
    const diretos = new Set(d.links.filter((l) => l.modo === 'direto').map((l) => l.id));
    expect(d.cliques.some((c) => diretos.has(c.linkId))).toBe(false);
  });

  it('nenhum clique no futuro e números que aparecem no painel', () => {
    const d = dadosDeExemplo(AGORA);
    expect(d.cliques.every((c) => new Date(c.ocorridoEm) <= AGORA)).toBe(true);
    const p = montarPainel(d, 7, AGORA);
    expect(p.resumo.cliques).toBeGreaterThan(50);
    expect(p.resumo.publicacoes).toBeGreaterThan(0);
    expect(p.resumo.canais).toBe(4);
    expect(p.porCanal.every((c) => c.cliques > 0)).toBe(true);
  });
});

describe('banco da demonstração', () => {
  const perfil = perfilDemo('');

  it('o que é criado na apresentação aparece nos números', async () => {
    const banco = bancoDemo(() => AGORA);
    const ofertaId = await banco.criarOferta(perfil, { loja: 'shopee', nome: 'Caneca', urlProduto: 'https://shopee.com.br/x', preco: 30, precoAnterior: null, cupom: null });
    const link = await banco.criarLink(perfil, { ofertaId, canal: 'whatsapp', modo: 'redirecionado', urlAfiliada: 'https://s.shopee.com.br/x', idLoja: null, slug: 'zzzzz-wa' });
    if (link === 'slug-repetido') throw new Error('não devia repetir');
    const grupo = await banco.criarDestino(perfil, 'whatsapp', '  Grupo novo  ');
    expect(grupo.nome).toBe('Grupo novo');
    await banco.registrarPublicacoes(perfil, { ofertaId, linkId: link.id, canal: 'whatsapp', destinoIds: [grupo.id], texto: 'oi', preco: 30, cupom: null });
    const d = await banco.carregarDados(perfil.id, new Date(AGORA.getTime() - 30 * 86_400_000));
    expect(d.ofertas.some((o) => o.id === ofertaId)).toBe(true);
    expect(d.publicacoes.find((p) => p.linkId === link.id)).toMatchObject({ destinoId: grupo.id, situacao: 'envio_confirmado' });
  });

  it('código repetido é recusado como no banco de verdade', async () => {
    const banco = bancoDemo(() => AGORA);
    const existente = dadosDeExemplo(AGORA).links.find((l) => l.slug)!;
    expect(await banco.criarLink(perfil, { ofertaId: existente.ofertaId, canal: existente.canal, modo: 'redirecionado', urlAfiliada: '', idLoja: null, slug: existente.slug })).toBe('slug-repetido');
  });

  it('remover um grupo só desativa (as publicações antigas continuam com o nome)', async () => {
    const banco = bancoDemo(() => AGORA);
    await banco.desativarDestino(perfil, 'destino-wa-2');
    const destinos = await banco.listarDestinos(perfil.id);
    expect(destinos.find((d) => d.id === 'destino-wa-2')?.ativo).toBe(false);
  });

  it('cada leitura é uma cópia: a tela não altera os dados por engano', async () => {
    const banco = bancoDemo(() => AGORA);
    const a = await banco.listarDestinos(perfil.id);
    a[0]!.nome = 'mexido';
    expect((await banco.listarDestinos(perfil.id))[0]!.nome).not.toBe('mexido');
  });
});

describe('o que fica desligado na demonstração', () => {
  const real: Ponte = {
    disponivel: true,
    abrirEncurtado: async (u) => u,
    lerPagina: async () => '',
    baixarFoto: async () => new Blob(),
    shopeeLinkCurto: async () => 'https://s.shopee.com.br/real',
    segredoExiste: async () => true,
    gravarSegredo: async () => {},
    apagarSegredo: async () => {},
    salvarArte: async (nome) => ({ caminho: `C:\\${nome}.png`, arquivo: `${nome}.png` }),
    mostrarArte: async () => {},
    telegramGravarToken: async () => {},
    telegramTokenExiste: async () => true,
    telegramApagarToken: async () => {},
    telegramConferir: async (_p, canal) => ({ canal, status: { bot: '@b', canal: 'C', canalPublico: null, administrador: true, podePublicar: true } }),
    telegramPublicar: async () => ({ resultado: 'publicado', mensagem: 1, endereco: null }),
  };

  it('API da Shopee, senhas e celular avisam em português; salvar a arte é o de verdade', async () => {
    const ponte = ponteDemo(real);
    await expect(ponte.shopeeLinkCurto('p', 'a', 'u', [])).rejects.toThrow(/Na demonstração isso fica desligado/);
    await expect(ponte.gravarSegredo('shopee', 'p', 'x')).rejects.toThrow(/Na demonstração/);
    expect(await ponte.segredoExiste('shopee', 'p')).toBe(false);
    expect(await ponte.salvarArte('story', new Uint8Array())).toEqual({ caminho: 'C:\\story.png', arquivo: 'story.png' });
    await expect(celularDemo.enviar({ png: new Uint8Array(), link: 'x', nome: 'y' })).rejects.toThrow(/Salvar story em PNG/);
    // Bot do Telegram: nada de envio simulado.
    expect(await ponte.telegramTokenExiste('p')).toBe(false);
    await expect(ponte.telegramGravarToken('p', 't')).rejects.toThrow(/Na demonstração/);
    await expect(ponte.telegramConferir('p', '@canal')).rejects.toThrow(/Na demonstração/);
    await expect(ponte.telegramPublicar('p', '@canal', 'oi', new Uint8Array())).rejects.toThrow(/Na demonstração/);
  });

  it('perfil de exemplo com o nome escolhido para a arte', async () => {
    expect(perfilDemo('  @ana  ').apelido).toBe('@ana');
    expect(perfilDemo('').apelido).toBe('@parceira');
    expect((await autenticacaoDemo('@ana').carregarAcesso()).perfis[0]?.apelido).toBe('@ana');
  });
});
