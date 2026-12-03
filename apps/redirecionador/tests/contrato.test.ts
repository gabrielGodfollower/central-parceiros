// Confere que o Worker e o banco falam a mesma língua: nomes dos parâmetros da função
// public.registrar_clique, valores do enum tipo_clique e a regra do código do link.

import { describe, expect, it } from 'vitest';
import { APARELHOS, REGRA_SLUG, TIPOS_CLIQUE } from '@central/contratos';
import base from '../../../supabase/migrations/20261203000000_base.sql?raw';
import redirecionador from '../../../supabase/migrations/20261203030000_redirecionador.sql?raw';
import { montarCorpo } from '../src/supabase.ts';
import { ENV_BASE } from './apoio.ts';

function parametrosDaFuncao(sql: string, nome: string): string[] {
  const m = sql.match(new RegExp(`create function public\\.${nome}\\(([\\s\\S]*?)\\)\\s*returns`, 'i'));
  if (!m?.[1]) throw new Error(`função ${nome} não encontrada na migração`);
  return [...m[1].matchAll(/\b(p_[a-z_]+)\b/g)].map((x) => x[1]!);
}

describe('contrato Worker ↔ banco', () => {
  it('o corpo enviado tem exatamente os parâmetros da função SQL', () => {
    const corpo = montarCorpo(ENV_BASE, {
      evento: 'e',
      slug: 'abc',
      tipo: 'valido',
      ocorrido_em: '',
      pais: null,
      aparelho: null,
      origem: null,
    });
    expect(Object.keys(corpo).sort()).toEqual(parametrosDaFuncao(redirecionador, 'registrar_clique').sort());
  });

  it('tipos de clique iguais ao enum do banco', () => {
    const m = base.match(/create type public\.tipo_clique as enum \(([^)]*)\)/);
    const doBanco = [...(m?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((x) => x[1]);
    expect(doBanco).toEqual([...TIPOS_CLIQUE]);
  });

  it('aparelhos aceitos pela função são os mesmos do contrato', () => {
    const m = redirecionador.match(/p_aparelho in \(([^)]*)\)/);
    const doBanco = [...(m?.[1] ?? '').matchAll(/'([a-z]+)'/g)].map((x) => x[1]);
    expect(doBanco).toEqual([...APARELHOS]);
  });

  it('regra do código do link igual ao check do banco', () => {
    const m = base.match(/slug ~ '([^']+)'/);
    expect(m?.[1]).toBe(REGRA_SLUG.source);
  });
});
