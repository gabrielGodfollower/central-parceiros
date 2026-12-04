import type { CanalTipo, LojaId } from '@central/contratos';

/** Um dado de afiliado que a pessoa preenche em Configurações (fica em `tags_afiliado.dados`). */
export interface Campo {
  chave: string;
  rotulo: string;
  ajuda: string;
  exemplo: string;
  obrigatorio: boolean;
  regra: RegExp;
  erro: string;
}

/** Dados de afiliado de uma loja, como ficam no banco: chave → texto. */
export type DadosLoja = Record<string, string>;
export type DadosPorLoja = Partial<Record<LojaId, DadosLoja>>;

/** Como o link chega ao público: pelo redirecionador (conta cliques) ou direto na loja. */
export type ModoLink = 'direto' | 'redirecionado';

export type Montagem =
  /** Link de afiliado pronto. `idLoja` é a tag/etiqueta usada (fica congelada no link). */
  | { tipo: 'pronto'; url: string; idLoja: string | null; aviso?: string }
  /** Shopee: o link vem da API oficial (lado Rust, com a senha do Cofre). */
  | { tipo: 'api-shopee'; appId: string; originUrl: string; subIds: string[] }
  | { tipo: 'erro'; motivo: 'sem-config' | 'sem-produto'; mensagem: string };

export interface ContextoMontagem {
  canal: CanalTipo;
  /** Código do link curto (só no modo redirecionado). */
  slug: string | null;
  dados: DadosLoja;
}

export interface Adaptador {
  id: LojaId;
  /** Amazon: direto (o público precisa ver que vai para a Amazon). As outras: pelo redirecionador. */
  modo: ModoLink;
  /** Shopee: senha da API guardada no Cofre do Windows, nunca no banco. */
  usaSegredo: boolean;
  campos: Campo[];
  /** Onde a pessoa encontra os dados (texto curto para Configurações). */
  ondeAchar: string;
  /** Código do produto no endereço (ASIN, MLB..., código Magalu, loja.item da Shopee). */
  idDoProduto(url: URL): string | null;
  /** Endereço do produto sem afiliado de ninguém. */
  limpar(url: URL): URL;
  /** Link de afiliado da pessoa para um endereço já limpo. */
  montar(url: URL, ctx: ContextoMontagem): Montagem;
  /**
   * Shein: o link de afiliado só sai do painel da própria loja, então o programa não monta nada.
   * Usa o link colado como está (dentro do link curto, que conta os cliques).
   */
  soLinkColado?: true;
  /** Aviso quando o link colado não parece o de afiliado (ex.: link comum do site da Shein, que não dá comissão). */
  avisoDoLinkColado?(url: URL): string | null;
}
