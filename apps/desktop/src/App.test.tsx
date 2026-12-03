import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { App } from './App.tsx';
import { PAGINAS } from './componentes/navegacao.ts';
import { explicarErroLogin, type Acesso, type Autenticacao, type Usuario } from './servicos/autenticacao.ts';

// jsdom não implementa showModal/close do <dialog>.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute('open');
  };
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.tema;
  delete document.documentElement.dataset.movimento;
});

const PARCEIRA: Usuario = { id: 'u1', email: 'parceira@teste.local' };

function authFalsa(opcoes: { logado?: boolean; acesso?: Acesso; senhaCerta?: string } = {}) {
  let atual: Usuario | null = opcoes.logado === false ? null : PARCEIRA;
  const auth: Autenticacao = {
    usuarioAtual: vi.fn(async () => atual),
    entrar: vi.fn(async (email: string, senha: string) => {
      if (senha !== (opcoes.senhaCerta ?? 'certa')) throw new Error('Invalid login credentials');
      atual = { id: 'u1', email };
      return atual;
    }),
    sair: vi.fn(async () => {
      atual = null;
    }),
    carregarAcesso: vi.fn(async () => opcoes.acesso ?? { perfis: [{ id: 'p1', nome: 'Parceira A', apelido: '@parceira' }] }),
  };
  return auth;
}

async function abrirLogado(acesso?: Acesso) {
  const auth = authFalsa({ acesso });
  render(<App auth={auth} />);
  await screen.findByRole('navigation', { name: 'Menu principal' });
  return auth;
}

const irPara = (nome: string) =>
  fireEvent.click(within(screen.getByRole('navigation', { name: 'Menu principal' })).getByRole('button', { name: nome }));

describe('login', () => {
  it('sem sessão abre a tela de entrar', async () => {
    render(<App auth={authFalsa({ logado: false })} />);
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Menu principal' })).toBeNull();
  });

  it('senha errada mostra mensagem em português e não entra', async () => {
    render(<App auth={authFalsa({ logado: false })} />);
    fireEvent.change(await screen.findByLabelText('E-mail'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'errada' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect((await screen.findByRole('alert')).textContent).toBe('E-mail ou senha não conferem.');
    expect(screen.queryByRole('navigation', { name: 'Menu principal' })).toBeNull();
  });

  it('senha certa entra e mostra o perfil no rodapé do menu', async () => {
    render(<App auth={authFalsa({ logado: false })} />);
    fireEvent.change(await screen.findByLabelText('E-mail'), { target: { value: 'a@b.com' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'certa' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await screen.findByRole('navigation', { name: 'Menu principal' });
    expect(await screen.findByText('@parceira')).toBeTruthy();
  });

  it('conta sem perfil liberado vê o aviso', async () => {
    await abrirLogado({ perfis: [] });
    expect((await screen.findByText(/ainda não está ligada a nenhum perfil/)).getAttribute('role')).toBe('status');
  });

  it('sair pelo menu volta para a tela de entrar', async () => {
    const auth = await abrirLogado();
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
    expect(auth.sair).toHaveBeenCalled();
  });

  it.each([
    ['Invalid login credentials', 'E-mail ou senha não conferem.'],
    ['Email not confirmed', 'Este e-mail ainda não foi confirmado.'],
    ['TypeError: Failed to fetch', 'Sem conexão com o servidor. Confira a internet e tente de novo.'],
    ['algo estranho', 'Não foi possível entrar agora. Tente de novo.'],
  ])('explica o erro "%s"', (erro, msg) => {
    expect(explicarErroLogin(new Error(erro))).toBe(msg);
  });
});

describe('programa (Vitrine Studio)', () => {
  it('abre na Nova oferta e avisa quando roda fora do programa', async () => {
    await abrirLogado();
    expect(screen.getByRole('heading', { level: 1, name: 'Nova oferta' })).toBeTruthy();
    expect(screen.getByText('Vitrine Studio', { selector: '.texto-menu' })).toBeTruthy();
    expect(await screen.findByText('Rodando fora do programa')).toBeTruthy();
  });

  it('o menu leva às 7 telas e marca a atual', async () => {
    await abrirLogado();
    for (const { nome } of PAGINAS) {
      irPara(nome);
      expect(screen.getByRole('heading', { level: 1, name: nome })).toBeTruthy();
      const nav = screen.getByRole('navigation', { name: 'Menu principal' });
      expect(within(nav).getByRole('button', { name: nome }).getAttribute('aria-current')).toBe('page');
    }
  });

  it('recolhe o menu e lembra a escolha', async () => {
    await abrirLogado();
    fireEvent.click(screen.getByRole('button', { name: 'Recolher menu' }));
    expect(screen.getByRole('button', { name: 'Expandir menu' }).getAttribute('aria-expanded')).toBe('false');
    expect(localStorage.getItem('central.menuRecolhido')).toBe('sim');
  });

  it('dashboard não mostra número inventado', async () => {
    await abrirLogado();
    irPara('Dashboard');
    expect(screen.getByText('Ainda sem cliques')).toBeTruthy();
    expect(screen.queryByText(/\d{2,}/, { selector: '.metrica strong' })).toBeNull();
  });
});

describe('Nova oferta', () => {
  it('abre em Stories e troca as ações por canal', async () => {
    await abrirLogado();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Stories', 'WhatsApp', 'Telegram']);
    expect(screen.getByRole('tab', { name: 'Stories' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Já publiquei no Instagram')).toBeTruthy();
    expect(screen.getByText('1080 × 1920')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    expect(screen.getByText('Marcar grupos onde enviei')).toBeTruthy();
    expect(screen.getByText('1200 × 1000')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Telegram' }));
    expect(screen.getByText('Publicar no Telegram')).toBeTruthy();
  });

  it('a prévia sempre traz a identificação de publicidade', async () => {
    await abrirLogado();
    expect(screen.getByText('Publicidade · link de afiliada')).toBeTruthy();
  });

  it('reconhece a loja de um link colado', async () => {
    await abrirLogado();
    fireEvent.change(screen.getByLabelText('Link do produto'), {
      target: { value: 'https://produto.mercadolivre.com.br/MLB-123' },
    });
    expect(screen.getByRole('status').textContent).toContain('Mercado Livre');
  });

  it('avisa quando o texto não é link', async () => {
    await abrirLogado();
    fireEvent.change(screen.getByLabelText('Link do produto'), { target: { value: 'oi tudo bem' } });
    expect(screen.getByRole('status').textContent).toContain('não parece um link');
  });
});

describe('Canais e diálogo comum', () => {
  it('Telegram → Ver status abre o diálogo legível e fecha pelo botão', async () => {
    await abrirLogado();
    irPara('Canais');
    fireEvent.click(screen.getByRole('button', { name: 'Ver status' }));
    const dialogo = screen.getByRole('dialog', { name: 'Telegram' });
    expect(dialogo.hasAttribute('open')).toBe(true);
    expect(dialogo.className).toBe('dialogo');
    expect(within(dialogo).getByText(/ainda não está conectado/)).toBeTruthy();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Entendi' }));
    await waitFor(() => expect(dialogo.hasAttribute('open')).toBe(false));
  });

  it('Esc (cancel) fecha o diálogo', async () => {
    await abrirLogado();
    irPara('Canais');
    fireEvent.click(screen.getByRole('button', { name: 'Ver status' }));
    const dialogo = screen.getByRole('dialog', { name: 'Telegram' });
    fireEvent(dialogo, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(dialogo.hasAttribute('open')).toBe(false));
  });
});

describe('Configurações', () => {
  it('troca e salva o tema', async () => {
    await abrirLogado();
    irPara('Configurações');
    fireEvent.click(screen.getByRole('radio', { name: 'Tema escuro' }));
    expect(document.documentElement.dataset.tema).toBe('escuro');
    expect(localStorage.getItem('central.tema')).toBe('escuro');
    fireEvent.click(screen.getByRole('radio', { name: 'Seguir o Windows' }));
    expect(document.documentElement.dataset.tema).toBeUndefined();
  });

  it('liga o movimento reduzido', async () => {
    await abrirLogado();
    irPara('Configurações');
    fireEvent.click(screen.getByRole('checkbox'));
    expect(document.documentElement.dataset.movimento).toBe('reduzido');
    expect(localStorage.getItem('central.movimentoReduzido')).toBe('sim');
  });

  it('sair pede confirmação no diálogo comum', async () => {
    const auth = await abrirLogado();
    irPara('Configurações');
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Sair' }));
    const dialogo = screen.getByRole('dialog', { name: 'Sair da conta?' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar' }));
    expect(auth.sair).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Sair' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Sair da conta?' })).getByRole('button', { name: 'Sair' }));
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
  });
});
