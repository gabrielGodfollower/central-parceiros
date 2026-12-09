// "Abrir no celular": manda o story (PNG) e o link do adesivo (JSON) para a pasta temporária
// "celular" do Supabase Storage e devolve o endereço da página no redirecionador, que é o que o
// QR code abre. A página vale 24 horas; o programa apaga os arquivos vencidos da própria conta
// a cada novo envio. O nome dos arquivos é sorteado (128 bits): sem o link, ninguém acha a página.

import { clienteSupabase } from './autenticacao.ts';
import { ENDERECO_LINKS } from './config.ts';

export const PASTA_CELULAR = 'celular';
export const VALIDADE_CELULAR_MS = 24 * 60 * 60 * 1000;
const NOME_VALIDO = /^[a-z0-9](?:[a-z0-9-]{0,88}[a-z0-9])?$/;

export interface EnvioCelular {
  png: Uint8Array<ArrayBuffer>;
  /** Link do adesivo (o link de Stories gerado no programa). */
  link: string;
  /** Nome do arquivo quando a parceira salvar a imagem, sem ".png". */
  nome: string;
}

export interface StoryNoCelular {
  /** Página do celular: vai no QR code e no "Copiar link para a parceira". */
  endereco: string;
  expiraEm: Date;
}

/** Arte de uma oferta da fila, já na pasta temporária (a página do celular mostra por /c/<codigo>/story.png). */
export interface ImagemNoCelular {
  codigo: string;
  expiraEm: Date;
}

/** Uma oferta da fila como vai para a página do celular. */
export interface OfertaDaFila {
  imagem: string;
  nome: string;
  /** Nome do arquivo quando salvar a imagem, sem ".png". */
  arquivo: string;
  whatsapp: string;
  telegram: string;
}

export interface Celular {
  enviar(envio: EnvioCelular): Promise<StoryNoCelular>;
  /** Fila do celular: sobe só a arte de uma oferta. */
  enviarImagem(png: Uint8Array<ArrayBuffer>): Promise<ImagemNoCelular>;
  /** Fila do celular: sobe a lista e devolve a página /f/<codigo>. */
  enviarFila(ofertas: OfertaDaFila[]): Promise<StoryNoCelular>;
}

/** Limite da lista que vai para o celular (a página e o Worker recusam acima disso). */
export const MAXIMO_FILA = 40;

type ErroStorage = { message?: string; status?: number; statusCode?: string } | null;

/** O pedaço do Storage (supabase-js) que o envio usa. Os testes passam uma pasta de mentira. */
export interface PastaStorage {
  upload(caminho: string, corpo: Blob, opcoes: { contentType: string; cacheControl: string; upsert: false }): Promise<{ error: ErroStorage }>;
  list(
    prefixo: string,
    opcoes: { limit: number; sortBy: { column: string; order: string } },
  ): Promise<{ data: { name: string; created_at?: string | null }[] | null; error: ErroStorage }>;
  remove(caminhos: string[]): Promise<{ error: ErroStorage }>;
}

/** 16 bytes sorteados em base64url, sem "=": 22 letras, números, "-" e "_". */
export function sortearCodigo(bytes: Uint8Array = crypto.getRandomValues(new Uint8Array(16))): string {
  let binario = '';
  for (const b of bytes) binario += String.fromCharCode(b);
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function explicarErroCelular(e: ErroStorage | unknown): string {
  const erro = (e ?? {}) as { message?: string; status?: number; statusCode?: string };
  const status = String(erro.status ?? erro.statusCode ?? '');
  const msg = erro.message ?? '';
  if (status === '413' || /payload too large|maximum allowed size|exceeded the maximum/i.test(msg)) {
    return 'O story ficou grande demais para mandar ao celular (máximo de 10 MB). Tente uma foto menor.';
  }
  if (status === '401' || /jwt|not authenticated|invalid token/i.test(msg)) {
    return 'Sua sessão expirou. Saia e entre de novo no programa.';
  }
  if (status === '403' || /row-level security|unauthorized|not allowed/i.test(msg)) {
    return 'Sua conta ainda não está ligada a um perfil. Peça ao admin para liberar.';
  }
  if (/fetch|network|failed to|load failed/i.test(msg)) {
    return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  }
  return 'Não consegui mandar o story para o celular. Tente de novo.';
}

export function criarCelular(
  pasta: () => PastaStorage,
  deps: { agora?: () => Date; sortear?: () => string; endereco?: string } = {},
): Celular {
  const agora = deps.agora ?? (() => new Date());
  const sortear = deps.sortear ?? (() => sortearCodigo());
  const endereco = (deps.endereco ?? ENDERECO_LINKS).replace(/\/+$/, '');

  /** Apaga os arquivos vencidos desta conta (o Storage só lista os da própria conta). Nunca atrapalha o envio. */
  async function limparVencidos(p: PastaStorage, limite: number): Promise<void> {
    const { data, error } = await p.list('', { limit: 100, sortBy: { column: 'created_at', order: 'asc' } });
    if (error || !data) return;
    const vencidos = data
      .filter((f) => {
        const criado = Date.parse(f.created_at ?? '');
        return Number.isFinite(criado) && criado < limite;
      })
      .map((f) => f.name);
    if (vencidos.length) await p.remove(vencidos);
  }

  async function subirPng(p: PastaStorage, codigo: string, png: Uint8Array<ArrayBuffer>) {
    let r: { error: ErroStorage };
    try {
      r = await p.upload(`${codigo}.png`, new Blob([png], { type: 'image/png' }), { cacheControl: '3600', upsert: false, contentType: 'image/png' });
    } catch (e) {
      throw new Error(explicarErroCelular(e));
    }
    if (r.error) throw new Error(explicarErroCelular(r.error));
  }

  return {
    async enviarImagem(png) {
      const p = pasta();
      const codigo = sortear();
      const criadoEm = agora();
      await subirPng(p, codigo, png);
      void limparVencidos(p, criadoEm.getTime() - VALIDADE_CELULAR_MS).catch(() => undefined);
      return { codigo, expiraEm: new Date(criadoEm.getTime() + VALIDADE_CELULAR_MS) };
    },

    async enviarFila(ofertas) {
      if (ofertas.length === 0) throw new Error('A fila está vazia.');
      if (ofertas.length > MAXIMO_FILA) throw new Error(`A fila aceita até ${MAXIMO_FILA} ofertas de uma vez.`);
      const p = pasta();
      const codigo = sortear();
      const criadoEm = agora();
      const itens = ofertas.map((o) => ({ ...o, arquivo: NOME_VALIDO.test(o.arquivo) ? o.arquivo : 'oferta' }));
      const dados = JSON.stringify({ tipo: 'fila', criadoEm: criadoEm.toISOString(), itens });
      let r: { error: ErroStorage };
      try {
        r = await p.upload(`${codigo}.json`, new Blob([dados], { type: 'application/json' }), {
          cacheControl: '3600',
          upsert: false,
          contentType: 'application/json',
        });
      } catch (e) {
        throw new Error(explicarErroCelular(e));
      }
      if (r.error) throw new Error(explicarErroCelular(r.error));
      return { endereco: `${endereco}/f/${codigo}`, expiraEm: new Date(criadoEm.getTime() + VALIDADE_CELULAR_MS) };
    },

    async enviar({ png, link, nome }) {
      const p = pasta();
      const codigo = sortear();
      const criadoEm = agora();
      const opcoes = { cacheControl: '3600', upsert: false } as const;
      const arquivoNome = NOME_VALIDO.test(nome) ? nome : 'story';

      let r: { error: ErroStorage };
      try {
        r = await p.upload(`${codigo}.png`, new Blob([png], { type: 'image/png' }), { ...opcoes, contentType: 'image/png' });
      } catch (e) {
        throw new Error(explicarErroCelular(e));
      }
      if (r.error) throw new Error(explicarErroCelular(r.error));

      const dados = JSON.stringify({ link, nome: arquivoNome, criadoEm: criadoEm.toISOString() });
      try {
        r = await p.upload(`${codigo}.json`, new Blob([dados], { type: 'application/json' }), { ...opcoes, contentType: 'application/json' });
      } catch (e) {
        r = { error: { message: e instanceof Error ? e.message : String(e) } };
      }
      if (r.error) {
        // Sem o JSON a página não abre: tira a imagem que ficou sozinha.
        await p.remove([`${codigo}.png`]).catch(() => undefined);
        throw new Error(explicarErroCelular(r.error));
      }

      void limparVencidos(p, criadoEm.getTime() - VALIDADE_CELULAR_MS).catch(() => undefined);
      return { endereco: `${endereco}/c/${codigo}`, expiraEm: new Date(criadoEm.getTime() + VALIDADE_CELULAR_MS) };
    },
  };
}

export const celularSupabase: Celular = criarCelular(() => clienteSupabase().storage.from(PASTA_CELULAR));
