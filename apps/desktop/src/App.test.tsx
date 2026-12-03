import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { DadosPorLoja } from '@central/lojas';
import { App } from './App.tsx';
import { PAGINAS } from './componentes/navegacao.ts';
import type { Servicos } from './servicos/afiliados.ts';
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
    carregarAcesso: vi.fn(async () => opcoes.acesso ?? { perfis: [PERFIL] }),
  };
  return auth;
}

const PERFIL = { id: '0b7f3c2e-1a2b-4c3d-8e9f-001122334455', nome: 'Parceira A', apelido: '@parceira', organizacaoId: 'org1' };

function servicosFalsos(op: { dados?: DadosPorLoja; disponivel?: boolean; segredo?: boolean; slugRepetido?: number } = {}) {
  let repetidos = op.slugRepetido ?? 0;
  const banco = {
    carregarAfiliados: vi.fn(async (): Promise<DadosPorLoja> => op.dados ?? {}),
    salvarAfiliados: vi.fn(async () => {}),
    criarOferta: vi.fn(async () => 'oferta-1'),
    criarLink: vi.fn(async (): Promise<'ok' | 'slug-repetido'> => (repetidos-- > 0 ? 'slug-repetido' : 'ok')),
  };
  const ponte = {
    disponivel: op.disponivel ?? false,
    abrirEncurtado: vi.fn(async () => 'https://www.amazon.com.br/Fone/dp/B0TESTE123?tag=outro-20'),
    shopeeLinkCurto: vi.fn(async () => 'https://s.shopee.com.br/AbC123'),
    segredoExiste: vi.fn(async () => op.segredo ?? false),
    gravarSegredo: vi.fn(async () => {}),
    apagarSegredo: vi.fn(async () => {}),
  };
  return { banco, ponte } satisfies Servicos;
}

async function abrirLogado(acesso?: Acesso, servicos = servicosFalsos()) {
  const auth = authFalsa({ acesso });
  render(<App auth={auth} servicos={servicos} />);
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
    render(<App auth={authFalsa({ logado: false })} servicos={servicosFalsos()} />);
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

// ---------- Etapa 5: links de afiliado e links curtos ----------

const ML = 'https://produto.mercadolivre.com.br/MLB-123456789-fone-_JM?matt_word=outro&matt_tool=1#reco';
const DADOS_ML: DadosPorLoja = { mercadolivre: { etiqueta: 'suaetiqueta', ferramenta: '12345678' } };

async function lerLink(link: string) {
  fireEvent.change(screen.getByLabelText('Link do produto'), { target: { value: link } });
  fireEvent.click(screen.getByRole('button', { name: 'Ler produto' }));
  return screen.findByLabelText('Nome do produto');
}

function painelCanal() {
  return within(screen.getByRole('tabpanel'));
}

describe('Nova oferta: ler o link', () => {
  it('Ler produto só liga com link de loja', async () => {
    await abrirLogado();
    const botao = screen.getByRole('button', { name: 'Ler produto' }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Link do produto'), { target: { value: 'https://www.kabum.com.br/produto/1' } });
    expect(botao.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Link do produto'), { target: { value: ML } });
    expect(botao.disabled).toBe(false);
  });

  it('mostra loja, código do produto e o link limpo', async () => {
    await abrirLogado();
    await lerLink(ML);
    expect(screen.getByRole('status').textContent).toContain('Mercado Livre · produto MLB123456789');
    expect(screen.getByText('https://produto.mercadolivre.com.br/MLB-123456789-fone-_JM')).toBeTruthy();
  });

  it('link encurtado é aberto pelo programa antes de ler', async () => {
    const servicos = servicosFalsos({ disponivel: true });
    await abrirLogado(undefined, servicos);
    await lerLink('https://amzn.to/3abc');
    expect(servicos.ponte.abrirEncurtado).toHaveBeenCalledWith('https://amzn.to/3abc');
    expect(screen.getByRole('status').textContent).toContain('Amazon · produto B0TESTE123');
  });

  it('fora do programa, encurtado pede o endereço da loja', async () => {
    await abrirLogado();
    fireEvent.change(screen.getByLabelText('Link do produto'), { target: { value: 'https://meli.la/abc' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ler produto' }));
    expect((await screen.findByText(/só abre dentro do programa/)).closest('[role=status]')).toBeTruthy();
  });

  it('o link colado continua lá depois de ir a Configurações e voltar', async () => {
    await abrirLogado();
    fireEvent.change(screen.getByLabelText('Link do produto'), { target: { value: ML } });
    irPara('Configurações');
    irPara('Nova oferta');
    expect((screen.getByLabelText('Link do produto') as HTMLInputElement).value).toBe(ML);
  });
});

describe('Nova oferta: link do canal', () => {
  it('sem dados de afiliado avisa e leva a Configurações', async () => {
    await abrirLogado();
    await lerLink(ML);
    expect(await painelCanal().findByText(/Faltam seus dados de afiliado da Mercado Livre/)).toBeTruthy();
    expect((painelCanal().getByRole('button', { name: 'Gerar link do Stories' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(painelCanal().getByRole('button', { name: 'Abrir Configurações' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Configurações' })).toBeTruthy();
  });

  it('pede o nome do produto e confere o preço', async () => {
    await abrirLogado(undefined, servicosFalsos({ dados: DADOS_ML }));
    await lerLink(ML);
    expect(await painelCanal().findByText(/Escreva o nome do produto/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone Bluetooth' } });
    fireEvent.change(screen.getByLabelText('Preço'), { target: { value: 'abc' } });
    expect(painelCanal().getByText(/Confira o preço/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Preço'), { target: { value: '189,90' } });
    fireEvent.change(screen.getByLabelText(/Cupom/), { target: { value: 'FONE10' } });
    expect(painelCanal().getByText('R$ 189,90 com o cupom FONE10 · Mercado Livre')).toBeTruthy();
    expect((painelCanal().getByRole('button', { name: 'Gerar link do Stories' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('gera o link curto do Stories com o afiliado da pessoa e grava oferta e link', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    const copiar = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: copiar }, configurable: true });
    await abrirLogado(undefined, servicos);
    await lerLink(ML);
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone Bluetooth' } });
    fireEvent.change(screen.getByLabelText('Preço'), { target: { value: '189,90' } });
    fireEvent.click(await painelCanal().findByRole('button', { name: 'Gerar link do Stories' }));

    const campo = (await painelCanal().findByLabelText('Link do Stories')) as HTMLInputElement;
    expect(campo.value).toMatch(/^https:\/\/central-parceiros-links\.steep-hall-a84b\.workers\.dev\/[a-z2-9]{5}-st$/);
    expect(servicos.banco.criarOferta).toHaveBeenCalledWith(PERFIL, {
      loja: 'mercadolivre',
      nome: 'Fone Bluetooth',
      urlProduto: 'https://produto.mercadolivre.com.br/MLB-123456789-fone-_JM',
      preco: 189.9,
      cupom: null,
    });
    expect(servicos.banco.criarLink).toHaveBeenCalledWith(PERFIL, {
      ofertaId: 'oferta-1',
      canal: 'stories',
      modo: 'redirecionado',
      urlAfiliada: 'https://produto.mercadolivre.com.br/MLB-123456789-fone-_JM?matt_word=suaetiqueta&matt_tool=12345678',
      idLoja: 'suaetiqueta',
      slug: campo.value.split('/').pop(),
    });

    fireEvent.click(painelCanal().getByRole('button', { name: 'Copiar' }));
    await waitFor(() => expect(copiar).toHaveBeenCalledWith(campo.value));
    expect(await painelCanal().findByRole('button', { name: 'Copiado' })).toBeTruthy();
  });

  it('outro canal do mesmo produto reaproveita a oferta e ganha código próprio', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await lerLink(ML);
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone' } });
    fireEvent.click(await painelCanal().findByRole('button', { name: 'Gerar link do Stories' }));
    await painelCanal().findByLabelText('Link do Stories');
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do WhatsApp' }));
    const wa = (await painelCanal().findByLabelText('Link do WhatsApp')) as HTMLInputElement;
    expect(wa.value).toMatch(/-wa$/);
    expect(servicos.banco.criarOferta).toHaveBeenCalledTimes(1);
    expect(servicos.banco.criarLink).toHaveBeenCalledTimes(2);
  });

  it('código repetido: sorteia outro sem criar outra oferta', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, slugRepetido: 1 });
    await abrirLogado(undefined, servicos);
    await lerLink(ML);
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone' } });
    fireEvent.click(await painelCanal().findByRole('button', { name: 'Gerar link do Stories' }));
    await painelCanal().findByLabelText('Link do Stories');
    expect(servicos.banco.criarLink).toHaveBeenCalledTimes(2);
    expect(servicos.banco.criarOferta).toHaveBeenCalledTimes(1);
  });

  it('Amazon é link direto com a tag do canal, sem código curto', async () => {
    const servicos = servicosFalsos({ dados: { amazon: { tag: 'suatag-20', tag_telegram: 'suatagtg-20' } } });
    await abrirLogado(undefined, servicos);
    await lerLink('https://www.amazon.com.br/Fone/dp/B0TESTE123/ref=x?tag=outro-20');
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Telegram' }));
    expect(painelCanal().getByText('Direto na Amazon')).toBeTruthy();
    fireEvent.click(await painelCanal().findByRole('button', { name: 'Gerar link do Telegram' }));
    const campo = (await painelCanal().findByLabelText('Link do Telegram')) as HTMLInputElement;
    expect(campo.value).toBe('https://www.amazon.com.br/dp/B0TESTE123?tag=suatagtg-20');
    expect(servicos.banco.criarLink).toHaveBeenCalledWith(PERFIL, expect.objectContaining({ modo: 'direto', slug: null, idLoja: 'suatagtg-20' }));
  });

  it('Shopee fora do programa avisa que a API só funciona no programa', async () => {
    await abrirLogado(undefined, servicosFalsos({ dados: { shopee: { app_id: '18300000000' } } }));
    await lerLink('https://shopee.com.br/Fone-i.123.456');
    expect(await painelCanal().findByText(/só funciona no programa instalado/)).toBeTruthy();
  });

  it('Shopee no programa: pede o link à API com canal e código nos sub_ids', async () => {
    const servicos = servicosFalsos({ dados: { shopee: { app_id: '18300000000' } }, disponivel: true, segredo: true });
    await abrirLogado(undefined, servicos);
    await lerLink('https://shopee.com.br/Fone-i.123.456?sp_atk=x');
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone' } });
    fireEvent.click(await painelCanal().findByRole('button', { name: 'Gerar link do Stories' }));
    const campo = (await painelCanal().findByLabelText('Link do Stories')) as HTMLInputElement;
    const slug = campo.value.split('/').pop()!;
    expect(servicos.ponte.shopeeLinkCurto).toHaveBeenCalledWith(PERFIL.id, '18300000000', 'https://shopee.com.br/Fone-i.123.456', [
      'stories',
      slug.replace('-', ''),
    ]);
    expect(servicos.banco.criarLink).toHaveBeenCalledWith(
      PERFIL,
      expect.objectContaining({ urlAfiliada: 'https://s.shopee.com.br/AbC123', idLoja: `stories-${slug.replace('-', '')}` }),
    );
  });

  it('Shopee sem a senha neste computador leva a Configurações', async () => {
    await abrirLogado(undefined, servicosFalsos({ dados: { shopee: { app_id: '18300000000' } }, disponivel: true, segredo: false }));
    await lerLink('https://shopee.com.br/Fone-i.123.456');
    expect(await painelCanal().findByText(/senha da API da Shopee não está guardada/)).toBeTruthy();
    expect(painelCanal().getByRole('button', { name: 'Abrir Configurações' })).toBeTruthy();
  });

  it('"já é o meu link de afiliado" usa o link colado, mesmo sem dados cadastrados', async () => {
    const servicos = servicosFalsos();
    await abrirLogado(undefined, servicos);
    await lerLink('https://shopee.com.br/Fone-i.123.456?utm_source=an_123');
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone' } });
    fireEvent.click(await painelCanal().findByLabelText(/já é o meu link de afiliado/));
    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do Stories' }));
    await painelCanal().findByLabelText('Link do Stories');
    expect(servicos.ponte.shopeeLinkCurto).not.toHaveBeenCalled();
    expect(servicos.banco.criarLink).toHaveBeenCalledWith(
      PERFIL,
      expect.objectContaining({ urlAfiliada: 'https://shopee.com.br/Fone-i.123.456?utm_source=an_123', idLoja: null }),
    );
  });

  it('erro do banco aparece em português e não mostra link', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    servicos.banco.criarOferta.mockRejectedValueOnce(new Error('Sem conexão com o servidor. Confira a internet e tente de novo.'));
    await abrirLogado(undefined, servicos);
    await lerLink(ML);
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone' } });
    fireEvent.click(await painelCanal().findByRole('button', { name: 'Gerar link do Stories' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Sem conexão');
    expect(painelCanal().queryByLabelText('Link do Stories')).toBeNull();
  });
});

describe('Configurações: lojas e afiliados', () => {
  it('lista as 4 lojas como pendentes', async () => {
    await abrirLogado();
    irPara('Configurações');
    const secao = within(await screen.findByRole('region', { name: /Lojas e afiliados/ }));
    for (const loja of ['Shopee', 'Amazon', 'Mercado Livre', 'Magalu']) expect(secao.getByRole('heading', { name: loja })).toBeTruthy();
    await waitFor(() => expect(secao.getAllByText('Pendente')).toHaveLength(4));
  });

  it('salva a tag da Amazon conferida e mostra como pronta', async () => {
    const servicos = servicosFalsos();
    await abrirLogado(undefined, servicos);
    irPara('Configurações');
    const editar = await screen.findByRole('button', { name: 'Editar Amazon' });
    await waitFor(() => expect((editar as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(editar);
    const dialogo = within(screen.getByRole('dialog', { name: 'Amazon · dados de afiliado' }));
    fireEvent.change(dialogo.getByLabelText('Tag de associado'), { target: { value: 'suatag' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Salvar' }));
    expect(dialogo.getByText('A tag termina com -20 (ex.: suatag-20).')).toBeTruthy();
    expect(servicos.banco.salvarAfiliados).not.toHaveBeenCalled();

    fireEvent.change(dialogo.getByLabelText('Tag de associado'), { target: { value: ' suatag-20 ' } });
    servicos.banco.carregarAfiliados.mockResolvedValue({ amazon: { tag: 'suatag-20' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(servicos.banco.salvarAfiliados).toHaveBeenCalledWith(PERFIL, 'amazon', { tag: 'suatag-20' }));
    expect(await screen.findByText('Pronta · suatag-20')).toBeTruthy();
  });

  it('Shopee: senha da API vai só para o Cofre, nunca para o banco', async () => {
    const servicos = servicosFalsos({ disponivel: true });
    await abrirLogado(undefined, servicos);
    irPara('Configurações');
    const editar = await screen.findByRole('button', { name: 'Editar Shopee' });
    await waitFor(() => expect((editar as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(editar);
    const dialogo = within(screen.getByRole('dialog', { name: 'Shopee · dados de afiliado' }));
    fireEvent.change(dialogo.getByLabelText('App ID da API'), { target: { value: '18300000000' } });
    fireEvent.change(dialogo.getByLabelText('Senha da API (Secret)'), { target: { value: 'segredo-de-teste' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(servicos.ponte.gravarSegredo).toHaveBeenCalledWith('shopee', PERFIL.id, 'segredo-de-teste'));
    expect(servicos.banco.salvarAfiliados).toHaveBeenCalledWith(PERFIL, 'shopee', { app_id: '18300000000' });
    expect(JSON.stringify(servicos.banco.salvarAfiliados.mock.calls)).not.toContain('segredo-de-teste');
  });

  it('fora do programa a senha da Shopee não tem campo', async () => {
    await abrirLogado();
    irPara('Configurações');
    const editar = await screen.findByRole('button', { name: 'Editar Shopee' });
    await waitFor(() => expect((editar as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(editar);
    const dialogo = within(screen.getByRole('dialog', { name: 'Shopee · dados de afiliado' }));
    expect(dialogo.queryByLabelText('Senha da API (Secret)')).toBeNull();
    expect(dialogo.getByText(/só pode ser guardada no programa instalado/)).toBeTruthy();
  });
});
