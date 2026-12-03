import { describe, expect, it } from 'vitest';
import worker, { VERSAO } from '../src/index.ts';

const chamar = (caminho: string, init?: RequestInit) =>
  worker.fetch(new Request(`https://links.exemplo.com${caminho}`, init));

describe('redirecionador (base)', () => {
  it('responde a rota de saúde com a versão', async () => {
    const r = chamar('/saude');
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(await r.json()).toEqual({ ok: true, servico: 'redirecionador', versao: VERSAO });
  });

  it('código desconhecido dá 404 sem cache', () => {
    const r = chamar('/abc12');
    expect(r.status).toBe(404);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });

  it('recusa POST', () => {
    const r = chamar('/abc12', { method: 'POST' });
    expect(r.status).toBe(405);
    expect(r.headers.get('allow')).toBe('GET, HEAD');
  });
});
