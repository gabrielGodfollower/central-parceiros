// O que a tela precisa para cadastrar dados de afiliado e gerar links: banco (Supabase) e ponte (lado Rust).
// As telas só conhecem as interfaces; os testes usam versões de mentira.

import type { CanalTipo, LojaId } from '@central/contratos';
import type { DadosLoja, DadosPorLoja, ModoLink } from '@central/lojas';
import { invoke, isTauri, type InvokeArgs, type InvokeOptions } from '@tauri-apps/api/core';
import { arteReal, type Arte } from './arte.ts';
import { clienteSupabase, type Perfil } from './autenticacao.ts';
import { celularSupabase, type Celular } from './celular.ts';

export interface OfertaNova {
  loja: LojaId;
  nome: string;
  urlProduto: string;
  preco: number | null;
  /** "De R$ 299,00": só vira selo de desconto quando é maior que o preço. */
  precoAnterior: number | null;
  cupom: string | null;
}

export interface LinkNovo {
  ofertaId: string;
  canal: CanalTipo;
  modo: ModoLink;
  urlAfiliada: string;
  idLoja: string | null;
  slug: string | null;
}

export interface Banco {
  carregarAfiliados(perfilId: string): Promise<DadosPorLoja>;
  salvarAfiliados(perfil: Perfil, loja: LojaId, dados: DadosLoja): Promise<void>;
  criarOferta(perfil: Perfil, oferta: OfertaNova): Promise<string>;
  /** "slug-repetido" quando o código sorteado já existe: quem chamou sorteia outro. */
  criarLink(perfil: Perfil, link: LinkNovo): Promise<'ok' | 'slug-repetido'>;
}

/** Comandos do lado Rust. Fora do programa (navegador, testes) `disponivel` é false. */
export interface Ponte {
  disponivel: boolean;
  abrirEncurtado(url: string): Promise<string>;
  shopeeLinkCurto(perfilId: string, appId: string, url: string, subIds: string[]): Promise<string>;
  segredoExiste(loja: LojaId, perfilId: string): Promise<boolean>;
  gravarSegredo(loja: LojaId, perfilId: string, valor: string): Promise<void>;
  apagarSegredo(loja: LojaId, perfilId: string): Promise<void>;
  /** Grava a arte em Imagens > Vitrine Studio (sem sobrescrever) e devolve onde ficou. */
  salvarArte(nome: string, png: Uint8Array<ArrayBuffer>): Promise<ArteSalva>;
  /** Abre a pasta com a arte selecionada. */
  mostrarArte(arquivo: string): Promise<void>;
}

export interface ArteSalva {
  caminho: string;
  arquivo: string;
}

export interface Servicos {
  banco: Banco;
  ponte: Ponte;
  arte: Arte;
  /** "Abrir no celular": story + link do adesivo numa página temporária (24 h). */
  celular: Celular;
}

/** Mensagem em português para os erros do banco que a pessoa pode encontrar. */
export function explicarErroBanco(e: unknown): string {
  const erro = e as { code?: string; message?: string } | null;
  const codigo = erro?.code ?? '';
  const msg = erro?.message ?? String(e);
  if (codigo === '23514') return 'O banco recusou o endereço: só links das lojas atendidas são aceitos.';
  if (codigo === '42501' || /row-level security/i.test(msg)) return 'Sua conta não tem acesso a este perfil.';
  if (/fetch|network|failed to/i.test(msg)) return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  return 'Não foi possível salvar agora. Tente de novo.';
}

function falha(e: unknown): Error {
  return new Error(explicarErroBanco(e));
}

export const bancoSupabase: Banco = {
  async carregarAfiliados(perfilId) {
    const { data, error } = await clienteSupabase().from('tags_afiliado').select('loja_id, dados').eq('perfil_id', perfilId);
    if (error) throw falha(error);
    const saida: DadosPorLoja = {};
    for (const linha of data ?? []) saida[linha.loja_id as LojaId] = (linha.dados ?? {}) as DadosLoja;
    return saida;
  },
  async salvarAfiliados(perfil, loja, dados) {
    const { error } = await clienteSupabase()
      .from('tags_afiliado')
      .upsert(
        { perfil_id: perfil.id, organizacao_id: perfil.organizacaoId, loja_id: loja, dados, atualizado_em: new Date().toISOString() },
        { onConflict: 'perfil_id,loja_id' },
      );
    if (error) throw falha(error);
  },
  async criarOferta(perfil, o) {
    const { data, error } = await clienteSupabase()
      .from('ofertas')
      .insert({
        organizacao_id: perfil.organizacaoId,
        perfil_id: perfil.id,
        loja_id: o.loja,
        nome: o.nome,
        url_produto: o.urlProduto,
        preco: o.preco,
        preco_anterior: o.precoAnterior,
        cupom: o.cupom,
      })
      .select('id')
      .single();
    if (error || !data) throw falha(error);
    return data.id as string;
  },
  async criarLink(perfil, l) {
    const { error } = await clienteSupabase().from('links').insert({
      organizacao_id: perfil.organizacaoId,
      perfil_id: perfil.id,
      oferta_id: l.ofertaId,
      canal: l.canal,
      modo: l.modo,
      url_afiliada: l.urlAfiliada,
      id_loja: l.idLoja,
      slug: l.slug,
    });
    if (error?.code === '23505' && /slug/i.test(`${error.message} ${error.details ?? ''}`)) return 'slug-repetido';
    if (error) throw falha(error);
    return 'ok';
  },
};

const FORA_DO_PROGRAMA = 'Isso só funciona dentro do programa instalado.';

/** Erro do lado Rust chega como texto; vira Error com a mesma mensagem. */
async function chamar<T>(comando: string, args: InvokeArgs, opcoes?: InvokeOptions): Promise<T> {
  if (!isTauri()) throw new Error(FORA_DO_PROGRAMA);
  try {
    return await invoke<T>(comando, args, opcoes);
  } catch (e) {
    throw new Error(typeof e === 'string' ? e : e instanceof Error ? e.message : 'Erro no programa.');
  }
}

export const ponteTauri: Ponte = {
  get disponivel() {
    return isTauri();
  },
  abrirEncurtado: (url) => chamar<string>('abrir_link_encurtado', { url }),
  shopeeLinkCurto: (perfil, appId, url, subIds) => chamar<string>('shopee_link_curto', { perfil, appId, url, subIds }),
  segredoExiste: async (loja, perfil) => (isTauri() ? chamar<boolean>('segredo_loja_existe', { loja, perfil }) : false),
  gravarSegredo: (loja, perfil, valor) => chamar<void>('segredo_loja_gravar', { loja, perfil, valor }),
  apagarSegredo: (loja, perfil) => chamar<void>('segredo_loja_apagar', { loja, perfil }),
  // O PNG vai cru (sem virar JSON); o nome vai no cabeçalho.
  salvarArte: (nome, png) => chamar<ArteSalva>('salvar_arte', png, { headers: { nome } }),
  mostrarArte: (arquivo) => chamar<void>('mostrar_arte', { arquivo }),
};

export const servicosReais: Servicos = { banco: bancoSupabase, ponte: ponteTauri, arte: arteReal, celular: celularSupabase };
