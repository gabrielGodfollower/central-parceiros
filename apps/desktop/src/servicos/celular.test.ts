import { describe, expect, it, vi } from 'vitest';
import { caminhoQr } from '../componentes/QrCode.tsx';
import { criarCelular, explicarErroCelular, sortearCodigo, VALIDADE_CELULAR_MS, type PastaStorage } from './celular.ts';

const AGORA = new Date('2026-12-03T21:00:00Z');
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1]);
const CODIGO = 'Ab3_kQ9-xYz12345678901';

function pastaFalsa(op: { falharPng?: unknown; falharJson?: unknown; arquivos?: { name: string; created_at?: string | null }[] } = {}) {
  const enviados: { caminho: string; corpo: Blob; opcoes: unknown }[] = [];
  const pasta = {
    upload: vi.fn(async (caminho: string, corpo: Blob, opcoes: unknown) => {
      enviados.push({ caminho, corpo, opcoes });
      if (caminho.endsWith('.png') && op.falharPng) return { error: op.falharPng as { message: string } };
      if (caminho.endsWith('.json') && op.falharJson) return { error: op.falharJson as { message: string } };
      return { error: null };
    }),
    list: vi.fn(async () => ({ data: op.arquivos ?? [], error: null })),
    remove: vi.fn(async (_caminhos: string[]) => ({ error: null })),
  } satisfies PastaStorage;
  return { pasta, enviados };
}

function montar(op: Parameters<typeof pastaFalsa>[0] = {}) {
  const f = pastaFalsa(op);
  const celular = criarCelular(() => f.pasta, { agora: () => AGORA, sortear: () => CODIGO, endereco: 'https://links.exemplo.com/' });
  return { ...f, celular };
}

// O Blob do jsdom não tem .text()/.arrayBuffer(): lê pelo FileReader.
function ler(b: Blob, como: 'texto'): Promise<string>;
function ler(b: Blob, como: 'bytes'): Promise<Uint8Array>;
function ler(b: Blob, como: 'texto' | 'bytes'): Promise<string | Uint8Array> {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = () => ok(como === 'texto' ? (r.result as string) : new Uint8Array(r.result as ArrayBuffer));
    r.onerror = () => falha(r.error);
    if (como === 'texto') r.readAsText(b);
    else r.readAsArrayBuffer(b);
  });
}

const ENVIO = { png: PNG, link: 'https://links.exemplo.com/f7k2-st', nome: 'fone-bluetooth-story' };

describe('código sorteado', () => {
  it('16 bytes viram 22 caracteres de base64url', () => {
    expect(sortearCodigo(new Uint8Array(16).fill(255))).toBe('_____________________w');
    expect(sortearCodigo(new Uint8Array(16).fill(0xfb))).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(sortearCodigo(new Uint8Array(16).fill(0xfb))).toContain('-');
  });

  it('cada sorteio é diferente e sempre no formato que o banco aceita', () => {
    const codigos = new Set(Array.from({ length: 200 }, () => sortearCodigo()));
    expect(codigos.size).toBe(200);
    for (const c of codigos) expect(c).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });
});

describe('mandar o story para o celular', () => {
  it('sobe o PNG e depois o JSON, sem sobrescrever, e devolve o endereço da página', async () => {
    const { celular, enviados } = montar();
    const r = await celular.enviar(ENVIO);
    expect(r.endereco).toBe(`https://links.exemplo.com/c/${CODIGO}`);
    expect(r.expiraEm.getTime()).toBe(AGORA.getTime() + VALIDADE_CELULAR_MS);
    expect(enviados.map((e) => e.caminho)).toEqual([`${CODIGO}.png`, `${CODIGO}.json`]);
    expect(enviados[0]!.opcoes).toEqual({ contentType: 'image/png', cacheControl: '3600', upsert: false });
    expect(enviados[1]!.opcoes).toEqual({ contentType: 'application/json', cacheControl: '3600', upsert: false });
    expect(await ler(enviados[0]!.corpo, 'bytes')).toEqual(PNG);
    expect(enviados[0]!.corpo.type).toBe('image/png');
    expect(JSON.parse(await ler(enviados[1]!.corpo, 'texto'))).toEqual({
      link: 'https://links.exemplo.com/f7k2-st',
      nome: 'fone-bluetooth-story',
      criadoEm: '2026-12-03T21:00:00.000Z',
    });
  });

  it('nome estranho vira "story"', async () => {
    const { celular, enviados } = montar();
    await celular.enviar({ ...ENVIO, nome: '../Fone' });
    expect(JSON.parse(await ler(enviados[1]!.corpo, 'texto')).nome).toBe('story');
  });

  it('falha no PNG: não sobe o JSON e explica em português', async () => {
    const { celular, enviados } = montar({ falharPng: { message: 'new row violates row-level security policy', statusCode: '403' } });
    await expect(celular.enviar(ENVIO)).rejects.toThrow('Sua conta ainda não está ligada a um perfil');
    expect(enviados).toHaveLength(1);
  });

  it('falha no JSON: apaga o PNG que ficou sozinho', async () => {
    const { celular, pasta } = montar({ falharJson: { message: 'Failed to fetch' } });
    await expect(celular.enviar(ENVIO)).rejects.toThrow('Sem conexão com o servidor');
    expect(pasta.remove).toHaveBeenCalledWith([`${CODIGO}.png`]);
  });

  it('apaga os arquivos vencidos da conta depois de mandar', async () => {
    const vinteECincoHoras = new Date(AGORA.getTime() - 25 * 60 * 60 * 1000).toISOString();
    const { celular, pasta } = montar({
      arquivos: [
        { name: 'velho0000000000000000a.png', created_at: vinteECincoHoras },
        { name: 'velho0000000000000000a.json', created_at: vinteECincoHoras },
        { name: 'novo00000000000000000b.png', created_at: '2026-12-03T10:00:00Z' },
        { name: 'sem-data', created_at: null },
      ],
    });
    await celular.enviar(ENVIO);
    await vi.waitFor(() => expect(pasta.remove).toHaveBeenCalledWith(['velho0000000000000000a.png', 'velho0000000000000000a.json']));
    expect(pasta.list).toHaveBeenCalledWith('', { limit: 100, sortBy: { column: 'created_at', order: 'asc' } });
  });

  it('limpeza que falha não atrapalha o envio', async () => {
    const { celular, pasta } = montar();
    pasta.list.mockRejectedValueOnce(new Error('rede'));
    await expect(celular.enviar(ENVIO)).resolves.toMatchObject({ endereco: `https://links.exemplo.com/c/${CODIGO}` });
  });
});

describe('fila do celular', () => {
  const OFERTA = { imagem: 'Img0000000000000000001', nome: 'Perfume', arquivo: 'perfume-feed', whatsapp: 'zap', telegram: 'tg' };

  it('enviarImagem sobe só o PNG e devolve o código e a validade', async () => {
    const { celular, enviados } = montar();
    const r = await celular.enviarImagem(PNG);
    expect(enviados.map((e) => e.caminho)).toEqual([`${CODIGO}.png`]);
    expect(enviados[0]!.opcoes).toMatchObject({ upsert: false, contentType: 'image/png' });
    expect(r).toEqual({ codigo: CODIGO, expiraEm: new Date(AGORA.getTime() + VALIDADE_CELULAR_MS) });
  });

  it('enviarFila sobe a lista em JSON e devolve a página /f/', async () => {
    const { celular, enviados } = montar();
    const r = await celular.enviarFila([OFERTA, { ...OFERTA, arquivo: '../estranho' }]);
    expect(enviados.map((e) => e.caminho)).toEqual([`${CODIGO}.json`]);
    const dados = JSON.parse(await ler(enviados[0]!.corpo, 'texto')) as { tipo: string; criadoEm: string; itens: unknown[] };
    expect(dados).toEqual({ tipo: 'fila', criadoEm: AGORA.toISOString(), itens: [OFERTA, { ...OFERTA, arquivo: 'oferta' }] });
    expect(r.endereco).toBe(`https://links.exemplo.com/f/${CODIGO}`);
  });

  it('fila vazia ou grande demais não sobe nada', async () => {
    const { celular, enviados } = montar();
    await expect(celular.enviarFila([])).rejects.toThrow('A fila está vazia.');
    await expect(celular.enviarFila(Array.from({ length: 41 }, () => OFERTA))).rejects.toThrow(/até 40/);
    expect(enviados).toEqual([]);
  });

  it('erro do Storage vira mensagem em português', async () => {
    const { celular } = montar({ falharPng: { message: 'new row violates row-level security policy', statusCode: '403' } });
    await expect(celular.enviarImagem(PNG)).rejects.toThrow('Peça ao admin');
  });
});

describe('mensagens de erro', () => {
  it.each([
    [{ status: 413, message: 'Payload too large' }, 'grande demais'],
    [{ statusCode: '413', message: 'The object exceeded the maximum allowed size' }, 'grande demais'],
    [{ status: 400, message: 'jwt expired' }, 'Sua sessão expirou'],
    [{ status: 403, message: 'new row violates row-level security policy' }, 'ligada a um perfil'],
    [new TypeError('Failed to fetch'), 'Sem conexão'],
    [{ status: 500, message: 'Internal' }, 'Tente de novo'],
    [null, 'Tente de novo'],
  ])('%o', (erro, trecho) => {
    expect(explicarErroCelular(erro)).toContain(trecho);
  });
});

describe('QR code', () => {
  it('desenha só os quadradinhos escuros, com borda branca', () => {
    const { tamanho, d } = caminhoQr(`https://links.exemplo.com/c/${CODIGO}`);
    // 55 caracteres com correção M: versão 4 do QR (33 módulos) + 3 de borda de cada lado.
    expect(tamanho).toBe(39);
    const quadrados = [...d.matchAll(/M(\d+) (\d+)h(\d+)/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
    expect(quadrados.length).toBeGreaterThan(50);
    for (const [x, y, largura] of quadrados) {
      expect(x).toBeGreaterThanOrEqual(3);
      expect(y).toBeGreaterThanOrEqual(3);
      expect(x! + largura!).toBeLessThanOrEqual(tamanho - 3);
      expect(y).toBeLessThan(tamanho - 3);
    }
    // Canto do localizador: linha de cima com 7 módulos seguidos.
    expect(d.startsWith('M3 3h7v1h-7z')).toBe(true);
  });
});
