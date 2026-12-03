// Arte da oferta na tela: prévia em SVG (sai em milissegundos) e PNG para salvar e copiar, do mesmo molde.
// Fontes e os dois WebAssembly (Yoga do Satori e resvg) vêm junto com o programa: nada é baixado da internet.
// O desenhista (Satori) só carrega quando a primeira prévia é pedida: o programa abre mais rápido.

import type { DadosArte, Fontes, Imagem } from '@central/arte';
import urlOutfit500 from '@central/arte/fontes/outfit-500.ttf?url';
import urlOutfit700 from '@central/arte/fontes/outfit-700.ttf?url';
import urlTeko from '@central/arte/fontes/teko-500.ttf?url';
import urlYoga from '@central/arte/wasm/yoga.wasm?url';
import urlResvg from '@resvg/resvg-wasm/index_bg.wasm?url';

export interface Arte {
  /** SVG da arte: é o que a prévia mostra. */
  svg(dados: DadosArte): Promise<string>;
  /** PNG no tamanho exato do formato (1080×1920 ou 1200×1000), feito do mesmo SVG. */
  png(dados: DadosArte): Promise<Uint8Array<ArrayBuffer>>;
  /** Foto colada, arrastada ou escolhida → imagem pronta para a arte. */
  prepararFoto(arquivo: Blob): Promise<Imagem>;
}

/** Lado maior da foto guardada (o cartão da arte tem no máximo 920 px de largura). */
export const LADO_MAXIMO_FOTO = 1200;
export const TAMANHO_MAXIMO_FOTO = 20 * 1024 * 1024;

async function baixar(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Não consegui carregar ${url}`);
  return r.arrayBuffer();
}

const desenhista = () => import('@central/arte');

/** Fontes + Yoga: o que a prévia (SVG) precisa. Carrega uma vez; se falhar, tenta de novo na próxima. */
let fontes: Promise<Fontes> | null = null;
function prepararSvg(): Promise<Fontes> {
  if (!fontes) {
    fontes = Promise.all([desenhista(), baixar(urlYoga), baixar(urlTeko), baixar(urlOutfit500), baixar(urlOutfit700)]).then(
      async ([d, yoga, teko500, outfit500, outfit700]) => {
        await d.iniciarSvg(yoga);
        return { teko500, outfit500, outfit700 };
      },
    );
    fontes.catch(() => (fontes = null));
  }
  return fontes;
}

let resvg: Promise<void> | null = null;
function carregarResvg(): Promise<void> {
  if (!resvg) {
    resvg = Promise.all([desenhista(), baixar(urlResvg)]).then(([d, bytes]) => d.iniciarPng(bytes));
    resvg.catch(() => (resvg = null));
  }
  return resvg;
}

/** Tamanho final da foto: reduz fotos grandes, nunca aumenta as pequenas. */
export function tamanhoDaFoto(largura: number, altura: number, lado = LADO_MAXIMO_FOTO): { largura: number; altura: number } {
  const escala = Math.min(1, lado / Math.max(largura, altura));
  return { largura: Math.max(1, Math.round(largura * escala)), altura: Math.max(1, Math.round(altura * escala)) };
}

const NAO_ABRE = 'Não consegui abrir essa imagem. Use JPG, PNG ou WebP.';

async function prepararFoto(arquivo: Blob): Promise<Imagem> {
  if (!arquivo.type.startsWith('image/')) throw new Error('Esse arquivo não é uma imagem. Use JPG, PNG ou WebP.');
  if (arquivo.size > TAMANHO_MAXIMO_FOTO) throw new Error('Imagem grande demais (máximo de 20 MB).');
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo);
  } catch {
    throw new Error(NAO_ABRE);
  }
  const { largura, altura } = tamanhoDaFoto(bitmap.width, bitmap.height);
  const tela = document.createElement('canvas');
  tela.width = largura;
  tela.height = altura;
  const ctx = tela.getContext('2d');
  if (!ctx) throw new Error(NAO_ABRE);
  // Fundo branco, igual ao cartão da foto: PNG com fundo transparente fica certo em JPEG.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, largura, altura);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();
  return { src: tela.toDataURL('image/jpeg', 0.9), largura, altura };
}

export const arteReal: Arte = {
  async svg(dados) {
    const [d, f] = await Promise.all([desenhista(), prepararSvg()]);
    return d.gerarSvg(dados, f);
  },
  async png(dados) {
    const [d, svg] = await Promise.all([desenhista(), arteReal.svg(dados), carregarResvg()]);
    // O resvg devolve um Uint8Array com ArrayBuffer próprio (cópia da memória do WebAssembly).
    return d.svgParaPng(svg, d.TAMANHOS[dados.formato].largura) as Uint8Array<ArrayBuffer>;
  },
  prepararFoto,
};
