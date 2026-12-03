// Arte da oferta: molde → SVG (Satori) → PNG (resvg em WebAssembly).
// Roda igual no programa (dentro da janela) e nos testes (Node). Sem rede: fontes, foto e os dois
// WebAssembly (Yoga do Satori e resvg) chegam prontos, carregados por quem usa o pacote.

import { Resvg, initWasm } from '@resvg/resvg-wasm';
import satori, { init as iniciarYoga } from 'satori/standalone';
import { TAMANHOS, montarArte, type DadosArte } from './moldes.ts';

export { TAMANHOS, caber, encurtar, montarArte, tamanhoPreco, textosDaArte, type DadosArte, type Formato, type Imagem, type Modelo, type No } from './moldes.ts';

/** Fontes da arte (Teko e Outfit, licença OFL, em packages/arte/fontes). */
export interface Fontes {
  teko500: ArrayBuffer;
  outfit500: ArrayBuffer;
  outfit700: ArrayBuffer;
}

export const ARQUIVOS_FONTES: Record<keyof Fontes, string> = {
  teko500: 'teko-500.ttf',
  outfit500: 'outfit-500.ttf',
  outfit700: 'outfit-700.ttf',
};

/** Yoga (layout do Satori), em packages/arte/wasm. */
export const ARQUIVO_YOGA = 'yoga.wasm';

let yoga: Promise<void> | null = null;

/** Carrega o Yoga uma vez. `wasm`: os bytes do yoga.wasm. */
export function iniciarSvg(wasm: ArrayBuffer | Uint8Array): Promise<void> {
  if (!yoga) {
    const bytes = wasm instanceof Uint8Array ? wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) : wasm;
    yoga = iniciarYoga(bytes as ArrayBuffer).catch((e: unknown) => {
      yoga = null;
      throw e;
    });
  }
  return yoga;
}

/** SVG da arte. Chame `iniciarSvg` antes. */
export async function gerarSvg(dados: DadosArte, fontes: Fontes): Promise<string> {
  if (!yoga) throw new Error('Chame iniciarSvg antes de gerar a arte.');
  await yoga;
  const { largura, altura } = TAMANHOS[dados.formato];
  // O Satori aceita o mesmo formato de um elemento React; o tipo dele pede ReactNode.
  return satori(montarArte(dados) as unknown as Parameters<typeof satori>[0], {
    width: largura,
    height: altura,
    fonts: [
      { name: 'Teko', data: fontes.teko500, weight: 500, style: 'normal' },
      { name: 'Outfit', data: fontes.outfit500, weight: 500, style: 'normal' },
      { name: 'Outfit', data: fontes.outfit700, weight: 700, style: 'normal' },
    ],
  });
}

let iniciado: Promise<void> | null = null;

/** Carrega o resvg (WebAssembly) uma vez. `wasm`: os bytes do index_bg.wasm, ou a resposta do fetch dele. */
export function iniciarPng(wasm: Parameters<typeof initWasm>[0]): Promise<void> {
  iniciado ??= initWasm(wasm).catch((e: unknown) => {
    // "Already initialized" não é erro (ex.: recarga da tela em desenvolvimento).
    if (!/already initialized/i.test(String(e))) {
      iniciado = null;
      throw e;
    }
  });
  return iniciado;
}

/** PNG do tamanho exato do formato. Chame `iniciarPng` antes. */
export function svgParaPng(svg: string, largura: number): Uint8Array {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: largura }, font: { loadSystemFonts: false } });
  const png = r.render().asPng();
  r.free();
  return png;
}

export async function gerarPng(dados: DadosArte, fontes: Fontes): Promise<Uint8Array> {
  if (!iniciado) throw new Error('Chame iniciarPng antes de gerar a arte.');
  await iniciado;
  return svgParaPng(await gerarSvg(dados, fontes), TAMANHOS[dados.formato].largura);
}

/** Largura e altura gravadas no cabeçalho do PNG (para conferir o tamanho de saída). */
export function tamanhoDoPng(png: Uint8Array): { largura: number; altura: number } {
  const v = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { largura: v.getUint32(16), altura: v.getUint32(20) };
}
