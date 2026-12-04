// Moldes da arte (story 1080×1920 e feed 1200×1000), nos modelos Estúdio (escuro) e Editorial (claro).
// Só descrevem o desenho (objetos no formato que o Satori entende); quem desenha é o `gerarSvg`.
// Tudo o que é número (preço, selo, cupom) vem do `calcularOferta`: arte e texto nunca discordam.

import { SELO_PUBLICIDADE, type Calculo } from '@central/nucleo';

export type Formato = 'story' | 'feed';
export type Modelo = 'estudio' | 'editorial';

export const TAMANHOS: Record<Formato, { largura: number; altura: number }> = {
  story: { largura: 1080, altura: 1920 },
  feed: { largura: 1200, altura: 1000 },
};

export interface Imagem {
  /** data:image/jpeg;base64,... ou PNG (o programa converte a foto colada antes) */
  src: string;
  largura: number;
  altura: number;
}

export interface DadosArte {
  formato: Formato;
  modelo: Modelo;
  /** Faixa do topo, ex.: "OFERTAS DA @PARCEIRA" */
  cabecalho: string;
  calculo: Calculo;
  /** Frase da parceira (só no story) */
  frase: string | null;
  imagem: Imagem | null;
}

/** Elemento no formato que o Satori aceita (o mesmo de um elemento React). */
export interface No {
  type: string;
  props: { style?: Record<string, unknown>; children?: (No | string)[] | No | string; [k: string]: unknown };
}

function h(type: string, style: Record<string, unknown>, ...filhos: (No | string | null | false)[]): No {
  const lista = filhos.filter((f): f is No | string => f !== null && f !== false);
  // Um filho só vai sem lista: o Satori recusa lista em bloco com "display: block" (usado no lineClamp).
  const children = lista.length === 1 ? lista[0]! : lista;
  return { type, props: { style: { display: 'flex', ...style }, children } };
}

const TEMAS = {
  estudio: {
    fundo: 'linear-gradient(165deg, #0c1527 0%, #14305a 52%, #0a1222 100%)',
    cabecalho: '#ffffff',
    texto: '#ffffff',
    apoio: '#b4c2d4',
    preco: '#8fb8ff',
    seloFundo: '#2fcf6f',
    seloTexto: '#05230f',
    cartao: '#ffffff',
    cartaoBorda: 'transparent',
    cupomBorda: 'rgba(255,255,255,0.9)',
    publicidade: '#cfd8e3',
  },
  editorial: {
    fundo: '#f5f6f7',
    cabecalho: '#263340',
    texto: '#263340',
    apoio: '#53616d',
    preco: '#42648a',
    seloFundo: '#42648a',
    seloTexto: '#ffffff',
    cartao: '#ffffff',
    cartaoBorda: '#dfe4e7',
    cupomBorda: '#42648a',
    publicidade: '#53616d',
  },
} as const;

/** Corta no fim de uma palavra e põe "…", sem passar de `maximo` caracteres. */
export function encurtar(texto: string, maximo: number): string {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (t.length <= maximo) return t;
  const corte = t.slice(0, maximo - 1);
  const espaco = corte.lastIndexOf(' ');
  return `${(espaco > maximo * 0.6 ? corte.slice(0, espaco) : corte).replace(/[\s,.;:–-]+$/, '')}…`;
}

/** Tamanho que a imagem ocupa dentro da caixa, sem cortar nem deformar. */
export function caber(img: { largura: number; altura: number }, caixaL: number, caixaA: number): { largura: number; altura: number } {
  const escala = Math.min(caixaL / img.largura, caixaA / img.altura);
  return { largura: Math.max(1, Math.round(img.largura * escala)), altura: Math.max(1, Math.round(img.altura * escala)) };
}

/** Fonte do preço: menor quando o número é comprido ("R$ 12.499,90"). */
export function tamanhoPreco(preco: string, base: number): number {
  const n = preco.replace(/\s/g, '').length;
  if (n <= 8) return base;
  if (n <= 10) return Math.round(base * 0.86);
  return Math.round(base * 0.74);
}

function selo(desconto: number | null, t: (typeof TEMAS)[Modelo], tam: number): No | null {
  if (!desconto) return null;
  return h(
    'div',
    { background: t.seloFundo, color: t.seloTexto, fontFamily: 'Outfit', fontWeight: 700, fontSize: tam, padding: `${Math.round(tam * 0.18)}px ${Math.round(tam * 0.6)}px`, borderRadius: tam },
    `${desconto}% OFF`,
  );
}

function cartaoFoto(d: DadosArte, t: (typeof TEMAS)[Modelo], largura: number, altura: number, margem: number): No {
  const tamanho = d.imagem ? caber(d.imagem, largura - margem * 2, altura - margem * 2) : null;
  const corpo = d.imagem && tamanho
    ? ({
        type: 'img',
        props: { src: d.imagem.src, width: tamanho.largura, height: tamanho.altura, style: { objectFit: 'contain' } },
      } as No)
    : h('div', { color: '#9aa7b5', fontFamily: 'Outfit', fontWeight: 500, fontSize: Math.round(largura / 22) }, 'Foto do produto');
  return h(
    'div',
    {
      width: largura,
      height: altura,
      background: t.cartao,
      border: `2px solid ${t.cartaoBorda}`,
      borderRadius: Math.round(largura / 22),
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    corpo,
  );
}

function linhaCupom(cupom: string, t: (typeof TEMAS)[Modelo], tam: number): No {
  return h(
    'div',
    { alignItems: 'center', gap: Math.round(tam * 0.35), fontFamily: 'Outfit', fontSize: tam, color: t.texto },
    h('div', { fontWeight: 500 }, 'com o cupom'),
    h(
      'div',
      { fontWeight: 700, border: `3px dashed ${t.cupomBorda}`, borderRadius: Math.round(tam * 0.25), padding: `0 ${Math.round(tam * 0.35)}px` },
      encurtar(cupom, 24),
    ),
  );
}

/** Identificação de publicidade e, quando a loja exige (Amazon), a declaração dela logo abaixo. */
function rodape(d: DadosArte, t: (typeof TEMAS)[Modelo], tam: number): No {
  const selo = h('div', { fontFamily: 'Outfit', fontWeight: 500, fontSize: tam, color: t.publicidade }, d.calculo.lojaNaArte ? `${SELO_PUBLICIDADE} · ${d.calculo.lojaNaArte}` : SELO_PUBLICIDADE);
  if (!d.calculo.declaracao) return selo;
  return h(
    'div',
    { flexDirection: 'column', gap: Math.round(tam * 0.3) },
    selo,
    h('div', { fontFamily: 'Outfit', fontWeight: 500, fontSize: Math.round(tam * 0.8), lineHeight: 1.3, color: t.publicidade, display: 'block' }, d.calculo.declaracao),
  );
}

/** "Veja o preço na Amazon": no lugar do preço quando a loja não deixa mostrar preço digitado. */
function verPreco(texto: string, t: (typeof TEMAS)[Modelo], tam: number, topo: number): No {
  return h('div', { marginTop: topo, fontFamily: 'Outfit', fontWeight: 700, fontSize: tam, lineHeight: 1.15, color: t.preco }, texto);
}

function cabecalho(d: DadosArte, t: (typeof TEMAS)[Modelo], tam: number, seloTam: number): No {
  return h(
    'div',
    { justifyContent: 'space-between', alignItems: 'center', width: '100%' },
    h('div', { fontFamily: 'Teko', fontWeight: 500, fontSize: tam, lineHeight: 1, letterSpacing: 1, color: t.cabecalho, paddingTop: Math.round(tam * 0.12) }, encurtar(d.cabecalho.toUpperCase(), 32)),
    selo(d.calculo.desconto, t, seloTam),
  );
}

/** Story 1080×1920: margens de cima e de baixo livres para a interface do Instagram e espaço para o adesivo do link. */
function story(d: DadosArte): No {
  const t = TEMAS[d.modelo];
  const c = d.calculo;
  const titulo = encurtar(c.nome, 70);
  const tamTitulo = titulo.length <= 36 ? 60 : 52;
  const comFrase = !!d.frase?.trim();
  const { largura, altura } = TAMANHOS.story;
  return h(
    'div',
    { width: largura, height: altura, flexDirection: 'column', padding: '170px 80px 210px', background: t.fundo, fontFamily: 'Outfit' },
    cabecalho(d, t, 60, 34),
    h('div', { marginTop: 32 }, cartaoFoto(d, t, 920, comFrase ? 600 : 680, 56)),
    h('div', { marginTop: 36, fontWeight: 700, fontSize: tamTitulo, lineHeight: 1.14, color: t.texto, display: 'block', lineClamp: 2 }, titulo),
    comFrase && h('div', { marginTop: 14, fontWeight: 500, fontSize: 36, lineHeight: 1.3, color: t.apoio, display: 'block', lineClamp: 2 }, `“${encurtar(d.frase!, 120)}”`),
    c.anterior && h('div', { marginTop: 22, fontWeight: 500, fontSize: 40, color: t.apoio, textDecoration: 'line-through' }, c.anterior),
    c.preco && h('div', { marginTop: c.anterior ? 0 : 22, fontFamily: 'Teko', fontWeight: 500, fontSize: tamanhoPreco(c.preco, 176), lineHeight: 1, color: t.preco, paddingTop: 14 }, c.preco),
    c.verPreco && verPreco(c.verPreco, t, 56, 26),
    c.cupom && h('div', { marginTop: 6 }, linhaCupom(c.cupom, t, 40)),
    // Área livre para o adesivo do link (o Instagram coloca por cima; nada é desenhado aqui).
    h('div', { flexGrow: 1 }),
    rodape(d, t, 30),
  );
}

/** Feed 1200×1000 (WhatsApp e Telegram): foto à esquerda, preço à direita. */
function feed(d: DadosArte): No {
  const t = TEMAS[d.modelo];
  const c = d.calculo;
  const titulo = encurtar(c.nome, 84);
  const tamTitulo = titulo.length <= 40 ? 48 : 42;
  const { largura, altura } = TAMANHOS.feed;
  return h(
    'div',
    { width: largura, height: altura, flexDirection: 'column', padding: '56px 60px 48px', background: t.fundo, fontFamily: 'Outfit' },
    cabecalho(d, t, 54, 32),
    h(
      'div',
      { flexGrow: 1, alignItems: 'center', gap: 48, marginTop: 28 },
      cartaoFoto(d, t, 540, 640, 40),
      h(
        'div',
        { flexDirection: 'column', flexGrow: 1, flexShrink: 1, width: 492 },
        h('div', { fontWeight: 700, fontSize: tamTitulo, lineHeight: 1.15, color: t.texto, display: 'block', lineClamp: 4 }, titulo),
        c.anterior && h('div', { marginTop: 26, fontWeight: 500, fontSize: 34, color: t.apoio, textDecoration: 'line-through' }, c.anterior),
        c.preco && h('div', { marginTop: c.anterior ? 0 : 26, fontFamily: 'Teko', fontWeight: 500, fontSize: tamanhoPreco(c.preco, 132), lineHeight: 1, color: t.preco, paddingTop: 10 }, c.preco),
        c.verPreco && verPreco(c.verPreco, t, 40, 28),
        c.cupom && h('div', { marginTop: 6 }, linhaCupom(c.cupom, t, 32)),
      ),
    ),
    h('div', { marginTop: 24 }, rodape(d, t, 26)),
  );
}

export function montarArte(d: DadosArte): No {
  return d.formato === 'story' ? story(d) : feed(d);
}

/** Todos os textos desenhados (para conferir, por exemplo, que a identificação de publicidade está lá). */
export function textosDaArte(no: No | string): string[] {
  if (typeof no === 'string') return [no];
  const filhos = no.props.children;
  if (filhos === undefined) return [];
  return (Array.isArray(filhos) ? filhos : [filhos]).flatMap(textosDaArte);
}
