import { describe, expect, it, vi } from 'vitest';
import { escapar, horarioDeBrasilia, lerRotaCelular, linkDoAdesivoSeguro, SCRIPT_PAGINA } from '../src/celular.ts';
import { montar, PNG_FALSO, PREFIXO_STORAGE } from './apoio.ts';

vi.spyOn(console, 'error').mockImplementation(() => {});

const CODIGO = 'Ab3_kQ9-xYz12345678901';
const LINK_STORIES = 'https://links.exemplo.com/f7k2-st';

describe('rotas do celular', () => {
  it.each([
    ['/c/pagina.js', { tipo: 'script' }],
    [`/c/${CODIGO}`, { tipo: 'pagina', codigo: CODIGO }],
    [`/c/${CODIGO}/`, { tipo: 'pagina', codigo: CODIGO }],
    [`/c/${CODIGO}/story.png`, { tipo: 'imagem', codigo: CODIGO }],
    ['/c', { tipo: 'invalida' }],
    ['/c/', { tipo: 'invalida' }],
    ['/c/curto', { tipo: 'invalida' }],
    [`/c/${CODIGO}x`, { tipo: 'invalida' }],
    [`/c/${CODIGO}/outra.png`, { tipo: 'invalida' }],
    [`/c/${CODIGO.slice(0, 21)}.`, { tipo: 'invalida' }],
  ])('%s', (caminho, esperado) => {
    expect(lerRotaCelular(caminho)).toEqual(esperado);
  });

  it('não pega os links curtos', () => {
    expect(lerRotaCelular('/cafe-st')).toBeNull();
    expect(lerRotaCelular('/f7k2-st')).toBeNull();
  });
});

describe('link do adesivo', () => {
  const origem = 'https://links.exemplo.com';
  it.each([
    [LINK_STORIES, LINK_STORIES],
    ['https://s.shopee.com.br/abc', 'https://s.shopee.com.br/abc'],
    ['https://www.amazon.com.br/dp/B0?tag=x-20', 'https://www.amazon.com.br/dp/B0?tag=x-20'],
    ['https://meli.la/2xYz', 'https://meli.la/2xYz'],
    ['https://shein.top/abc123', 'https://shein.top/abc123'],
  ])('aceita %s', (valor, esperado) => {
    expect(linkDoAdesivoSeguro(valor, origem)).toBe(esperado);
  });

  it.each([
    'javascript:alert(1)',
    'http://shopee.com.br/produto',
    'https://golpe.com/shopee.com.br',
    'https://shopee.com.br.golpe.com/x',
    'https://usuario:senha@shopee.com.br/x',
    'https://links.exemplo.com.golpe.com/f7k2-st',
    'data:text/html,oi',
    '',
    `https://shopee.com.br/${'a'.repeat(2100)}`,
  ])('recusa %s', (valor) => {
    expect(linkDoAdesivoSeguro(valor, origem)).toBeNull();
  });

  it('recusa o que não é texto', () => {
    expect(linkDoAdesivoSeguro(null, origem)).toBeNull();
    expect(linkDoAdesivoSeguro({ href: LINK_STORIES }, origem)).toBeNull();
  });
});

describe('página do story', () => {
  it('mostra o story, o botão de salvar e o link do adesivo', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES, nome: 'fone-bluetooth-story', criadoEm: '2026-12-03T21:00:00Z' });
    const r = await t.chamar(`/c/${CODIGO}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(r.headers.get('cache-control')).toContain('no-store');
    expect(r.headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
    const csp = r.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("img-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    const corpo = await r.text();
    expect(corpo).toContain(`src="/c/${CODIGO}/story.png"`);
    expect(corpo).toContain(`href="/c/${CODIGO}/story.png" download="fone-bluetooth-story.png"`);
    expect(corpo).toContain(`aria-label="Link do adesivo">${LINK_STORIES}</textarea>`);
    expect(corpo).toContain('Copiar link do adesivo');
    expect(corpo).toContain('<script src="/c/pagina.js" defer></script>');
    // Gravado 21:00 UTC de 03/12: vale até 21:00 UTC de 04/12 = 18:00 em Brasília.
    expect(corpo).toContain('Disponível até 04/12, 18:00');
    expect(corpo).not.toMatch(/<script>/);
  });

  it('lê o Storage pelo endereço público, sem chave nenhuma, e não toca no banco nem no KV', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES, nome: 'oferta' });
    await t.chamar(`/c/${CODIGO}`);
    expect(t.banco.leiturasStorage.map((l) => l.url)).toEqual([`${PREFIXO_STORAGE}${CODIGO}.json`]);
    const init = t.banco.leiturasStorage[0]!.init;
    expect(init.headers).toBeUndefined();
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(t.banco.chamadas).toHaveLength(0);
    expect(t.kv.operacoes).toHaveLength(0);
  });

  it('a validade vem da data de gravação do Storage, não do que o programa escreveu', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES, criadoEm: '2026-12-03T21:59:00Z' }, new Date('2026-12-02T21:59:00Z'));
    const r = await t.chamar(`/c/${CODIGO}`);
    expect(r.status).toBe(410);
    expect(await r.text()).toContain('Esse QR code expirou');
  });

  it('ainda abre perto do fim das 24 horas', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES }, new Date('2026-12-02T22:00:30Z'));
    expect((await t.chamar(`/c/${CODIGO}`)).status).toBe(200);
  });

  it('sem data do Storage, vale a data do JSON', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES, criadoEm: '2026-12-03T21:00:00Z' }, null);
    const r = await t.chamar(`/c/${CODIGO}`);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('Disponível até 04/12, 18:00');
    expect((await t.chamar(`/c/${CODIGO}/story.png`)).status).toBe(200);
  });

  it.each([
    ['sem data nenhuma', undefined],
    ['data do JSON vencida', '2026-12-02T21:00:00Z'],
    ['data do JSON no futuro', '2026-12-10T21:00:00Z'],
    ['data do JSON inválida', 'ontem'],
  ])('sem data do Storage e %s: vencido', async (_caso, criadoEm) => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES, criadoEm }, null);
    expect((await t.chamar(`/c/${CODIGO}`)).status).toBe(410);
  });

  it('link do adesivo estranho não aparece (a página mostra só a imagem)', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: 'https://golpe.com/pix', nome: 'oferta' });
    const corpo = await (await t.chamar(`/c/${CODIGO}`)).text();
    expect(corpo).not.toContain('golpe.com');
    expect(corpo).not.toContain('id="copiar"');
    expect(corpo).toContain('O link do adesivo não veio junto');
    expect(corpo).toContain('Salvar imagem');
  });

  it('nome de arquivo estranho vira story.png', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES, nome: '../"><script>alert(1)</script>' });
    const corpo = await (await t.chamar(`/c/${CODIGO}`)).text();
    expect(corpo).toContain('download="story.png"');
    expect(corpo).not.toContain('alert(1)');
  });

  it('JSON quebrado ou grande demais: abre sem o link', async () => {
    const t = montar();
    const quando = new Date('2026-12-03T21:00:00Z');
    t.banco.arquivos.set(`${CODIGO}.json`, { corpo: '{ quebrado', tipo: 'application/json', modificado: quando });
    expect(await (await t.chamar(`/c/${CODIGO}`)).text()).toContain('O link do adesivo não veio junto');
    t.banco.arquivos.set(`${CODIGO}.json`, {
      corpo: JSON.stringify({ link: LINK_STORIES, sobra: 'x'.repeat(5000) }),
      tipo: 'application/json',
      modificado: quando,
    });
    expect(await (await t.chamar(`/c/${CODIGO}`)).text()).not.toContain(LINK_STORIES);
  });

  it('código que não existe dá 404', async () => {
    const r = await montar().chamar(`/c/${CODIGO}`);
    expect(r.status).toBe(404);
    expect(await r.text()).toContain('Story não encontrado');
  });

  it('código com formato errado dá 404 sem consultar o Storage', async () => {
    const t = montar();
    const r = await t.chamar('/c/../../rest/v1/x');
    expect(r.status).toBe(404);
    expect((await t.chamar('/c/curto')).status).toBe(404);
    expect(t.banco.leiturasStorage).toHaveLength(0);
  });

  it.each([500, 503, 'cair'] as const)('Storage fora (%s): pede para tentar de novo', async (falha) => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES });
    t.banco.storage = falha;
    const r = await t.chamar(`/c/${CODIGO}`);
    expect(r.status).toBe(503);
    expect(r.headers.get('retry-after')).toBe('30');
  });

  it('sem endereço do Supabase configurado: 503 sem tentar buscar', async () => {
    const t = montar();
    t.env.SUPABASE_URL = '';
    expect((await t.chamar(`/c/${CODIGO}`)).status).toBe(503);
    expect(t.banco.leiturasStorage).toHaveLength(0);
  });

  it('HEAD responde sem corpo', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES });
    const r = await t.chamar(`/c/${CODIGO}`, { metodo: 'HEAD' });
    expect(r.status).toBe(200);
    expect(r.body).toBeNull();
  });

  it('recusa POST', async () => {
    expect((await montar().chamar(`/c/${CODIGO}`, { metodo: 'POST' })).status).toBe(405);
  });
});

describe('imagem do story', () => {
  it('entrega o PNG pelo próprio endereço', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES });
    const r = await t.chamar(`/c/${CODIGO}/story.png`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('image/png');
    expect(r.headers.get('cache-control')).toBe('private, max-age=3600');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(PNG_FALSO);
    expect(t.banco.leiturasStorage.map((l) => l.url)).toEqual([`${PREFIXO_STORAGE}${CODIGO}.png`]);
  });

  it('vencida dá 410', async () => {
    const t = montar();
    t.banco.story(CODIGO, { link: LINK_STORIES }, new Date('2026-12-01T10:00:00Z'));
    expect((await t.chamar(`/c/${CODIGO}/story.png`)).status).toBe(410);
  });

  it('arquivo que não é PNG não passa', async () => {
    const t = montar();
    t.banco.arquivos.set(`${CODIGO}.png`, { corpo: '<svg/>', tipo: 'image/svg+xml', modificado: new Date('2026-12-03T21:00:00Z') });
    expect((await t.chamar(`/c/${CODIGO}/story.png`)).status).toBe(404);
  });
});

describe('script da página', () => {
  it('é servido como JavaScript do próprio endereço', async () => {
    const t = montar();
    const r = await t.chamar('/c/pagina.js');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(await r.text()).toBe(SCRIPT_PAGINA);
    expect(t.banco.leiturasStorage).toHaveLength(0);
  });

  it('é JavaScript válido e usa compartilhar e área de transferência', () => {
    expect(() => new Function(SCRIPT_PAGINA)).not.toThrow();
    expect(SCRIPT_PAGINA).toContain('navigator.share');
    expect(SCRIPT_PAGINA).toContain('navigator.clipboard.writeText');
  });
});

describe('apoio', () => {
  it('escapa HTML', () => {
    expect(escapar(`<a href="x">'&'</a>`)).toBe('&#60;a href=&#34;x&#34;&#62;&#39;&#38;&#39;&#60;/a&#62;');
  });

  it('horário de Brasília', () => {
    expect(horarioDeBrasilia(new Date('2026-12-04T21:00:00Z'))).toBe('04/12, 18:00');
  });
});

describe('fila do celular', () => {
  const FILA = 'Fila000000000000000001';
  const ITEM = { imagem: CODIGO, nome: 'Perfume <Floral>', arquivo: 'perfume-feed', whatsapp: 'Oferta zap https://meli.la/1', telegram: 'Oferta tg' };
  function guardarFila(t: ReturnType<typeof montar>, dados: unknown, modificado: Date | null = new Date('2026-12-03T21:00:00Z')) {
    t.banco.arquivos.set(`${FILA}.json`, { corpo: typeof dados === 'string' ? dados : JSON.stringify(dados), tipo: 'application/json', modificado });
  }

  it.each([
    ['/f/pagina.js', { tipo: 'script-fila' }],
    [`/f/${FILA}`, { tipo: 'fila', codigo: FILA }],
    [`/f/${FILA}/`, { tipo: 'fila', codigo: FILA }],
    ['/f', { tipo: 'invalida' }],
    ['/f/curto', { tipo: 'invalida' }],
    [`/f/${FILA}/outra`, { tipo: 'invalida' }],
  ])('rota %s', (caminho, esperado) => {
    expect(lerRotaCelular(caminho)).toEqual(esperado);
  });

  it('mostra cada oferta com a arte, os dois textos e os botões', async () => {
    const t = montar();
    guardarFila(t, { tipo: 'fila', criadoEm: '2026-12-03T21:00:00Z', itens: [ITEM, { ...ITEM, nome: 'Conjunto' }] });
    const r = await t.chamar(`/f/${FILA}`);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-security-policy')).toContain("script-src 'self'");
    expect(r.headers.get('cache-control')).toContain('no-store');
    const corpo = await r.text();
    expect(corpo).toContain(`src="/c/${CODIGO}/story.png"`);
    expect(corpo).toContain('1. Perfume &#60;Floral&#62;');
    expect(corpo).toContain('2. Conjunto');
    expect(corpo).toContain('>Oferta zap https://meli.la/1</textarea>');
    expect(corpo).toContain('>Oferta tg</textarea>');
    expect(corpo).toContain('Enviar no WhatsApp');
    expect(corpo).toContain('Enviar no Telegram');
    expect(corpo).toContain('0 de 2 postadas');
    expect(corpo).toContain('<script src="/f/pagina.js" defer></script>');
    expect(corpo).not.toContain('<Floral>');
  });

  it('item estragado some; lista estragada é "não encontrada"', async () => {
    const t = montar();
    guardarFila(t, { tipo: 'fila', criadoEm: 'x', itens: [ITEM, { ...ITEM, imagem: '../x' }, { ...ITEM, whatsapp: 5 }, null] });
    const corpo = await (await t.chamar(`/f/${FILA}`)).text();
    expect(corpo).toContain('0 de 1 postadas');

    for (const ruim of ['{oops', { tipo: 'outro', itens: [ITEM] }, { tipo: 'fila', itens: [] }, { tipo: 'fila', itens: Array.from({ length: 41 }, () => ITEM) }]) {
      const t2 = montar();
      guardarFila(t2, ruim);
      const r = await t2.chamar(`/f/${FILA}`);
      expect(r.status).toBe(404);
      expect(await r.text()).toContain('Fila não encontrada');
    }
  });

  it('vale 24 horas', async () => {
    const t = montar();
    guardarFila(t, { tipo: 'fila', criadoEm: 'x', itens: [ITEM] }, new Date('2026-12-01T21:00:00Z'));
    const r = await t.chamar(`/f/${FILA}`);
    expect(r.status).toBe(410);
    expect(await r.text()).toContain('Essa fila expirou');
  });

  it('fila que não existe', async () => {
    const r = await montar().chamar(`/f/${FILA}`);
    expect(r.status).toBe(404);
  });

  it('script da fila é JavaScript válido e servido como script', async () => {
    const r = await montar().chamar('/f/pagina.js');
    expect(r.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    const codigo = await r.text();
    expect(() => new Function(codigo)).not.toThrow();
  });
});
