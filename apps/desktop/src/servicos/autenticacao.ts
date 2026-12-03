// Login por e-mail e senha no Supabase. A tela só conhece esta interface (os testes usam uma de mentira).

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { armazemDaSessao } from './cofre.ts';
import { SUPABASE_CHAVE_PUBLICA, SUPABASE_URL } from './config.ts';

export interface Usuario {
  id: string;
  email: string;
}

/** Perfil (influencer) que a pessoa pode operar. */
export interface Perfil {
  id: string;
  nome: string;
  apelido: string | null;
  organizacaoId: string;
}

/** O que a pessoa logada pode ver: perfis liberados para ela (vazio = conta ainda sem vínculo). */
export interface Acesso {
  perfis: Perfil[];
}

export interface Autenticacao {
  usuarioAtual(): Promise<Usuario | null>;
  entrar(email: string, senha: string): Promise<Usuario>;
  sair(): Promise<void>;
  carregarAcesso(): Promise<Acesso>;
}

/** Mensagem em português para os erros mais comuns do login. */
export function explicarErroLogin(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha não conferem.';
  if (/email not confirmed/i.test(m)) return 'Este e-mail ainda não foi confirmado.';
  if (/fetch|network|failed to/i.test(m)) return 'Sem conexão com o servidor. Confira a internet e tente de novo.';
  if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Espere um minuto e tente de novo.';
  return 'Não foi possível entrar agora. Tente de novo.';
}

let cliente: SupabaseClient | null = null;
export function clienteSupabase(): SupabaseClient {
  cliente ??= createClient(SUPABASE_URL, SUPABASE_CHAVE_PUBLICA, {
    auth: { storage: armazemDaSessao(), persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });
  return cliente;
}

export const autenticacaoSupabase: Autenticacao = {
  async usuarioAtual() {
    const { data } = await clienteSupabase().auth.getSession();
    const u = data.session?.user;
    return u ? { id: u.id, email: u.email ?? '' } : null;
  },
  async entrar(email, senha) {
    const { data, error } = await clienteSupabase().auth.signInWithPassword({ email: email.trim(), password: senha });
    if (error || !data.user) throw error ?? new Error('sem usuário');
    return { id: data.user.id, email: data.user.email ?? email };
  },
  async sair() {
    await clienteSupabase().auth.signOut();
  },
  async carregarAcesso() {
    const { data, error } = await clienteSupabase().from('perfis').select('id, nome, apelido, organizacao_id').order('nome');
    if (error) throw error;
    return {
      perfis: (data ?? []).map((p) => ({ id: p.id, nome: p.nome, apelido: p.apelido, organizacaoId: p.organizacao_id })),
    };
  },
};
