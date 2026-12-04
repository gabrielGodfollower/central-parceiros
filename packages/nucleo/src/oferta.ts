// Preço, cupom, selo de desconto e textos de cada canal saem do MESMO cálculo,
// para a arte, o texto e o selo nunca discordarem (decisão de 03/12/2026).
// O desconto é arredondado para baixo: 36,49% vira 36%, nunca 37% (não exagera a oferta).

import { NOME_LOJA, type LojaId } from '@central/contratos';
import { formatarPreco } from './preco.ts';

/** Identificação de publicidade: vai sempre na arte e no texto (orientação da Senacon). */
export const SELO_PUBLICIDADE = 'Publicidade · link de afiliada';

/**
 * Regras das lojas que mudam o que aparece na arte e no texto (guia: docs/regras-das-lojas.md).
 * Amazon (Políticas do Programa de Associados, Requisitos 2(b), e Contrato Operacional, cláusula 5):
 * preço só pode aparecer se vier da própria Amazon (link ou API) com data e hora, então digitado não vai;
 * e a declaração de associado é obrigatória onde houver link dela.
 */
export interface RegraLoja {
  /** false: preço, preço antes e selo de desconto não vão para a arte nem para o texto. */
  mostraPreco: boolean;
  /** Frase no lugar do preço quando ele não pode aparecer. */
  verPreco: string | null;
  /** Declaração obrigatória, exatamente como a loja pede. */
  declaracao: string | null;
  /** Foto copiada do site da loja não pode ser usada. */
  fotoPropria: boolean;
  /** false: o nome da loja não vai na arte (Shopee, Termos 2.3(a): a mídia não pode ter nome, marca ou logo da loja). */
  nomeNaArte: boolean;
  /** Aviso perto do campo de cupom. */
  avisoCupom: string | null;
}

export const DECLARACAO_AMAZON = 'Como participante do Programa de Associados da Amazon, sou remunerado pelas compras qualificadas efetuadas';

const SEM_REGRA: RegraLoja = { mostraPreco: true, verPreco: null, declaracao: null, fotoPropria: false, nomeNaArte: true, avisoCupom: null };

export const REGRAS_LOJA: Record<LojaId, RegraLoja> = {
  amazon: { ...SEM_REGRA, mostraPreco: false, verPreco: 'Veja o preço na Amazon', declaracao: DECLARACAO_AMAZON, fotoPropria: true },
  mercadolivre: SEM_REGRA,
  // Termos do Programa de Afiliados Shopee (09/09/2026): 2.3(a) sem nome/marca/logo da Shopee na mídia;
  // 13.1.1 cupom nominal de outro afiliado é proibido.
  shopee: {
    ...SEM_REGRA,
    nomeNaArte: false,
    avisoCupom: 'Regra da Shopee: use só cupom da própria loja ou o cupom nominal dela. Cupom de outro afiliado é proibido.',
  },
  magalu: SEM_REGRA,
  shein: SEM_REGRA,
};

export interface DadosOferta {
  nome: string;
  loja: LojaId;
  preco: number | null;
  precoAnterior: number | null;
  cupom: string | null;
}

export interface Calculo {
  nome: string;
  loja: string;
  /** "R$ 189,90" */
  preco: string | null;
  /** "R$ 299,00", só quando é maior que o preço */
  anterior: string | null;
  /** Desconto inteiro, arredondado para baixo (36 = "36% OFF"). Só com preço anterior maior. */
  desconto: number | null;
  cupom: string | null;
  /** "R$ 189,90 com o cupom FONE10" (preço e cupom sempre juntos) */
  linhaPreco: string | null;
  /** "Veja o preço na Amazon": no lugar do preço, quando a loja não deixa mostrar. */
  verPreco: string | null;
  /** Declaração obrigatória da loja (vai na arte e no texto). */
  declaracao: string | null;
  /** Nome da loja no rodapé da arte; null quando a loja não deixa. */
  lojaNaArte: string | null;
}

const centavos = (v: number) => Math.round(v * 100);

/** Tira espaços repetidos e quebras de linha do nome. */
function limparNome(nome: string): string {
  return nome.replace(/\s+/g, ' ').trim();
}

export function calcularOferta(d: DadosOferta): Calculo {
  const regra = REGRAS_LOJA[d.loja];
  const cupom = d.cupom?.trim() ? d.cupom.trim() : null;
  const valor = regra.mostraPreco ? d.preco : null;
  const preco = valor !== null ? formatarPreco(valor) : null;
  let anterior: string | null = null;
  let desconto: number | null = null;
  if (d.preco !== null && regra.mostraPreco && d.precoAnterior !== null && centavos(d.precoAnterior) > centavos(d.preco)) {
    anterior = formatarPreco(d.precoAnterior);
    // Conta em centavos inteiros: sem erro de ponto flutuante (29,9999 virando 29).
    const pct = Math.floor(((centavos(d.precoAnterior) - centavos(d.preco)) * 100) / centavos(d.precoAnterior));
    desconto = pct >= 1 ? pct : null;
  }
  const semPreco = regra.verPreco;
  const linhaPreco = preco
    ? (cupom ? `${preco} com o cupom ${cupom}` : preco)
    : semPreco
      ? (cupom ? `${semPreco} e use o cupom ${cupom}` : semPreco)
      : cupom ? `Com o cupom ${cupom}` : null;
  return { nome: limparNome(d.nome), loja: NOME_LOJA[d.loja], preco, anterior, desconto, cupom, linhaPreco, verPreco: preco ? null : semPreco, declaracao: regra.declaracao, lojaNaArte: regra.nomeNaArte ? NOME_LOJA[d.loja] : null };
}

/** Espaço comum (o Intl usa espaço especial entre "R$" e o número, que alguns apps mostram estranho). */
function texto(linhas: (string | null | false)[]): string {
  return linhas
    .filter((l): l is string => l !== null && l !== false)
    .join('\n')
    .replace(/ /g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Marcas de formatação do WhatsApp dentro do nome quebrariam o negrito. */
function semMarcasWhatsApp(s: string): string {
  return s.replace(/[*_~`]/g, '');
}

/** Fica no texto até o link do canal ser gerado; a tela troca pelo link quando ele sai. */
export const LINK_PENDENTE = '(gere o link do canal)';

/** Texto do Telegram (o envio automático entra na etapa 7). */
export function textoTelegram(c: Calculo, link: string | null): string {
  const extra = c.anterior ? ` (de ${c.anterior}${c.desconto ? `, ${c.desconto}% OFF` : ''})` : '';
  return texto([
    `🔥 ${c.nome}`,
    '',
    c.linhaPreco ? `${c.linhaPreco}${extra}` : null,
    c.linhaPreco ? '' : null,
    `👉 ${link ?? LINK_PENDENTE}`,
    '',
    SELO_PUBLICIDADE,
    c.declaracao,
  ]);
}

/** Texto do WhatsApp, com *negrito*, ~riscado~ e _itálico_ do próprio WhatsApp. */
export function textoWhatsApp(c: Calculo, link: string | null): string {
  const precoNegrito = c.preco ? (c.cupom ? `*${c.preco}* com o cupom *${semMarcasWhatsApp(c.cupom)}*` : `*${c.preco}*`) : null;
  const cupomNegrito = c.cupom ? `*${semMarcasWhatsApp(c.cupom)}*` : null;
  const linhaPreco =
    precoNegrito ??
    (c.verPreco ? (cupomNegrito ? `${c.verPreco} e use o cupom ${cupomNegrito}` : c.verPreco) : cupomNegrito ? `Com o cupom ${cupomNegrito}` : null);
  const de = c.anterior ? `~${c.anterior}~${c.desconto ? ` · ${c.desconto}% OFF` : ''}` : null;
  return texto([
    `🔥 *${semMarcasWhatsApp(c.nome)}*`,
    '',
    linhaPreco,
    de,
    linhaPreco || de ? '' : null,
    `👉 ${link ?? LINK_PENDENTE}`,
    '',
    `_${SELO_PUBLICIDADE}_`,
    c.declaracao ? `_${c.declaracao}_` : null,
  ]);
}

/** Nome de arquivo seguro: "fone-bluetooth-xt-500". */
export function nomeDeArquivo(nome: string, maximo = 50): string {
  const base = nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maximo)
    .replace(/-+$/g, '');
  return base || 'oferta';
}
