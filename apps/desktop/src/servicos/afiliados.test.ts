import { describe, expect, it } from 'vitest';
import { explicarErroBanco } from './afiliados.ts';

describe('explicarErroBanco', () => {
  it.each([
    [{ code: '23514', message: 'violates check constraint "links_destino_de_loja"' }, 'O banco recusou o endereço: só links das lojas atendidas são aceitos.'],
    [{ code: '42501', message: 'new row violates row-level security policy' }, 'Sua conta não tem acesso a este perfil.'],
    [new Error('TypeError: Failed to fetch'), 'Sem conexão com o servidor. Confira a internet e tente de novo.'],
    [{ code: 'XX000', message: 'estranho' }, 'Não foi possível salvar agora. Tente de novo.'],
  ])('%o', (erro, msg) => {
    expect(explicarErroBanco(erro)).toBe(msg);
  });
});
