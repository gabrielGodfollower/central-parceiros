import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { DadosArte } from '@central/arte';
import type { DadosPorLoja } from '@central/lojas';
import { LINK_PENDENTE, calcularOferta, textoTelegram, textoWhatsApp } from '@central/nucleo';
import { App } from './App.tsx';
import { PAGINAS } from './componentes/navegacao.ts';
import type { EnvioTelegram, Servicos, StatusBot } from './servicos/afiliados.ts';
import { explicarErroLogin, type Acesso, type Autenticacao, type Usuario } from './servicos/autenticacao.ts';
import type { EnvioCelular, OfertaDaFila } from './servicos/celular.ts';
import { criarFila } from './servicos/fila.ts';
import { DADOS_VAZIOS, type DadosPerfil, type DestinoLinha } from './servicos/painel.ts';

const ENDERECO_CELULAR = 'https://links.exemplo.com/c/Ab3_kQ9-xYz12345678901';
const ENDERECO_FILA = 'https://links.exemplo.com/f/Fi1_kQ9-xYz12345678901';

// jsdom não implementa showModal/close do <dialog> nem URL.createObjectURL.
let urls = 0;
beforeAll(() => {
  URL.createObjectURL = () => `blob:previa-${++urls}`;
  URL.revokeObjectURL = () => undefined;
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

function servicosFalsos(
  op: {
    dados?: DadosPorLoja;
    disponivel?: boolean;
    segredo?: boolean;
    slugRepetido?: number;
    destinos?: DestinoLinha[];
    painel?: DadosPerfil;
    token?: boolean;
    statusBot?: StatusBot;
    envio?: EnvioTelegram;
  } = {},
) {
  let repetidos = op.slugRepetido ?? 0;
  let token = op.token ?? false;
  let links = 0;
  let imagens = 0;
  const destinos: DestinoLinha[] = structuredClone(op.destinos ?? []);
  const banco = {
    carregarAfiliados: vi.fn(async (): Promise<DadosPorLoja> => op.dados ?? {}),
    salvarAfiliados: vi.fn(async () => {}),
    criarOferta: vi.fn(async () => 'oferta-1'),
    criarLink: vi.fn(async (): Promise<{ id: string } | 'slug-repetido'> => (repetidos-- > 0 ? 'slug-repetido' : { id: `link-${++links}` })),
    carregarDados: vi.fn(async (): Promise<DadosPerfil> => structuredClone(op.painel ?? DADOS_VAZIOS)),
    listarDestinos: vi.fn(async () => structuredClone(destinos)),
    criarDestino: vi.fn(async (_perfil: unknown, tipo: DestinoLinha['tipo'], nome: string) => {
      const d: DestinoLinha = { id: `destino-${destinos.length + 1}`, tipo, nome: nome.trim(), ativo: true };
      destinos.push(d);
      return { ...d };
    }),
    desativarDestino: vi.fn(async (_perfil: unknown, id: string) => {
      const d = destinos.find((x) => x.id === id);
      if (d) d.ativo = false;
    }),
    registrarPublicacoes: vi.fn(async () => {}),
    ligarBot: vi.fn(async (_perfil: unknown, id: string, chat: string | null) => {
      const d = destinos.find((x) => x.id === id);
      if (d) d.chat = chat;
    }),
    registrarEnvio: vi.fn(async () => {}),
  };
  const ponte = {
    disponivel: op.disponivel ?? false,
    abrirEncurtado: vi.fn(async () => 'https://www.amazon.com.br/Fone/dp/B0TESTE123?tag=outro-20'),
    lerPagina: vi.fn(async (): Promise<string> => {
      throw new Error('sem rede no teste');
    }),
    baixarFoto: vi.fn(async (): Promise<Blob> => {
      throw new Error('sem rede no teste');
    }),
    shopeeLinkCurto: vi.fn(async () => 'https://s.shopee.com.br/AbC123'),
    segredoExiste: vi.fn(async () => op.segredo ?? false),
    gravarSegredo: vi.fn(async () => {}),
    apagarSegredo: vi.fn(async () => {}),
    salvarArte: vi.fn(async (nome: string) => ({ caminho: `C:\\Users\\p\\Pictures\\Vitrine Studio\\${nome}.png`, arquivo: `${nome}.png` })),
    mostrarArte: vi.fn(async () => {}),
    telegramGravarToken: vi.fn(async () => {
      token = true;
    }),
    telegramTokenExiste: vi.fn(async () => token),
    telegramApagarToken: vi.fn(async () => {
      token = false;
    }),
    telegramConferir: vi.fn(async (_perfil: string, canal: string): Promise<{ canal: string; status: StatusBot }> => ({
      canal: canal.startsWith('@') ? canal : `@${canal.replace(/^(https?:\/\/)?t\.me\//, '')}`,
      status: op.statusBot ?? { bot: '@josebot', canal: 'Achadinhos da José', canalPublico: '@achadinhos_da_jose', administrador: true, podePublicar: true },
    })),
    telegramPublicar: vi.fn(async (): Promise<EnvioTelegram> => op.envio ?? { resultado: 'publicado', mensagem: 42, endereco: 'https://t.me/achadinhos_da_jose/42' }),
  };
  const arte = {
    svg: vi.fn(async (d: DadosArte) => `<svg data-formato="${d.formato}"/>`),
    png: vi.fn(async () => new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1])),
    prepararFoto: vi.fn(async (f: Blob) => {
      if (!f.type.startsWith('image/')) throw new Error('Esse arquivo não é uma imagem. Use JPG, PNG ou WebP.');
      return { src: 'data:image/jpeg;base64,AAAA', largura: 800, altura: 600 };
    }),
  };
  const celular = {
    enviar: vi.fn(async (_envio: EnvioCelular) => ({ endereco: ENDERECO_CELULAR, expiraEm: new Date('2026-12-04T21:00:00Z') })),
    enviarImagem: vi.fn(async (_png: Uint8Array<ArrayBuffer>) => ({ codigo: `Img${String(++imagens).padStart(19, '0')}`, expiraEm: new Date(Date.now() + 24 * 60 * 60 * 1000) })),
    enviarFila: vi.fn(async (_ofertas: OfertaDaFila[]) => ({ endereco: ENDERECO_FILA, expiraEm: new Date(Date.now() + 24 * 60 * 60 * 1000) })),
  };
  const fila = criarFila(() => localStorage);
  return { banco, ponte, arte, celular, fila } satisfies Servicos;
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
    expect(await screen.findByText('Ainda sem cliques')).toBeTruthy();
    expect(screen.getAllByText('0', { selector: '.metrica strong' })).toHaveLength(4);
  });

  it('dashboard soma os cliques do banco e mostra a oferta que mais rendeu', async () => {
    const agora = new Date();
    const painel: DadosPerfil = {
      ...DADOS_VAZIOS,
      ofertas: [{ id: 'o1', nome: 'Fone Bluetooth', loja: 'mercadolivre', preco: 189.9, precoAnterior: null, cupom: null, criadoEm: agora.toISOString() }],
      links: [{ id: 'l1', ofertaId: 'o1', canal: 'stories', modo: 'redirecionado', slug: 'abcde-st', urlAfiliada: '', criadoEm: agora.toISOString() }],
      destinos: [{ id: 'd1', tipo: 'stories', nome: 'Stories do Instagram', ativo: true }],
      cliques: Array.from({ length: 12 }, () => ({ linkId: 'l1', ocorridoEm: agora.toISOString() })),
    };
    await abrirLogado(undefined, servicosFalsos({ painel }));
    irPara('Dashboard');
    const resumo = await screen.findByRole('region', { name: 'Resumo' });
    await waitFor(() => expect(within(resumo).getByText('12')).toBeTruthy());
    expect(await screen.findByText('Fone Bluetooth', { selector: '.ranking span' })).toBeTruthy();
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
    expect(screen.getByText('Marcar onde publiquei')).toBeTruthy();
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
  it('Bot do Telegram abre o diálogo legível e fecha pelo botão', async () => {
    await abrirLogado();
    irPara('Canais');
    fireEvent.click(await screen.findByRole('button', { name: 'Como funciona o bot do Telegram' }));
    const dialogo = screen.getByRole('dialog', { name: 'Bot do Telegram' });
    expect(dialogo.hasAttribute('open')).toBe(true);
    expect(dialogo.className).toBe('dialogo');
    expect(within(dialogo).getByText(/Cofre do Windows deste/)).toBeTruthy();
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Entendi' }));
    await waitFor(() => expect(dialogo.hasAttribute('open')).toBe(false));
  });

  it('Esc (cancel) fecha o diálogo', async () => {
    await abrirLogado();
    irPara('Canais');
    fireEvent.click(await screen.findByRole('button', { name: 'Como funciona o bot do Telegram' }));
    const dialogo = screen.getByRole('dialog', { name: 'Bot do Telegram' });
    fireEvent(dialogo, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(dialogo.hasAttribute('open')).toBe(false));
  });

  it('adiciona e remove um grupo do WhatsApp', async () => {
    const servicos = servicosFalsos();
    await abrirLogado(undefined, servicos);
    irPara('Canais');
    const whatsapp = within(await screen.findByRole('region', { name: 'WhatsApp' }));
    expect(whatsapp.getByText('Nenhum grupo cadastrado ainda.')).toBeTruthy();
    fireEvent.click(whatsapp.getByRole('button', { name: 'Adicionar grupo' }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Adicionar grupo' }));
    fireEvent.change(dialogo.getByLabelText('Nome'), { target: { value: '  Ofertas da Ana  ' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Salvar' }));
    expect(await whatsapp.findByRole('heading', { name: 'Ofertas da Ana' })).toBeTruthy();
    expect(servicos.banco.criarDestino).toHaveBeenCalledWith(PERFIL, 'whatsapp', '  Ofertas da Ana  ');
    fireEvent.click(whatsapp.getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(whatsapp.queryByRole('heading', { name: 'Ofertas da Ana' })).toBeNull());
    expect(servicos.banco.desativarDestino).toHaveBeenCalledWith(PERFIL, 'destino-1');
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
const ML_AFILIADO = 'https://produto.mercadolivre.com.br/MLB-123456789-fone-_JM?matt_word=suaetiqueta&matt_tool=12345678';
// Magalu passa pelo link curto (conta os cliques); o Mercado Livre vai direto.
const MAGALU = 'https://www.magazinevoce.com.br/magazineoutro/fone-bluetooth/p/abc123de/el/fobt/?promoter_id=999&partner_id=1';
const DADOS_MAGALU: DadosPorLoja = { magalu: { promoter: '1234567', partner: '3440' } };
const MAGALU_AFILIADO =
  'https://www.magazineluiza.com.br/fone-bluetooth/p/abc123de/el/fobt/?seller_id=magazineluiza&partner_id=3440&promoter_id=1234567&utm_source=divulgador&utm_medium=magalu&utm_campaign=1234567';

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
    expect(screen.getAllByRole('status')[0]!.textContent).toContain('Amazon · produto B0TESTE123');
  });

  it('Ler produto abre a página e preenche nome, preço, preço antes e foto', async () => {
    const servicos = servicosFalsos({ disponivel: true });
    servicos.ponte.lerPagina.mockResolvedValueOnce(
      '<span id="productTitle"> Air Fryer 4L </span><div id="corePriceDisplay_desktop_feature_div"><span class="a-price priceToPay"><span class="a-offscreen">R$ 279,90</span></span>' +
        '<span class="basisPrice">De: <span class="a-price a-text-price" data-a-strike="true"><span class="a-offscreen">R$ 399,90</span></span></span></div>' +
        '<img data-old-hires="https://m.media-amazon.com/images/I/a.jpg" id="landingImage">',
    );
    servicos.ponte.baixarFoto.mockResolvedValueOnce(new Blob(['x'], { type: 'image/jpeg' }));
    await abrirLogado(undefined, servicos);
    await lerLink('https://www.amazon.com.br/dp/B0TESTE123?tag=outro-20');
    expect(await screen.findByLabelText('Dados da página')).toBeTruthy();
    expect(servicos.ponte.lerPagina).toHaveBeenCalledWith('https://www.amazon.com.br/dp/B0TESTE123');
    expect(servicos.ponte.baixarFoto).toHaveBeenCalledWith('https://m.media-amazon.com/images/I/a.jpg');
    expect((screen.getByLabelText('Nome do produto') as HTMLInputElement).value).toBe('Air Fryer 4L');
    expect((screen.getByLabelText('Preço') as HTMLInputElement).value).toBe('279,90');
    expect((screen.getByLabelText('Preço antes') as HTMLInputElement).value).toBe('399,90');
    expect(screen.getByLabelText('Dados da página').textContent).toContain('nome, preço, preço antes, foto');
  });

  it('página que não abre só avisa para preencher à mão', async () => {
    const servicos = servicosFalsos({ disponivel: true });
    servicos.ponte.lerPagina.mockRejectedValueOnce(new Error('A loja não deixou ler a página agora (resposta 503).'));
    await abrirLogado(undefined, servicos);
    await lerLink(ML);
    expect((await screen.findByLabelText('Dados da página')).textContent).toContain('Preencha o produto à mão');
    expect((screen.getByLabelText('Nome do produto') as HTMLInputElement).value).toBe('');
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
    expect(await painelCanal().findByText(/Faltam seus dados de afiliado do Mercado Livre/)).toBeTruthy();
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
    const servicos = servicosFalsos({ dados: DADOS_MAGALU });
    const copiar = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: copiar }, configurable: true });
    await abrirLogado(undefined, servicos);
    await lerLink(MAGALU);
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone Bluetooth' } });
    fireEvent.change(screen.getByLabelText('Preço'), { target: { value: '189,90' } });
    fireEvent.click(await painelCanal().findByRole('button', { name: 'Gerar link do Stories' }));

    const campo = (await painelCanal().findByLabelText('Link do Stories')) as HTMLInputElement;
    expect(campo.value).toMatch(/^https:\/\/central-parceiros-links\.steep-hall-a84b\.workers\.dev\/[a-z2-9]{5}-st$/);
    expect(servicos.banco.criarOferta).toHaveBeenCalledWith(PERFIL, {
      loja: 'magalu',
      nome: 'Fone Bluetooth',
      urlProduto: 'https://www.magazineluiza.com.br/fone-bluetooth/p/abc123de/el/fobt/?seller_id=magazineluiza',
      preco: 189.9,
      precoAnterior: null,
      cupom: null,
    });
    expect(servicos.banco.criarLink).toHaveBeenCalledWith(PERFIL, {
      ofertaId: 'oferta-1',
      canal: 'stories',
      modo: 'redirecionado',
      urlAfiliada: MAGALU_AFILIADO,
      idLoja: '1234567',
      slug: campo.value.split('/').pop(),
    });

    fireEvent.click(painelCanal().getByRole('button', { name: 'Copiar' }));
    await waitFor(() => expect(copiar).toHaveBeenCalledWith(campo.value));
    expect(await painelCanal().findByRole('button', { name: 'Copiado' })).toBeTruthy();
  });

  it('Mercado Livre é link direto com a etiqueta do canal, sem código curto', async () => {
    const servicos = servicosFalsos({ dados: { mercadolivre: { ...DADOS_ML.mercadolivre!, etiqueta_whatsapp: 'suaetiquetawa' } } });
    await abrirLogado(undefined, servicos);
    await lerLink(ML);
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone' } });
    expect(await painelCanal().findByText('Vai direto para a loja')).toBeTruthy();
    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do Stories' }));
    expect(((await painelCanal().findByLabelText('Link do Stories')) as HTMLInputElement).value).toBe(ML_AFILIADO);
    expect(painelCanal().getByText(/As regras do Mercado Livre não deixam o link passar pelo link curto/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do WhatsApp' }));
    expect(((await painelCanal().findByLabelText('Link do WhatsApp')) as HTMLInputElement).value).toBe(
      ML_AFILIADO.replace('suaetiqueta', 'suaetiquetawa'),
    );
    expect(servicos.banco.criarLink).toHaveBeenLastCalledWith(PERFIL, expect.objectContaining({ modo: 'direto', slug: null, idLoja: 'suaetiquetawa' }));
  });

  it('outro canal do mesmo produto reaproveita a oferta e ganha código próprio', async () => {
    const servicos = servicosFalsos({ dados: DADOS_MAGALU });
    await abrirLogado(undefined, servicos);
    await lerLink(MAGALU);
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
    expect(painelCanal().getByText('Vai direto para a loja')).toBeTruthy();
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

  it('Shopee no programa: link direto da API, com canal e código da publicação nos sub_ids', async () => {
    const servicos = servicosFalsos({ dados: { shopee: { app_id: '18300000000' } }, disponivel: true, segredo: true });
    await abrirLogado(undefined, servicos);
    await lerLink('https://shopee.com.br/Fone-i.123.456?sp_atk=x');
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone' } });
    fireEvent.click(await painelCanal().findByRole('button', { name: 'Gerar link do Stories' }));
    const campo = (await painelCanal().findByLabelText('Link do Stories')) as HTMLInputElement;
    expect(campo.value).toBe('https://s.shopee.com.br/AbC123');
    const subIds = (servicos.ponte.shopeeLinkCurto.mock.lastCall as unknown as [string, string, string, string[]])[3];
    expect(servicos.ponte.shopeeLinkCurto).toHaveBeenCalledWith(PERFIL.id, '18300000000', 'https://shopee.com.br/Fone-i.123.456', subIds);
    expect(subIds[0]).toBe('stories');
    expect(subIds[1]).toMatch(/^[a-z2-9]{5}st$/);
    expect(servicos.banco.criarLink).toHaveBeenCalledWith(
      PERFIL,
      expect.objectContaining({ modo: 'direto', slug: null, urlAfiliada: 'https://s.shopee.com.br/AbC123', idLoja: subIds.join('-') }),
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

  it('Shein: usa o link do painel dela dentro do link curto, sem nada em Configurações', async () => {
    const servicos = servicosFalsos();
    await abrirLogado(undefined, servicos);
    await lerLink('https://shein.top/abc123');
    expect(screen.getByText(/Shein · o link colado vai como está/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Vestido midi' } });
    expect(await painelCanal().findByText(/Na Shein, o link de afiliado só sai do painel da loja/)).toBeTruthy();
    expect(painelCanal().queryByLabelText(/já é o meu link de afiliado/)).toBeNull();
    expect(painelCanal().queryByText(/não dá comissão/)).toBeNull();
    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do Stories' }));
    const campo = (await painelCanal().findByLabelText('Link do Stories')) as HTMLInputElement;
    expect(campo.value).toMatch(/\/[a-z2-9]{5}-st$/);
    expect(servicos.banco.criarOferta).toHaveBeenCalledWith(PERFIL, expect.objectContaining({ loja: 'shein', urlProduto: 'https://shein.top/abc123' }));
    expect(servicos.banco.criarLink).toHaveBeenCalledWith(
      PERFIL,
      expect.objectContaining({ modo: 'redirecionado', urlAfiliada: 'https://shein.top/abc123', idLoja: null, slug: campo.value.split('/').pop() }),
    );
  });

  it('Shein: link comum do site avisa que não dá comissão (antes e depois de gerar)', async () => {
    const servicos = servicosFalsos();
    await abrirLogado(undefined, servicos);
    await lerLink('https://br.shein.com/Vestido-Midi-p-12345678.html');
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Vestido midi' } });
    expect(await painelCanal().findByText(/parece o link comum do site da Shein/)).toBeTruthy();
    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do Stories' }));
    await painelCanal().findByLabelText('Link do Stories');
    expect(painelCanal().getByText(/parece o link comum do site da Shein/)).toBeTruthy();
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

// ---------- Etapa 6: textos e artes ----------

async function preencherProduto(op: { nome?: string; preco?: string; antes?: string; cupom?: string; link?: string } = {}) {
  await lerLink(op.link ?? ML);
  fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: op.nome ?? 'Fone Bluetooth' } });
  fireEvent.change(screen.getByLabelText('Preço'), { target: { value: op.preco ?? '189,90' } });
  fireEvent.change(screen.getByLabelText('Preço antes'), { target: { value: op.antes ?? '299' } });
  fireEvent.change(screen.getByLabelText(/Cupom/), { target: { value: op.cupom ?? 'FONE10' } });
}

const CALCULO = calcularOferta({ nome: 'Fone Bluetooth', loja: 'mercadolivre', preco: 189.9, precoAnterior: 299, cupom: 'FONE10' });
const CALCULO_MAGALU = calcularOferta({ nome: 'Fone Bluetooth', loja: 'magalu', preco: 189.9, precoAnterior: 299, cupom: 'FONE10' });
const ultimaArte = (servicos: ReturnType<typeof servicosFalsos>) => servicos.arte.svg.mock.lastCall![0];
const IMAGEM_PNG = () => new File(['png'], 'foto.png', { type: 'image/png' });

describe('Nova oferta: arte e texto', () => {
  it('a prévia é a arte de verdade, com o mesmo cálculo de preço, cupom e desconto', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.change(screen.getByLabelText('Sua frase (opcional)'), { target: { value: 'Uso todo dia' } });
    const arte = await screen.findByRole('img', { name: /Fone Bluetooth/ });
    expect(arte.getAttribute('alt')).toContain('36% OFF');
    expect(arte.getAttribute('alt')).toContain('Publicidade · link de afiliada');
    await waitFor(() => expect(ultimaArte(servicos).frase).toBe('Uso todo dia'));
    expect(ultimaArte(servicos)).toMatchObject({ formato: 'story', modelo: 'estudio', cabecalho: 'Ofertas da @parceira', imagem: null, calculo: CALCULO });
    expect(painelCanal().getByText('R$ 189,90 com o cupom FONE10 · 36% OFF · Mercado Livre')).toBeTruthy();
  });

  it('Amazon: preço normal, sem avisos de regra nem declaração', async () => {
    const servicos = servicosFalsos({ dados: { amazon: { tag: 'suatag-20' } } });
    await abrirLogado(undefined, servicos);
    await preencherProduto({ link: 'https://www.amazon.com.br/Fone/dp/B0TESTE123' });
    expect(screen.queryByText(/Regra da Amazon/)).toBeNull();
    const arte = await screen.findByRole('img', { name: /Fone Bluetooth/ });
    expect(arte.getAttribute('alt')).toContain('36% OFF');
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    const texto = (painelCanal().getByLabelText('Texto do WhatsApp') as HTMLTextAreaElement).value;
    expect(texto).toContain('*R$ 189,90* com o cupom *FONE10*');
    expect(texto).not.toContain('Programa de Associados');
  });

  it('nenhuma loja mostra aviso de regra na tela', async () => {
    await abrirLogado(undefined, servicosFalsos({ dados: { shopee: { app_id: '18300000000' } } }));
    await lerLink('https://shopee.com.br/Fone-i.123.456');
    expect(screen.queryByText(/Regra da/)).toBeNull();
  });

  it('modelo Editorial e as abas de WhatsApp e Telegram usam a arte de feed, sem a frase', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.click(screen.getByRole('button', { name: 'Editorial' }));
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    await waitFor(() => expect(ultimaArte(servicos)).toMatchObject({ formato: 'feed', modelo: 'editorial', frase: null }));
    expect(screen.getByText('1200 × 1000')).toBeTruthy();
  });

  it('sem preço conferido a arte não sai e o botão explica', async () => {
    await abrirLogado(undefined, servicosFalsos({ dados: DADOS_ML }));
    await lerLink(ML);
    const salvar = painelCanal().getByRole('button', { name: 'Salvar story em PNG' }) as HTMLButtonElement;
    expect(salvar.disabled).toBe(true);
    expect(salvar.title).toBe('Escreva o nome do produto.');
    fireEvent.change(screen.getByLabelText('Nome do produto'), { target: { value: 'Fone' } });
    fireEvent.change(screen.getByLabelText('Preço antes'), { target: { value: 'xyz' } });
    expect(salvar.disabled).toBe(true);
    expect(painelCanal().getByText(/Confira o preço antes/)).toBeTruthy();
    expect(screen.getByText('Confira os preços para desenhar a arte.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Preço antes'), { target: { value: '' } });
    expect(salvar.disabled).toBe(false);
  });

  it('texto do WhatsApp sai pronto, recebe o link gerado e copia', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    const copiar = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: copiar }, configurable: true });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    const texto = painelCanal().getByLabelText('Texto do WhatsApp') as HTMLTextAreaElement;
    expect(texto.value).toBe(textoWhatsApp(CALCULO, null));
    expect(texto.value).toContain(LINK_PENDENTE);
    expect((painelCanal().getByRole('button', { name: 'Copiar texto' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do WhatsApp' }));
    const link = ((await painelCanal().findByLabelText('Link do WhatsApp')) as HTMLTextAreaElement).value;
    expect(link).toBe(ML_AFILIADO);
    expect(texto.value).toBe(textoWhatsApp(CALCULO, link));

    fireEvent.click(painelCanal().getByRole('button', { name: 'Copiar texto' }));
    await waitFor(() => expect(copiar).toHaveBeenCalledWith(texto.value));
    expect(await painelCanal().findByRole('button', { name: 'Texto copiado' })).toBeTruthy();
    expect(servicos.banco.criarOferta).toHaveBeenCalledWith(PERFIL, expect.objectContaining({ preco: 189.9, precoAnterior: 299, cupom: 'FONE10' }));
  });

  it('texto editado continua editado, ganha o link novo e volta ao automático', async () => {
    await abrirLogado(undefined, servicosFalsos({ dados: DADOS_MAGALU }));
    await preencherProduto({ link: MAGALU });
    fireEvent.click(screen.getByRole('tab', { name: 'Telegram' }));
    const texto = painelCanal().getByLabelText('Texto do Telegram') as HTMLTextAreaElement;
    expect(texto.value).toBe(textoTelegram(CALCULO_MAGALU, null));
    expect(texto.value).toContain('(de R$ 299,00, 36% OFF)');
    fireEvent.change(texto, { target: { value: `Achei barato!\n👉 ${LINK_PENDENTE}` } });

    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do Telegram' }));
    const link = ((await painelCanal().findByLabelText('Link do Telegram')) as HTMLTextAreaElement).value;
    expect(texto.value).toBe(`Achei barato!\n👉 ${link}`);

    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar outro link para Telegram' }));
    await waitFor(() => expect((painelCanal().getByLabelText('Link do Telegram') as HTMLTextAreaElement).value).not.toBe(link));
    const outro = (painelCanal().getByLabelText('Link do Telegram') as HTMLTextAreaElement).value;
    expect(texto.value).toBe(`Achei barato!\n👉 ${outro}`);

    fireEvent.click(painelCanal().getByRole('button', { name: 'Voltar ao texto automático' }));
    expect(texto.value).toBe(textoTelegram(CALCULO_MAGALU, outro));
  });

  it('no programa, salva o story na pasta Imagens e mostra na pasta', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, disponivel: true });
    await abrirLogado(undefined, servicos);
    await preencherProduto({ nome: 'Fone Bluetooth XT-500' });
    fireEvent.click(painelCanal().getByRole('button', { name: 'Salvar story em PNG' }));
    const salvo = await painelCanal().findByText(/Salvo em Imagens › Vitrine Studio/);
    expect(salvo.closest('[role=status]')?.textContent).toContain('fone-bluetooth-xt-500-story.png');
    expect(servicos.arte.png).toHaveBeenCalledWith(expect.objectContaining({ formato: 'story' }));
    expect(servicos.ponte.salvarArte).toHaveBeenCalledWith('fone-bluetooth-xt-500-story', expect.any(Uint8Array));
    fireEvent.click(painelCanal().getByRole('button', { name: 'Mostrar na pasta' }));
    expect(servicos.ponte.mostrarArte).toHaveBeenCalledWith('fone-bluetooth-xt-500-story.png');
  });

  it('fora do programa, salvar baixa o arquivo pelo navegador', async () => {
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    fireEvent.click(painelCanal().getByRole('button', { name: 'Salvar arte em PNG' }));
    expect(await painelCanal().findByText('fone-bluetooth-feed.png')).toBeTruthy();
    expect((clique.mock.contexts[0] as HTMLAnchorElement).download).toBe('fone-bluetooth-feed.png');
    expect(servicos.ponte.salvarArte).not.toHaveBeenCalled();
    clique.mockRestore();
  });

  it('erro ao salvar aparece em português', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, disponivel: true });
    servicos.ponte.salvarArte.mockRejectedValueOnce(new Error('Não consegui gravar a arte: disco cheio'));
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.click(painelCanal().getByRole('button', { name: 'Salvar story em PNG' }));
    expect((await painelCanal().findByRole('alert')).textContent).toBe('Não consegui gravar a arte: disco cheio');
  });

  it('copiar arte manda o PNG para a área de transferência', async () => {
    const escrever = vi.fn(async (_itens: unknown[]) => {});
    Object.defineProperty(navigator, 'clipboard', { value: { write: escrever, writeText: vi.fn() }, configurable: true });
    class ItemFalso {
      constructor(public dados: Record<string, Promise<Blob>>) {}
    }
    vi.stubGlobal('ClipboardItem', ItemFalso);
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    fireEvent.click(painelCanal().getByRole('button', { name: 'Copiar arte' }));
    expect((await painelCanal().findByText(/Arte copiada/)).textContent).toContain('cole com Ctrl+V');
    const item = escrever.mock.calls[0]![0][0] as ItemFalso;
    const blob = await item.dados['image/png']!;
    expect(blob.type).toBe('image/png');
    vi.unstubAllGlobals();
  });

  it('copiar arte sem suporte da área de transferência sugere salvar', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn() }, configurable: true });
    await abrirLogado(undefined, servicosFalsos({ dados: DADOS_ML }));
    await preencherProduto();
    fireEvent.click(painelCanal().getByRole('button', { name: 'Copiar arte' }));
    expect((await painelCanal().findByRole('alert')).textContent).toContain('Use “Salvar story em PNG”');
  });
});

describe('Nova oferta: foto do produto', () => {
  it('escolher arquivo põe a foto na arte e na miniatura; remover tira', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.change(screen.getByLabelText('Foto do produto'), { target: { files: [IMAGEM_PNG()] } });
    expect(await painelCanal().findByRole('button', { name: 'Trocar foto' })).toBeTruthy();
    expect(servicos.arte.prepararFoto).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(ultimaArte(servicos).imagem).toEqual({ src: 'data:image/jpeg;base64,AAAA', largura: 800, altura: 600 }));
    expect(document.querySelector('.miniatura img')?.getAttribute('src')).toBe('data:image/jpeg;base64,AAAA');
    fireEvent.click(painelCanal().getByRole('button', { name: 'Remover foto' }));
    await waitFor(() => expect(ultimaArte(servicos).imagem).toBeNull());
    expect(painelCanal().getByRole('button', { name: 'Escolher foto' })).toBeTruthy();
  });

  it('Ctrl+V com imagem copiada vira a foto; texto colado num campo continua sendo texto', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.paste(screen.getByLabelText('Nome do produto'), { clipboardData: { files: [IMAGEM_PNG()], types: ['Files', 'text/plain'] } });
    expect(servicos.arte.prepararFoto).not.toHaveBeenCalled();
    fireEvent.paste(document, { clipboardData: { files: [IMAGEM_PNG()], types: ['Files'] } });
    expect(await painelCanal().findByRole('button', { name: 'Trocar foto' })).toBeTruthy();
    expect(servicos.arte.prepararFoto).toHaveBeenCalledTimes(1);
  });

  it('arrastar a imagem para a tela também vale', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.drop(screen.getByRole('heading', { level: 1, name: 'Nova oferta' }), { dataTransfer: { files: [IMAGEM_PNG()], types: ['Files'] } });
    expect(await painelCanal().findByRole('button', { name: 'Trocar foto' })).toBeTruthy();
  });

  it('arquivo que não é imagem mostra o motivo', async () => {
    await abrirLogado(undefined, servicosFalsos({ dados: DADOS_ML }));
    await preencherProduto();
    fireEvent.change(screen.getByLabelText('Foto do produto'), { target: { files: [new File(['x'], 'nota.txt', { type: 'text/plain' })] } });
    expect((await painelCanal().findByRole('alert')).textContent).toBe('Esse arquivo não é uma imagem. Use JPG, PNG ou WebP.');
  });

  it('colar outro link de produto limpa foto e textos', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    fireEvent.change(screen.getByLabelText('Foto do produto'), { target: { files: [IMAGEM_PNG()] } });
    await painelCanal().findByRole('button', { name: 'Trocar foto' });
    fireEvent.change(screen.getByLabelText('Link do produto'), { target: { value: 'https://produto.mercadolivre.com.br/MLB-987654321-outro' } });
    expect(painelCanal().queryByRole('button', { name: 'Trocar foto' })).toBeNull();
    expect(document.querySelector('.miniatura img')).toBeNull();
  });
});

describe('Nova oferta: abrir no celular', () => {
  async function gerarLinkStories() {
    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do Stories' }));
    return ((await painelCanal().findByLabelText('Link do Stories')) as HTMLTextAreaElement).value;
  }
  const botaoCelular = () => painelCanal().getByRole('button', { name: 'Abrir no celular' }) as HTMLButtonElement;

  it('só libera depois de gerar o link do Stories (a página leva o link do adesivo)', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    expect(botaoCelular().disabled).toBe(true);
    expect(botaoCelular().title).toContain('Gere o link do Stories antes');
    expect(painelCanal().getByText(/Gere o link do Stories para abrir o story no celular/)).toBeTruthy();
    await gerarLinkStories();
    expect(botaoCelular().disabled).toBe(false);
    expect(painelCanal().queryByText(/Gere o link do Stories para abrir o story no celular/)).toBeNull();
  });

  it('manda o story com o link do adesivo e mostra o QR code com o endereço', async () => {
    const copiar = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: copiar }, configurable: true });
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto({ nome: 'Fone Bluetooth XT-500' });
    const link = await gerarLinkStories();
    fireEvent.click(botaoCelular());

    const dialogo = within(await screen.findByRole('dialog', { name: 'Abrir no celular' }));
    expect(servicos.arte.png).toHaveBeenCalledWith(expect.objectContaining({ formato: 'story' }));
    expect(servicos.celular.enviar).toHaveBeenCalledWith({ png: expect.any(Uint8Array), link, nome: 'fone-bluetooth-xt-500-story' });
    const qr = dialogo.getByRole('img', { name: 'QR code da página do story no celular' });
    expect(qr.querySelector('path')?.getAttribute('d')).toMatch(/^M\d+ \d+h\d+v1h-\d+z/);
    expect((dialogo.getByLabelText('Endereço da página no celular') as HTMLTextAreaElement).value).toBe(ENDERECO_CELULAR);
    expect(dialogo.getByText(/Vale por 24 horas, até 04\/12/)).toBeTruthy();

    fireEvent.click(dialogo.getByRole('button', { name: 'Copiar link para a parceira' }));
    await waitFor(() => expect(copiar).toHaveBeenCalledWith(ENDERECO_CELULAR));
    expect(await dialogo.findByRole('button', { name: 'Link copiado' })).toBeTruthy();
  });

  it('reabrir com a mesma arte não manda de novo; mudar a arte manda outra', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-03T21:05:00Z') });
    try {
      await abrirLogado(undefined, servicos);
      await preencherProduto();
      await gerarLinkStories();
      fireEvent.click(botaoCelular());
      const dialogo = within(await screen.findByRole('dialog', { name: 'Abrir no celular' }));
      fireEvent.click(dialogo.getByRole('button', { name: 'Pronto' }));
      fireEvent.click(botaoCelular());
      await screen.findByRole('dialog', { name: 'Abrir no celular' });
      expect(servicos.celular.enviar).toHaveBeenCalledTimes(1);

      fireEvent.click(within(screen.getByRole('dialog', { name: 'Abrir no celular' })).getByRole('button', { name: 'Pronto' }));
      fireEvent.change(screen.getByLabelText('Sua frase (opcional)'), { target: { value: 'Uso todo dia' } });
      await waitFor(() => expect(botaoCelular().disabled).toBe(false));
      fireEvent.click(botaoCelular());
      await waitFor(() => expect(servicos.celular.enviar).toHaveBeenCalledTimes(2));
    } finally {
      vi.useRealTimers();
    }
  });

  it('erro ao mandar aparece em português e não abre o QR code', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    servicos.celular.enviar.mockRejectedValueOnce(new Error('Sem conexão com o servidor. Confira a internet e tente de novo.'));
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLinkStories();
    fireEvent.click(botaoCelular());
    expect((await painelCanal().findByRole('alert')).textContent).toContain('Sem conexão');
    expect(screen.queryByRole('dialog', { name: 'Abrir no celular' })).toBeNull();
  });

  it('WhatsApp e Telegram não têm o botão (o celular é para o story)', async () => {
    await abrirLogado(undefined, servicosFalsos({ dados: DADOS_ML }));
    await preencherProduto();
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    expect(painelCanal().queryByRole('button', { name: 'Abrir no celular' })).toBeNull();
  });
});

describe('Fila do celular', () => {
  const botaoFila = () => painelCanal().getByRole('button', { name: /fila do celular/ }) as HTMLButtonElement;

  it('pôr na fila gera os links do WhatsApp e do Telegram, sobe a arte e guarda a oferta', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto({ nome: 'Fone Bluetooth XT-500' });
    fireEvent.click(screen.getByRole('tab', { name: 'WhatsApp' }));
    await waitFor(() => expect(botaoFila().disabled).toBe(false));
    fireEvent.click(botaoFila());

    expect((await painelCanal().findByRole('status', {}, { timeout: 3000 })).textContent).toContain('Na fila do celular (1 oferta)');
    expect(servicos.banco.criarOferta).toHaveBeenCalledTimes(1);
    expect(servicos.banco.criarLink).toHaveBeenCalledTimes(2);
    expect(servicos.arte.png).toHaveBeenCalledWith(expect.objectContaining({ formato: 'feed' }));
    expect(servicos.celular.enviarImagem).toHaveBeenCalledTimes(1);
    const [item] = servicos.fila.listar(PERFIL.id);
    expect(item).toMatchObject({ nome: 'Fone Bluetooth XT-500', loja: 'mercadolivre', arquivo: 'fone-bluetooth-xt-500-feed', imagem: 'Img0000000000000000001' });
    expect(item!.whatsapp).not.toContain(LINK_PENDENTE);
    expect(item!.telegram).not.toContain(LINK_PENDENTE);
    expect(item!.whatsapp).toContain('Fone Bluetooth XT-500');
    // A mesma arte não entra duas vezes.
    expect(botaoFila().textContent).toBe('Na fila do celular');
    expect(botaoFila().disabled).toBe(true);
  });

  it('a tela da fila lista, tira e abre o QR code com todas as ofertas', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    const base = { perfilId: PERFIL.id, loja: 'mercadolivre' as const, expiraEm: new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString(), arquivo: 'x-feed' };
    servicos.fila.adicionar({ ...base, imagem: 'Img0000000000000000001', nome: 'Perfume Floral', whatsapp: 'zap 1', telegram: 'tg 1' });
    servicos.fila.adicionar({ ...base, imagem: 'Img0000000000000000002', nome: 'Conjunto Linho', whatsapp: 'zap 2', telegram: 'tg 2' });
    servicos.fila.adicionar({ ...base, perfilId: 'outro', imagem: 'Img0000000000000000003', nome: 'De outro perfil', whatsapp: 'z', telegram: 't' });
    await abrirLogado(undefined, servicos);
    fireEvent.click(screen.getByRole('button', { name: 'Fila do celular' }));
    expect(await screen.findByText('1. Perfume Floral')).toBeTruthy();
    expect(screen.getByText('2. Conjunto Linho')).toBeTruthy();
    expect(screen.queryByText(/De outro perfil/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tirar Conjunto Linho da fila' }));
    expect(screen.queryByText(/Conjunto Linho/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir fila no celular' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Abrir fila no celular' }));
    expect(servicos.celular.enviarFila).toHaveBeenCalledWith([
      { imagem: 'Img0000000000000000001', nome: 'Perfume Floral', arquivo: 'x-feed', whatsapp: 'zap 1', telegram: 'tg 1' },
    ]);
    expect((dialogo.getByLabelText('Endereço da fila no celular') as HTMLTextAreaElement).value).toBe(ENDERECO_FILA);
    expect(dialogo.getByRole('img', { name: 'QR code da fila no celular' })).toBeTruthy();
  });

  it('fila vazia não abre nada', async () => {
    await abrirLogado(undefined, servicosFalsos());
    fireEvent.click(screen.getByRole('button', { name: 'Fila do celular' }));
    expect(await screen.findByText('A fila está vazia')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Abrir fila no celular' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('Nova oferta: marcar onde publicou', () => {
  async function gerarLink(canal: 'Stories' | 'WhatsApp' | 'Telegram') {
    if (canal !== 'Stories') fireEvent.click(screen.getByRole('tab', { name: canal }));
    fireEvent.click(painelCanal().getByRole('button', { name: `Gerar link do ${canal}` }));
    await painelCanal().findByLabelText(`Link do ${canal}`);
  }

  it('só libera depois de gerar o link do canal (a publicação fica ligada ao link)', async () => {
    await abrirLogado(undefined, servicosFalsos({ dados: DADOS_ML }));
    await preencherProduto();
    const botao = painelCanal().getByRole('button', { name: 'Já publiquei no Instagram' }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    expect(botao.title).toContain('Gere o link do Stories antes');
  });

  it('"Já publiquei no Instagram" cria o destino do Stories na primeira vez e registra', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLink('Stories');
    fireEvent.click(painelCanal().getByRole('button', { name: 'Já publiquei no Instagram' }));
    expect(await painelCanal().findByText('Stories do Instagram')).toBeTruthy();
    expect(servicos.banco.criarDestino).toHaveBeenCalledWith(PERFIL, 'stories', 'Stories do Instagram');
    expect(servicos.banco.registrarPublicacoes).toHaveBeenCalledWith(PERFIL, {
      ofertaId: 'oferta-1',
      linkId: 'link-1',
      canal: 'stories',
      destinoIds: ['destino-1'],
      texto: null,
      preco: 189.9,
      cupom: 'FONE10',
    });
    fireEvent.click(painelCanal().getByRole('button', { name: 'Ver publicações' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Publicações' })).toBeTruthy();
  });

  it('da segunda vez usa o Stories que já existe', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, destinos: [{ id: 'st', tipo: 'stories', nome: 'Meu Instagram', ativo: true }] });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLink('Stories');
    fireEvent.click(painelCanal().getByRole('button', { name: 'Já publiquei no Instagram' }));
    expect(await painelCanal().findByText('Meu Instagram')).toBeTruthy();
    expect(servicos.banco.criarDestino).not.toHaveBeenCalled();
    expect(servicos.banco.registrarPublicacoes).toHaveBeenCalledWith(PERFIL, expect.objectContaining({ destinoIds: ['st'] }));
  });

  it('WhatsApp: marca os grupos, adiciona um novo na hora e registra um envio por grupo', async () => {
    const servicos = servicosFalsos({
      dados: DADOS_ML,
      destinos: [
        { id: 'g1', tipo: 'whatsapp', nome: 'Grupo 1', ativo: true },
        { id: 'g2', tipo: 'whatsapp', nome: 'Grupo 2', ativo: true },
        { id: 'velho', tipo: 'whatsapp', nome: 'Grupo antigo', ativo: false },
        { id: 'tg', tipo: 'telegram', nome: 'Canal', ativo: true },
      ],
    });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLink('WhatsApp');
    fireEvent.click(painelCanal().getByRole('button', { name: 'Marcar grupos onde enviei' }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Em quais grupos você enviou?' }));
    await dialogo.findByLabelText('Grupo 1');
    expect(dialogo.queryByLabelText('Grupo antigo')).toBeNull();
    expect(dialogo.queryByLabelText('Canal')).toBeNull();
    expect((dialogo.getByRole('button', { name: 'Registrar envio' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(dialogo.getByLabelText('Grupo 2'));
    fireEvent.change(dialogo.getByLabelText('Nome do novo grupo'), { target: { value: 'Grupo da família' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Adicionar' }));
    expect(((await dialogo.findByLabelText('Grupo da família')) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(dialogo.getByRole('button', { name: 'Registrar 2 envios' }));
    expect(await painelCanal().findByText('Grupo 2, Grupo da família')).toBeTruthy();
    expect(servicos.banco.registrarPublicacoes).toHaveBeenCalledWith(
      PERFIL,
      expect.objectContaining({ canal: 'whatsapp', linkId: 'link-1', destinoIds: ['g2', 'destino-5'], texto: expect.stringContaining(ML_AFILIADO) }),
    );
  });

  it('Telegram com um canal só: já vem marcado', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, destinos: [{ id: 'tg', tipo: 'telegram', nome: 'Canal de ofertas', ativo: true }] });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLink('Telegram');
    fireEvent.click(painelCanal().getByRole('button', { name: 'Marcar onde publiquei' }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Onde você publicou?' }));
    expect(((await dialogo.findByLabelText('Canal de ofertas')) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(dialogo.getByRole('button', { name: 'Registrar envio' }));
    expect(await painelCanal().findByText('Canal de ofertas')).toBeTruthy();
    expect(servicos.banco.registrarPublicacoes).toHaveBeenCalledWith(PERFIL, expect.objectContaining({ canal: 'telegram', destinoIds: ['tg'] }));
  });

  it('erro do banco aparece em português e o diálogo continua aberto', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, destinos: [{ id: 'g1', tipo: 'whatsapp', nome: 'Grupo 1', ativo: true }] });
    servicos.banco.registrarPublicacoes.mockRejectedValueOnce(new Error('Sem internet agora. Tente de novo.'));
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLink('WhatsApp');
    fireEvent.click(painelCanal().getByRole('button', { name: 'Marcar grupos onde enviei' }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Em quais grupos você enviou?' }));
    await dialogo.findByLabelText('Grupo 1');
    fireEvent.click(dialogo.getByRole('button', { name: 'Registrar envio' }));
    expect((await dialogo.findByRole('alert')).textContent).toBe('Sem internet agora. Tente de novo.');
    expect(painelCanal().getByRole('button', { name: 'Marcar grupos onde enviei' })).toBeTruthy();
  });
});

describe('Telegram pelo bot oficial', () => {
  const TOKEN = '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw0';
  const CANAL: DestinoLinha = { id: 'tg', tipo: 'telegram', nome: 'Achadinhos da José', ativo: true, chat: '@achadinhos_da_jose' };

  async function gerarLinkTelegram() {
    fireEvent.click(screen.getByRole('tab', { name: 'Telegram' }));
    fireEvent.click(painelCanal().getByRole('button', { name: 'Gerar link do Telegram' }));
    return ((await painelCanal().findByLabelText('Link do Telegram')) as HTMLTextAreaElement).value;
  }
  const botaoPublicar = () => painelCanal().getByRole('button', { name: 'Publicar no Telegram' }) as HTMLButtonElement;

  it('Canais: liga o bot com o token no Cofre e o @ do canal conferido', async () => {
    const servicos = servicosFalsos({ disponivel: true, destinos: [{ ...CANAL, chat: null }] });
    await abrirLogado(undefined, servicos);
    irPara('Canais');
    const telegram = within(await screen.findByRole('region', { name: 'Telegram' }));
    expect(await telegram.findByText('Publicação manual')).toBeTruthy();
    fireEvent.click(telegram.getByRole('button', { name: 'Ligar o bot' }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Ligar o bot do Telegram' }));
    const token = dialogo.getByLabelText('Token do bot') as HTMLInputElement;
    expect(token.type).toBe('password');
    fireEvent.change(dialogo.getByLabelText('@ do canal'), { target: { value: 't.me/achadinhos_da_jose' } });
    fireEvent.change(token, { target: { value: TOKEN } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Conferir e ligar' }));
    expect(await telegram.findByText('Bot ligado: publica em @achadinhos_da_jose')).toBeTruthy();
    expect(telegram.getByText(/Pronto: @josebot publica em "Achadinhos da José"/)).toBeTruthy();
    expect(servicos.ponte.telegramGravarToken).toHaveBeenCalledWith(PERFIL.id, TOKEN);
    expect(servicos.ponte.telegramConferir).toHaveBeenCalledWith(PERFIL.id, 't.me/achadinhos_da_jose');
    expect(servicos.banco.ligarBot).toHaveBeenCalledWith(PERFIL, 'tg', '@achadinhos_da_jose');
    // O token não fica na tela nem vai para o banco.
    expect(JSON.stringify(servicos.banco.ligarBot.mock.calls)).not.toContain(TOKEN);
  });

  it('Canais: bot que ainda não é administrador não liga e explica o passo', async () => {
    const servicos = servicosFalsos({
      disponivel: true,
      token: true,
      destinos: [{ ...CANAL, chat: null }],
      statusBot: { bot: '@josebot', canal: 'Achadinhos da José', canalPublico: null, administrador: false, podePublicar: false },
    });
    await abrirLogado(undefined, servicos);
    irPara('Canais');
    const telegram = within(await screen.findByRole('region', { name: 'Telegram' }));
    fireEvent.click(await telegram.findByRole('button', { name: 'Ligar o bot' }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Ligar o bot do Telegram' }));
    fireEvent.change(dialogo.getByLabelText('@ do canal'), { target: { value: '@achadinhos_da_jose' } });
    fireEvent.click(dialogo.getByRole('button', { name: 'Conferir e ligar' }));
    expect((await dialogo.findByRole('alert')).textContent).toMatch(/ainda não é administrador.*Publicar mensagens/);
    expect(servicos.ponte.telegramGravarToken).not.toHaveBeenCalled();
    expect(servicos.banco.ligarBot).not.toHaveBeenCalled();
  });

  it('Canais: fora do programa o bot não liga', async () => {
    await abrirLogado(undefined, servicosFalsos({ destinos: [{ ...CANAL, chat: null }] }));
    irPara('Canais');
    fireEvent.click(await screen.findByRole('button', { name: 'Ligar o bot' }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Ligar o bot do Telegram' }));
    expect((dialogo.getByRole('button', { name: 'Conferir e ligar' }) as HTMLButtonElement).disabled).toBe(true);
    expect(dialogo.getByText('O bot só funciona no programa instalado.')).toBeTruthy();
  });

  it('publica arte e texto no canal e registra em Publicações', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, disponivel: true, token: true, destinos: [CANAL] });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    const link = await gerarLinkTelegram();
    await waitFor(() => expect(botaoPublicar().disabled).toBe(false));
    fireEvent.click(botaoPublicar());
    const dialogo = within(screen.getByRole('dialog', { name: 'Publicar no Telegram' }));
    expect(dialogo.getByText('Achadinhos da José')).toBeTruthy();
    fireEvent.click(dialogo.getByRole('button', { name: 'Publicar agora' }));
    expect(await painelCanal().findByText(/Publicado no Telegram e registrado em Publicações/)).toBeTruthy();
    const texto = textoTelegram(CALCULO, link);
    expect(servicos.ponte.telegramPublicar).toHaveBeenCalledWith(PERFIL.id, '@achadinhos_da_jose', texto, expect.any(Uint8Array));
    expect(servicos.banco.registrarEnvio).toHaveBeenCalledWith(PERFIL, {
      ofertaId: 'oferta-1',
      linkId: 'link-1',
      canal: 'telegram',
      destinoId: 'tg',
      texto,
      preco: 189.9,
      cupom: 'FONE10',
      situacao: 'publicado',
      mensagemId: '42',
      erro: null,
    });
    // Com o mesmo link não publica duas vezes.
    expect(botaoPublicar().disabled).toBe(true);
  });

  it('erro do Telegram aparece em português e fica como "Falhou" em Publicações', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, disponivel: true, token: true, destinos: [CANAL] });
    servicos.ponte.telegramPublicar.mockRejectedValueOnce(new Error('O bot não pode publicar no canal.'));
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLinkTelegram();
    await waitFor(() => expect(botaoPublicar().disabled).toBe(false));
    fireEvent.click(botaoPublicar());
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Publicar no Telegram' })).getByRole('button', { name: 'Publicar agora' }));
    expect((await painelCanal().findByText('O bot não pode publicar no canal.')).getAttribute('role')).toBe('alert');
    expect(servicos.banco.registrarEnvio).toHaveBeenCalledWith(PERFIL, expect.objectContaining({ situacao: 'falhou', erro: 'O bot não pode publicar no canal.' }));
    expect(botaoPublicar().disabled).toBe(false);
  });

  it('internet caiu no meio: avisa para conferir no canal e registra "Envio incerto"', async () => {
    const motivo = 'A internet caiu durante o envio. Confira no canal se a oferta saiu antes de publicar de novo.';
    const servicos = servicosFalsos({ dados: DADOS_ML, disponivel: true, token: true, destinos: [CANAL], envio: { resultado: 'incerto', motivo } });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLinkTelegram();
    await waitFor(() => expect(botaoPublicar().disabled).toBe(false));
    fireEvent.click(botaoPublicar());
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Publicar no Telegram' })).getByRole('button', { name: 'Publicar agora' }));
    expect(await painelCanal().findByText(motivo)).toBeTruthy();
    expect(servicos.banco.registrarEnvio).toHaveBeenCalledWith(PERFIL, expect.objectContaining({ situacao: 'envio_incerto', mensagemId: null }));
  });

  it('sem bot ligado o botão explica e leva a Canais', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, disponivel: true });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLinkTelegram();
    expect(botaoPublicar().disabled).toBe(true);
    expect(botaoPublicar().title).toBe('Ligue o bot do Telegram em Canais.');
    fireEvent.click(await painelCanal().findByRole('button', { name: 'ligue o bot em Canais' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Canais' })).toBeTruthy();
  });

  it('texto acima de 1.024 caracteres não sai pelo bot', async () => {
    const servicos = servicosFalsos({ dados: DADOS_ML, disponivel: true, token: true, destinos: [CANAL] });
    await abrirLogado(undefined, servicos);
    await preencherProduto();
    await gerarLinkTelegram();
    fireEvent.change(screen.getByLabelText('Texto do Telegram'), { target: { value: 'a'.repeat(1100) } });
    expect((await painelCanal().findByText(/O texto tem 1.100 caracteres/)).getAttribute('role')).toBe('alert');
    expect(botaoPublicar().disabled).toBe(true);
  });
});

describe('Sem demonstração', () => {
  it('a tela de login não oferece mais o modo demonstração', async () => {
    render(<App auth={authFalsa({ logado: false })} servicos={servicosFalsos()} />);
    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver demonstração' })).toBeNull();
    expect(screen.queryByText(/Demonstração/)).toBeNull();
  });
});

describe('Configurações: lojas e afiliados', () => {
  it('lista as 4 lojas como pendentes', async () => {
    await abrirLogado();
    irPara('Configurações');
    const secao = within(await screen.findByRole('region', { name: /Lojas e afiliados/ }));
    for (const loja of ['Shopee', 'Amazon', 'Mercado Livre', 'Magalu', 'Shein']) expect(secao.getByRole('heading', { name: loja })).toBeTruthy();
    await waitFor(() => expect(secao.getAllByText('Pendente')).toHaveLength(4));
    // Shein: nada para preencher (o link sai do painel da loja), então já está pronta e não tem Editar.
    expect(secao.getByText(/Nada para preencher\. Gere o link no painel de afiliado da Shein/)).toBeTruthy();
    expect(secao.queryByRole('button', { name: 'Editar Shein' })).toBeNull();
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
