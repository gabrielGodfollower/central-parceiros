import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { calcularOferta, SELO_PUBLICIDADE } from '@central/nucleo';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ARQUIVOS_FONTES,
  ARQUIVO_YOGA,
  TAMANHOS,
  caber,
  encurtar,
  gerarPng,
  iniciarPng,
  iniciarSvg,
  montarArte,
  svgParaPng,
  tamanhoDoPng,
  tamanhoPreco,
  textosDaArte,
  type DadosArte,
  type Fontes,
} from '../src/index.ts';

const require = createRequire(import.meta.url);
const ler = (arquivo: string) => {
  const b = readFileSync(new URL(`../fontes/${arquivo}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};
const fontes: Fontes = { teko500: ler(ARQUIVOS_FONTES.teko500), outfit500: ler(ARQUIVOS_FONTES.outfit500), outfit700: ler(ARQUIVOS_FONTES.outfit700) };

// Foto de mentira: um fone desenhado em SVG e convertido em PNG pelo próprio resvg.
let foto: DadosArte['imagem'] = null;

const yogaDoPacote = () => readFileSync(new URL(`../wasm/${ARQUIVO_YOGA}`, import.meta.url));

beforeAll(async () => {
  await iniciarSvg(yogaDoPacote());
  await iniciarPng(readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="500" viewBox="0 0 600 500"><rect width="600" height="500" fill="#fff"/>' +
    '<path d="M150 300 V230 a150 150 0 0 1 300 0 V300" fill="none" stroke="#1f2937" stroke-width="40"/>' +
    '<rect x="110" y="280" width="90" height="150" rx="40" fill="#2563eb"/><rect x="400" y="280" width="90" height="150" rx="40" fill="#2563eb"/></svg>';
  const png = svgParaPng(svg, 600);
  foto = { src: `data:image/png;base64,${Buffer.from(png).toString('base64')}`, largura: 600, altura: 500 };
});

const calculo = calcularOferta({ nome: 'Fone Bluetooth XT-500 com cancelamento de ruído', loja: 'mercadolivre', preco: 189.9, precoAnterior: 299, cupom: 'PARCEIRA10' });

function dados(extra: Partial<DadosArte> = {}): DadosArte {
  return { formato: 'story', modelo: 'estudio', cabecalho: 'Ofertas da @parceira', calculo, frase: 'Uso todo dia no ônibus, o cancelamento é muito bom', imagem: foto, ...extra };
}

describe('arte em PNG', () => {
  it.each([
    ['story', 'estudio'],
    ['story', 'editorial'],
    ['feed', 'estudio'],
    ['feed', 'editorial'],
  ] as const)('%s %s sai no tamanho certo', async (formato, modelo) => {
    const png = await gerarPng(dados({ formato, modelo }), fontes);
    expect([...png.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(tamanhoDoPng(png)).toEqual(TAMANHOS[formato]);
    // Para conferência visual: ARTE_SAIDA=/pasta pnpm test
    const saida = process.env.ARTE_SAIDA;
    if (saida) {
      mkdirSync(saida, { recursive: true });
      writeFileSync(`${saida}/${formato}-${modelo}.png`, png);
    }
  });

  it('funciona sem foto, sem frase, sem preço anterior e sem cupom', async () => {
    const simples = calcularOferta({ nome: 'Garrafa térmica', loja: 'shopee', preco: 49.9, precoAnterior: null, cupom: null });
    for (const formato of ['story', 'feed'] as const) {
      const png = await gerarPng(dados({ formato, calculo: simples, frase: null, imagem: null }), fontes);
      expect(tamanhoDoPng(png)).toEqual(TAMANHOS[formato]);
    }
  });
});

describe('o que vai desenhado', () => {
  it('sempre leva a identificação de publicidade e a loja', () => {
    for (const formato of ['story', 'feed'] as const) {
      const textos = textosDaArte(montarArte(dados({ formato })));
      expect(textos).toContain(`${SELO_PUBLICIDADE} · Mercado Livre`);
    }
  });

  it('preço, selo e cupom são os do cálculo (o mesmo do texto)', () => {
    const textos = textosDaArte(montarArte(dados())).map((t) => t.replace(/ /g, ' '));
    expect(textos).toEqual(expect.arrayContaining(['R$ 189,90', 'R$ 299,00', '36% OFF', 'PARCEIRA10', 'com o cupom']));
  });

  it('sem desconto não aparece selo; frase só no story', () => {
    const semDesconto = calcularOferta({ nome: 'X', loja: 'amazon', preco: 10, precoAnterior: null, cupom: null });
    expect(textosDaArte(montarArte(dados({ calculo: semDesconto }))).some((t) => t.includes('OFF'))).toBe(false);
    expect(textosDaArte(montarArte(dados({ formato: 'feed' }))).some((t) => t.includes('ônibus'))).toBe(false);
  });
});

describe('ajustes', () => {
  it('encurtar corta em palavra e põe reticências', () => {
    expect(encurtar('Fone Bluetooth XT-500 com cancelamento', 20)).toBe('Fone Bluetooth…');
    expect(encurtar('curto', 20)).toBe('curto');
    expect(encurtar('a'.repeat(30), 10)).toBe('aaaaaaaaa…');
  });

  it('caber mantém a proporção dentro da caixa', () => {
    expect(caber({ largura: 600, altura: 500 }, 300, 300)).toEqual({ largura: 300, altura: 250 });
    expect(caber({ largura: 100, altura: 400 }, 300, 300)).toEqual({ largura: 75, altura: 300 });
  });

  it('preço comprido usa fonte menor', () => {
    expect(tamanhoPreco('R$ 189,90', 100)).toBe(100);
    expect(tamanhoPreco('R$ 1.299,90', 100)).toBe(86);
    expect(tamanhoPreco('R$ 12.499,90', 100)).toBe(74);
  });
});

describe('foto', () => {
  it('a foto cabe no cartão (largura e altura passadas ao desenho)', () => {
    const arte = montarArte(dados());
    const achar = (no: unknown): Record<string, unknown> | null => {
      if (!no || typeof no !== 'object') return null;
      const n = no as { type: string; props: Record<string, unknown> };
      if (n.type === 'img') return n.props;
      const filhos = n.props.children;
      for (const f of Array.isArray(filhos) ? filhos : [filhos]) {
        const r = achar(f);
        if (r) return r;
      }
      return null;
    };
    const img = achar(arte)!;
    expect(img.width).toBe(586);
    expect(img.height).toBe(488);
  });
});

describe('arquivos que vão junto com o programa', () => {
  // O yoga.wasm solto no pacote satori 0.18.3 veio corrompido (bytes trocados por "�"); o que vale é o que
  // o próprio satori embute no dist/index.js. Se o satori for atualizado, este teste avisa para copiar de novo.
  it('yoga.wasm é o mesmo que o satori instalado embute', () => {
    const js = readFileSync(new URL('index.js', `file://${require.resolve('satori')}`), 'utf8');
    const embutidos = [...js.matchAll(/"data:application\/octet-stream;base64,([A-Za-z0-9+/=]+)"/g)].map((m) => m[1]!);
    expect(embutidos).toHaveLength(1);
    expect(yogaDoPacote().equals(Buffer.from(embutidos[0]!, 'base64'))).toBe(true);
  });
});

describe('regras da Amazon na arte', () => {
  const amazon = calcularOferta({ nome: 'Air fryer 4 litros antiaderente', loja: 'amazon', preco: 279.9, precoAnterior: 399.9, cupom: 'CASA10' });

  it.each(['story', 'feed'] as const)('%s: sem preço nem selo, com "Veja o preço" e a declaração', (formato) => {
    const textos = textosDaArte(montarArte(dados({ formato, calculo: amazon })));
    const tudo = textos.join(' | ');
    expect(tudo).not.toMatch(/R\$/);
    expect(tudo).not.toMatch(/OFF/);
    expect(textos).toContain('Veja o preço na Amazon');
    expect(textos).toContain('Como participante do Programa de Associados da Amazon, sou remunerado pelas compras qualificadas efetuadas');
    expect(tudo).toContain(SELO_PUBLICIDADE);
  });

  it.each([
    ['story', 'estudio'],
    ['feed', 'editorial'],
  ] as const)('%s %s da Amazon sai no tamanho certo', async (formato, modelo) => {
    const png = await gerarPng(dados({ formato, modelo, calculo: amazon }), fontes);
    expect(tamanhoDoPng(png)).toEqual(TAMANHOS[formato]);
    const saida = process.env.ARTE_SAIDA;
    if (saida) {
      mkdirSync(saida, { recursive: true });
      writeFileSync(`${saida}/amazon-${formato}-${modelo}.png`, png);
    }
  });
});

describe('regra da Shopee na arte', () => {
  it.each(['story', 'feed'] as const)('%s: rodapé sem o nome da Shopee', (formato) => {
    const shopee = calcularOferta({ nome: 'Kit 3 camisetas', loja: 'shopee', preco: 59.9, precoAnterior: 89.9, cupom: null });
    const textos = textosDaArte(montarArte(dados({ formato, calculo: shopee })));
    expect(textos).toContain(SELO_PUBLICIDADE);
    expect(textos.join(' | ')).not.toMatch(/Shopee/i);
  });
});
