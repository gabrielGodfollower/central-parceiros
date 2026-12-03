import { describe, expect, it, vi } from 'vitest';
import { LOTE_FILA, lerSlug, VERSAO } from '../src/redirecionador.ts';
import { guardarPendente } from '../src/armazem.ts';
import { montar, UA } from './apoio.ts';

vi.spyOn(console, 'error').mockImplementation(() => {});

describe('rotas básicas', () => {
  it('saúde responde a versão e se está configurado, sem chamar o banco', async () => {
    const { chamar, banco } = montar();
    const r = await chamar('/saude');
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toContain('no-store');
    expect(await r.json()).toEqual({ ok: true, servico: 'redirecionador', versao: VERSAO, configurado: true });
    expect(banco.chamadas).toHaveLength(0);
  });

  it('saúde avisa quando falta configuração (sem revelar valores)', async () => {
    const t = montar();
    t.env.CHAVE_REDIRECIONADOR = '';
    const r = await t.worker.fetch(new Request('https://l.x/saude'), t.env, t.ctx);
    const corpo = await r.json();
    expect(corpo).toMatchObject({ configurado: false });
    expect(JSON.stringify(corpo)).not.toContain('sb_publishable');
  });

  it('recusa POST', async () => {
    const r = await montar().chamar('/abc12', { metodo: 'POST' });
    expect(r.status).toBe(405);
    expect(r.headers.get('allow')).toBe('GET, HEAD');
  });

  it.each(['/', '/favicon.ico', '/wp-login.php', '/ab', '/-abc', '/a/b/c', '/%E0%A4%A', `/${'a'.repeat(42)}`])(
    'caminho que não é link (%s) dá 404 sem consultar o banco',
    async (caminho) => {
      const { chamar, banco, kv } = montar();
      const r = await chamar(caminho);
      expect(r.status).toBe(404);
      expect(r.headers.get('content-type')).toContain('text/html');
      expect(await r.text()).toContain('Link não encontrado');
      expect(banco.chamadas).toHaveLength(0);
      expect(kv.operacoes).toHaveLength(0);
    },
  );

  it('normaliza maiúsculas e barra no fim', () => {
    expect(lerSlug('/F7K2-ST/')).toBe('f7k2-st');
    expect(lerSlug('/saude')).toBeNull();
  });
});

describe('primeiro clique (sem cópia no KV)', () => {
  it('registra no banco, redireciona e guarda a cópia', async () => {
    const { chamar, banco, kv } = montar();
    banco.links({ 'f7k2-st': 'https://s.shopee.com.br/abc?x=1' });
    const r = await chamar('/f7k2-st', {
      headers: { 'user-agent': UA.instagram, referer: 'https://l.instagram.com/?u=segredo' },
      pais: 'BR',
    });

    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('https://s.shopee.com.br/abc?x=1');
    expect(r.headers.get('cache-control')).toContain('no-store');
    expect(r.headers.get('x-robots-tag')).toContain('noindex');

    expect(banco.chamadas).toHaveLength(1);
    const c = banco.chamadas[0]!;
    expect(c.url).toBe('https://projeto.supabase.co/rest/v1/rpc/registrar_clique');
    expect(c.corpo).toEqual({
      p_chave: 'segredo-de-teste-com-mais-de-32-caracteres',
      p_slug: 'f7k2-st',
      p_evento: '00000000-0000-4000-8000-000000000001',
      p_tipo: 'valido',
      p_ocorrido_em: '2026-12-03T22:00:00.000Z',
      p_pais: 'BR',
      p_aparelho: 'celular',
      p_origem: 'l.instagram.com',
    });
    expect(kv.dados.get('L:f7k2-st')?.valor).toBe(JSON.stringify({ u: 'https://s.shopee.com.br/abc?x=1', a: true }));
  });

  it('manda a chave pública só no apikey e o segredo só no corpo (nunca na URL)', async () => {
    const { chamar, banco } = montar();
    banco.links({ 'f7k2-st': 'https://loja.com/p' });
    await chamar('/f7k2-st');
    const { url, init } = banco.chamadas[0]!;
    const h = new Headers(init.headers);
    expect(h.get('apikey')).toBe('sb_publishable_teste');
    expect(h.get('authorization')).toBeNull();
    expect(url).not.toContain('segredo');
    expect(init.method).toBe('POST');
  });

  it('código que não existe: 404 e nada gravado no KV', async () => {
    const { chamar, banco, kv } = montar();
    banco.links({});
    const r = await chamar('/nao-existe');
    expect(r.status).toBe(404);
    expect(kv.escritas()).toHaveLength(0);
  });

  it('link desativado: página "oferta acabou" (410) e cópia marcada como inativa', async () => {
    const { chamar, banco, kv } = montar();
    banco.links({ 'velho-tg': null });
    const r = await chamar('/velho-tg');
    expect(r.status).toBe(410);
    expect(await r.text()).toContain('Essa oferta acabou');
    expect(r.headers.get('location')).toBeNull();
    expect(kv.dados.get('L:velho-tg')?.valor).toBe(JSON.stringify({ u: null, a: false }));
  });

  it('banco fora e sem cópia: página "tente de novo" (503), sem fila', async () => {
    const { chamar, banco, kv } = montar();
    banco.resposta = () => 'cair';
    const r = await chamar('/f7k2-st');
    expect(r.status).toBe(503);
    expect(r.headers.get('retry-after')).toBe('30');
    expect(kv.escritas()).toHaveLength(0);
  });

  it('segredo errado (401/403): 503 e aviso no log, sem fila', async () => {
    const { chamar, banco, kv } = montar();
    banco.resposta = () => new Response('{"code":"28000"}', { status: 403 });
    const erro = vi.mocked(console.error);
    erro.mockClear();
    const r = await chamar('/f7k2-st');
    expect(r.status).toBe(503);
    expect(kv.escritas()).toHaveLength(0);
    expect(erro).toHaveBeenCalledWith(expect.stringContaining('HTTP 403'));
    expect(String(erro.mock.calls[0])).not.toContain('segredo');
  });

  it('destino estranho no banco (ex.: javascript:) não é seguido', async () => {
    const { chamar, banco } = montar();
    banco.links({ 'f7k2-st': 'javascript:alert(1)' });
    const r = await chamar('/f7k2-st');
    expect(r.status).toBe(503);
    expect(r.headers.get('location')).toBeNull();
  });

  it('destino com acento sai codificado no Location', async () => {
    const { chamar, banco } = montar();
    banco.links({ 'f7k2-st': 'https://loja.com/fone-sem-fio-promoção' });
    const r = await chamar('/f7k2-st');
    expect(r.headers.get('location')).toBe('https://loja.com/fone-sem-fio-promo%C3%A7%C3%A3o');
  });
});

describe('com cópia no KV', () => {
  it('redireciona pela cópia e registra o clique em segundo plano, sem regravar o KV', async () => {
    const { chamar, banco, kv } = montar();
    banco.links({ 'f7k2-st': 'https://loja.com/p' });
    await chamar('/f7k2-st');
    kv.operacoes = [];

    const r = await chamar('/f7k2-st');
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('https://loja.com/p');
    expect(banco.chamadas).toHaveLength(2);
    expect(kv.escritas()).toHaveLength(0);
  });

  it('se o destino mudou no banco, a cópia é corrigida para os próximos cliques', async () => {
    const { chamar, banco, kv } = montar();
    banco.links({ 'f7k2-st': 'https://loja.com/antigo' });
    await chamar('/f7k2-st');
    banco.links({ 'f7k2-st': null }); // desativado no programa
    const r1 = await chamar('/f7k2-st');
    expect(r1.status).toBe(302); // ainda pela cópia
    const r2 = await chamar('/f7k2-st');
    expect(r2.status).toBe(410);
    expect(kv.dados.get('L:f7k2-st')?.valor).toBe(JSON.stringify({ u: null, a: false }));
  });

  it('link apagado no banco: a cópia é removida', async () => {
    const { chamar, banco, kv } = montar();
    banco.links({ 'f7k2-st': 'https://loja.com/p' });
    await chamar('/f7k2-st');
    banco.links({});
    await chamar('/f7k2-st');
    expect(kv.dados.has('L:f7k2-st')).toBe(false);
    expect((await chamar('/f7k2-st')).status).toBe(404);
  });

  it('banco fora: o link continua funcionando e o clique vai para a fila', async () => {
    const { chamar, banco, kv } = montar();
    banco.links({ 'f7k2-st': 'https://loja.com/p' });
    await chamar('/f7k2-st');
    banco.resposta = () => new Response('erro', { status: 503 });

    const r = await chamar('/f7k2-st', { headers: { 'user-agent': UA.windows }, pais: 'PT' });
    expect(r.status).toBe(302);
    const pendente = kv.dados.get('P:00000000-0000-4000-8000-000000000002');
    expect(pendente?.expirationTtl).toBe(7 * 24 * 60 * 60);
    expect(pendente?.metadata).toEqual({
      evento: '00000000-0000-4000-8000-000000000002',
      slug: 'f7k2-st',
      tipo: 'valido',
      ocorrido_em: '2026-12-03T22:00:00.000Z',
      pais: 'PT',
      aparelho: 'computador',
      origem: null,
    });
  });

  it('banco fora com link desativado na cópia: não entra na fila (ninguém chegou na loja)', async () => {
    const { chamar, banco, kv } = montar();
    banco.links({ 'velho-tg': null });
    await chamar('/velho-tg');
    banco.resposta = () => 'cair';
    const r = await chamar('/velho-tg');
    expect(r.status).toBe(410);
    expect([...kv.dados.keys()].filter((k) => k.startsWith('P:'))).toHaveLength(0);
  });

  it('KV fora: segue pelo banco', async () => {
    const { chamar, banco, kv } = montar();
    banco.links({ 'f7k2-st': 'https://loja.com/p' });
    kv.falhar = true;
    const r = await chamar('/f7k2-st');
    expect(r.status).toBe(302);
  });

  it('HEAD responde sem corpo', async () => {
    const { chamar, banco } = montar();
    banco.links({ 'velho-tg': null });
    const r = await chamar('/velho-tg', { metodo: 'HEAD' });
    expect(r.status).toBe(410);
    expect(await r.text()).toBe('');
  });
});

describe('fila de cliques pendentes (agendamento)', () => {
  async function comPendentes(qtd: number) {
    const t = montar();
    for (let i = 1; i <= qtd; i++) {
      await guardarPendente(t.kv, {
        evento: `evento-${i}`,
        slug: 'f7k2-st',
        tipo: 'valido',
        ocorrido_em: '2026-12-03T21:00:00.000Z',
        pais: 'BR',
        aparelho: 'celular',
        origem: null,
      });
    }
    return t;
  }

  it('envia tudo com o mesmo ID de evento (o banco não conta duas vezes) e limpa a fila', async () => {
    const t = await comPendentes(3);
    t.banco.links({ 'f7k2-st': 'https://loja.com/p' });
    const r = await t.worker.esvaziarFila(t.env);
    expect(r).toEqual({ enviados: 3, descartados: 0, parou: null });
    expect(t.banco.chamadas.map((c) => c.corpo.p_evento)).toEqual(['evento-1', 'evento-2', 'evento-3']);
    expect(t.banco.chamadas[0]!.corpo.p_ocorrido_em).toBe('2026-12-03T21:00:00.000Z');
    expect(t.kv.dados.size).toBe(0);
  });

  it('banco ainda fora: para no primeiro erro e mantém a fila', async () => {
    const t = await comPendentes(3);
    t.banco.resposta = () => 'cair';
    const r = await t.worker.esvaziarFila(t.env);
    expect(r.enviados).toBe(0);
    expect(r.parou).toContain('rede');
    expect(t.banco.chamadas).toHaveLength(1);
    expect(t.kv.dados.size).toBe(3);
  });

  it(`envia no máximo ${LOTE_FILA} por vez (limite de subrequisições do plano grátis)`, async () => {
    const t = await comPendentes(LOTE_FILA + 5);
    t.banco.links({ 'f7k2-st': 'https://loja.com/p' });
    const r = await t.worker.esvaziarFila(t.env);
    expect(r.enviados).toBe(LOTE_FILA);
    expect(t.kv.dados.size).toBe(5);
  });

  it('descarta pendente corrompido sem chamar o banco', async () => {
    const t = montar();
    await t.kv.put('P:lixo', '', { metadata: { slug: '../../x' } });
    const r = await t.worker.esvaziarFila(t.env);
    expect(r).toEqual({ enviados: 0, descartados: 1, parou: null });
    expect(t.banco.chamadas).toHaveLength(0);
  });

  it('o agendamento usa waitUntil', async () => {
    const t = await comPendentes(1);
    t.banco.links({ 'f7k2-st': 'https://loja.com/p' });
    const promessas: Promise<unknown>[] = [];
    t.worker.scheduled({}, t.env, { waitUntil: (p) => promessas.push(p) });
    await Promise.all(promessas);
    expect(t.kv.dados.size).toBe(0);
  });

  it('o maior clique possível cabe no limite de 1 KB de metadados do KV', async () => {
    const t = montar();
    await expect(
      guardarPendente(t.kv, {
        evento: '00000000-0000-4000-8000-000000000001',
        slug: 'a'.repeat(41),
        tipo: 'valido',
        ocorrido_em: '2026-12-03T21:00:00.000Z',
        pais: 'BR',
        aparelho: 'computador',
        origem: 'x'.repeat(120),
      }),
    ).resolves.toBeUndefined();
  });
});

describe('ponto de entrada', () => {
  it('index.ts só exporta o default (o runtime da Cloudflare recusa outros exports que não sejam handlers)', async () => {
    const mod = await import('../src/index.ts');
    expect(Object.keys(mod)).toEqual(['default']);
    expect(typeof mod.default.fetch).toBe('function');
    expect(typeof mod.default.scheduled).toBe('function');
  });
});
