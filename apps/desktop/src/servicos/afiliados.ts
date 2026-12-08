// O que a tela precisa para cadastrar dados de afiliado e gerar links: banco (Supabase) e ponte (lado Rust).
// As telas só conhecem as interfaces; os testes usam versões de mentira.

import type { CanalTipo, LojaId } from '@central/contratos';
import type { DadosLoja, DadosPorLoja, ModoLink } from '@central/lojas';
import { invoke, isTauri, type InvokeArgs, type InvokeOptions } from '@tauri-apps/api/core';
import { arteReal, type Arte } from './arte.ts';
import { clienteSupabase, type Perfil } from './autenticacao.ts';
import { celularSupabase, type Celular } from './celular.ts';
import { filaLocal, type Fila } from './fila.ts';
import type { DadosPerfil, DestinoLinha, PublicacaoLinha, Situacao } from './painel.ts';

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

/** Publicação que a pessoa confirmou ("Já publiquei", "Marcar grupos onde enviei"): uma por destino. */
export interface PublicacaoNova {
  ofertaId: string;
  linkId: string;
  canal: CanalTipo;
  destinoIds: string[];
  texto: string | null;
  preco: number | null;
  cupom: string | null;
}

/** Resultado de um envio pelo bot do Telegram, gravado como publicação do destino. */
export interface EnvioRegistro {
  ofertaId: string;
  linkId: string;
  canal: CanalTipo;
  destinoId: string;
  texto: string | null;
  preco: number | null;
  cupom: string | null;
  situacao: 'publicado' | 'envio_incerto' | 'falhou';
  mensagemId: string | null;
  erro: string | null;
}

/** O que o bot pode fazer no canal (conferido no Telegram, sem o token voltar para a tela). */
export interface StatusBot {
  bot: string;
  canal: string;
  canalPublico: string | null;
  administrador: boolean;
  podePublicar: boolean;
}

export type EnvioTelegram =
  | { resultado: 'publicado'; mensagem: number; endereco: string | null }
  | { resultado: 'incerto'; motivo: string };

export interface Banco {
  carregarAfiliados(perfilId: string): Promise<DadosPorLoja>;
  salvarAfiliados(perfil: Perfil, loja: LojaId, dados: DadosLoja): Promise<void>;
  criarOferta(perfil: Perfil, oferta: OfertaNova): Promise<string>;
  /** "slug-repetido" quando o código sorteado já existe: quem chamou sorteia outro. */
  criarLink(perfil: Perfil, link: LinkNovo): Promise<{ id: string } | 'slug-repetido'>;
  /** Ofertas, links, destinos, publicações e os cliques válidos desde `desde`, para as telas de números. */
  carregarDados(perfilId: string, desde: Date): Promise<DadosPerfil>;
  listarDestinos(perfilId: string): Promise<DestinoLinha[]>;
  criarDestino(perfil: Perfil, tipo: CanalTipo, nome: string): Promise<DestinoLinha>;
  desativarDestino(perfil: Perfil, id: string): Promise<void>;
  /** Grava "Envio confirmado" em cada destino marcado. */
  registrarPublicacoes(perfil: Perfil, p: PublicacaoNova): Promise<void>;
  /** Liga (canal) ou desliga (null) o bot do Telegram num destino. O token nunca vai para o banco. */
  ligarBot(perfil: Perfil, destinoId: string, chat: string | null): Promise<void>;
  /** Grava o resultado de um envio pelo bot (publicado, incerto ou falhou). */
  registrarEnvio(perfil: Perfil, e: EnvioRegistro): Promise<void>;
}

/** Comandos do lado Rust. Fora do programa (navegador, testes) `disponivel` é false. */
export interface Ponte {
  disponivel: boolean;
  abrirEncurtado(url: string): Promise<string>;
  /** HTML da página do produto (só lojas atendidas), para preencher nome, preço e foto. */
  lerPagina(url: string): Promise<string>;
  /** Foto do produto, dos servidores de foto das lojas. */
  baixarFoto(url: string): Promise<Blob>;
  shopeeLinkCurto(perfilId: string, appId: string, url: string, subIds: string[]): Promise<string>;
  segredoExiste(loja: LojaId, perfilId: string): Promise<boolean>;
  gravarSegredo(loja: LojaId, perfilId: string, valor: string): Promise<void>;
  apagarSegredo(loja: LojaId, perfilId: string): Promise<void>;
  /** Grava a arte em Imagens > Vitrine Studio (sem sobrescrever) e devolve onde ficou. */
  salvarArte(nome: string, png: Uint8Array<ArrayBuffer>): Promise<ArteSalva>;
  /** Abre a pasta com a arte selecionada. */
  mostrarArte(arquivo: string): Promise<void>;
  /** Token do bot do Telegram no Cofre, por perfil: grava, pergunta e apaga (não lê de volta). */
  telegramGravarToken(perfilId: string, token: string): Promise<void>;
  telegramTokenExiste(perfilId: string): Promise<boolean>;
  telegramApagarToken(perfilId: string): Promise<void>;
  /** Confere bot e canal. Devolve o @ do canal já arrumado (t.me/x vira @x). */
  telegramConferir(perfilId: string, canal: string): Promise<{ canal: string; status: StatusBot }>;
  /** Publica a arte com a legenda no canal pelo bot oficial. */
  telegramPublicar(perfilId: string, canal: string, legenda: string, png: Uint8Array<ArrayBuffer>): Promise<EnvioTelegram>;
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
  /** Fila do celular: ofertas preparadas no PC para postar depois pelo celular. */
  fila: Fila;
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
    const { data, error } = await clienteSupabase().from('links').insert({
      organizacao_id: perfil.organizacaoId,
      perfil_id: perfil.id,
      oferta_id: l.ofertaId,
      canal: l.canal,
      modo: l.modo,
      url_afiliada: l.urlAfiliada,
      id_loja: l.idLoja,
      slug: l.slug,
    }).select('id').single();
    if (error?.code === '23505' && /slug/i.test(`${error.message} ${error.details ?? ''}`)) return 'slug-repetido';
    if (error || !data) throw falha(error);
    return { id: data.id as string };
  },
  async carregarDados(perfilId, desde) {
    const db = clienteSupabase();
    const [ofertas, links, destinos, publicacoes, cliques] = await Promise.all([
      db.from('ofertas').select('id, nome, loja_id, preco, preco_anterior, cupom, criado_em').eq('perfil_id', perfilId).order('criado_em', { ascending: false }).limit(500),
      db.from('links').select('id, oferta_id, canal, modo, slug, url_afiliada, criado_em').eq('perfil_id', perfilId).order('criado_em', { ascending: false }).limit(2000),
      db.from('destinos').select('id, tipo, nome, ativo, config').eq('perfil_id', perfilId).order('criado_em'),
      db.from('publicacoes').select('id, oferta_id, destino_id, link_id, canal, situacao, publicado_em, criado_em, erro').eq('perfil_id', perfilId).order('criado_em', { ascending: false }).limit(500),
      db.from('cliques').select('link_id, ocorrido_em').eq('perfil_id', perfilId).eq('tipo', 'valido').gte('ocorrido_em', desde.toISOString()).limit(20000),
    ]);
    const erro = ofertas.error ?? links.error ?? destinos.error ?? publicacoes.error ?? cliques.error;
    if (erro) throw falha(erro);
    const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    return {
      ofertas: (ofertas.data ?? []).map((o) => ({
        id: o.id, nome: o.nome, loja: o.loja_id as LojaId, preco: num(o.preco), precoAnterior: num(o.preco_anterior), cupom: o.cupom, criadoEm: o.criado_em,
      })),
      links: (links.data ?? []).map((l) => ({
        id: l.id, ofertaId: l.oferta_id, canal: l.canal as CanalTipo, modo: l.modo, slug: l.slug, urlAfiliada: l.url_afiliada, criadoEm: l.criado_em,
      })),
      destinos: (destinos.data ?? []).map(destinoDaLinha),
      publicacoes: (publicacoes.data ?? []).map((p): PublicacaoLinha => ({
        id: p.id, ofertaId: p.oferta_id, destinoId: p.destino_id, linkId: p.link_id, canal: p.canal as CanalTipo,
        situacao: p.situacao as Situacao, publicadoEm: p.publicado_em, criadoEm: p.criado_em, erro: p.erro,
      })),
      cliques: (cliques.data ?? []).map((c) => ({ linkId: c.link_id, ocorridoEm: c.ocorrido_em })),
    };
  },
  async listarDestinos(perfilId) {
    const { data, error } = await clienteSupabase().from('destinos').select('id, tipo, nome, ativo, config').eq('perfil_id', perfilId).order('criado_em');
    if (error) throw falha(error);
    return (data ?? []).map(destinoDaLinha);
  },
  async criarDestino(perfil, tipo, nome) {
    const { data, error } = await clienteSupabase()
      .from('destinos')
      .insert({ organizacao_id: perfil.organizacaoId, perfil_id: perfil.id, tipo, nome: nome.trim() })
      .select('id, tipo, nome, ativo, config')
      .single();
    if (error || !data) throw falha(error);
    return destinoDaLinha(data);
  },
  async desativarDestino(perfil, id) {
    const { error } = await clienteSupabase().from('destinos').update({ ativo: false }).eq('id', id).eq('perfil_id', perfil.id);
    if (error) throw falha(error);
  },
  async registrarPublicacoes(perfil, p) {
    const db = clienteSupabase();
    const { data: sessao } = await db.auth.getSession();
    const agora = new Date().toISOString();
    const { error } = await db.from('publicacoes').insert(
      p.destinoIds.map((destino) => ({
        organizacao_id: perfil.organizacaoId,
        perfil_id: perfil.id,
        oferta_id: p.ofertaId,
        destino_id: destino,
        canal: p.canal,
        link_id: p.linkId,
        texto_final: p.texto,
        preco_divulgado: p.preco,
        cupom_divulgado: p.cupom,
        situacao: 'envio_confirmado',
        publicado_em: agora,
        confirmado_em: agora,
        confirmado_por: sessao.session?.user.id ?? null,
      })),
    );
    if (error) throw falha(error);
  },
  async ligarBot(perfil, destinoId, chat) {
    const { error } = await clienteSupabase()
      .from('destinos')
      .update({ config: chat ? { chat } : {} })
      .eq('id', destinoId)
      .eq('perfil_id', perfil.id)
      .eq('tipo', 'telegram');
    if (error) throw falha(error);
  },
  async registrarEnvio(perfil, e) {
    const agora = new Date().toISOString();
    const { error } = await clienteSupabase()
      .from('publicacoes')
      .insert({
        organizacao_id: perfil.organizacaoId,
        perfil_id: perfil.id,
        oferta_id: e.ofertaId,
        destino_id: e.destinoId,
        canal: e.canal,
        link_id: e.linkId,
        texto_final: e.texto,
        preco_divulgado: e.preco,
        cupom_divulgado: e.cupom,
        situacao: e.situacao,
        mensagem_externa_id: e.mensagemId,
        erro: e.erro,
        publicado_em: e.situacao === 'falhou' ? null : agora,
      });
    if (error) throw falha(error);
  },
};

function destinoDaLinha(d: { id: string; tipo: string; nome: string; ativo: boolean; config?: unknown }): DestinoLinha {
  const config = d.config && typeof d.config === 'object' ? (d.config as Record<string, unknown>) : {};
  const chat = typeof config.chat === 'string' && config.chat ? config.chat : null;
  return { id: d.id, tipo: d.tipo as CanalTipo, nome: d.nome, ativo: d.ativo, chat };
}

/** Pedido cru para o lado Rust: 4 bytes com o tamanho do JSON, o JSON (perfil, canal, legenda) e o PNG. */
export function montarPedidoTelegram(dados: { perfil: string; canal: string; legenda: string }, png: Uint8Array): Uint8Array<ArrayBuffer> {
  const json = new TextEncoder().encode(JSON.stringify(dados));
  const corpo = new Uint8Array(new ArrayBuffer(4 + json.length + png.length));
  new DataView(corpo.buffer).setUint32(0, json.length);
  corpo.set(json, 4);
  corpo.set(png, 4 + json.length);
  return corpo;
}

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
  lerPagina: (url) => chamar<string>('ler_pagina_produto', { url }),
  baixarFoto: async (url) => new Blob([await chamar<ArrayBuffer>('baixar_foto_produto', { url })]),
  shopeeLinkCurto: (perfil, appId, url, subIds) => chamar<string>('shopee_link_curto', { perfil, appId, url, subIds }),
  segredoExiste: async (loja, perfil) => (isTauri() ? chamar<boolean>('segredo_loja_existe', { loja, perfil }) : false),
  gravarSegredo: (loja, perfil, valor) => chamar<void>('segredo_loja_gravar', { loja, perfil, valor }),
  apagarSegredo: (loja, perfil) => chamar<void>('segredo_loja_apagar', { loja, perfil }),
  // O PNG vai cru (sem virar JSON); o nome vai no cabeçalho.
  salvarArte: (nome, png) => chamar<ArteSalva>('salvar_arte', png, { headers: { nome } }),
  mostrarArte: (arquivo) => chamar<void>('mostrar_arte', { arquivo }),
  telegramGravarToken: (perfil, token) => chamar<void>('telegram_gravar_token', { perfil, token }),
  telegramTokenExiste: async (perfil) => (isTauri() ? chamar<boolean>('telegram_token_existe', { perfil }) : false),
  telegramApagarToken: (perfil) => chamar<void>('telegram_apagar_token', { perfil }),
  telegramConferir: async (perfil, canal) => {
    const [arrumado, status] = await chamar<[string, StatusBot]>('telegram_conferir', { perfil, canal });
    return { canal: arrumado, status };
  },
  telegramPublicar: (perfil, canal, legenda, png) =>
    chamar<EnvioTelegram>('telegram_publicar', montarPedidoTelegram({ perfil, canal, legenda }, png)),
};

export const servicosReais: Servicos = { banco: bancoSupabase, ponte: ponteTauri, arte: arteReal, celular: celularSupabase, fila: filaLocal };
