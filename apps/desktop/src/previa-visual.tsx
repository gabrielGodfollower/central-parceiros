// Só para conferência visual: `pnpm dev` e abrir http://localhost:1420/previa.html (ou ?entrar para a tela de login): abre o programa logado com uma conta de mentira.
// ?configurado = lojas já preenchidas (Amazon e Mercado Livre); sem ele, tudo pendente.
// A arte é a de verdade (mesmo desenho do programa); salvar baixa o PNG pelo navegador.
import { filaLocal } from './servicos/fila.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import type { Servicos } from './servicos/afiliados.ts';
import { naoAbrirArquivoArrastado } from './servicos/arrastar.ts';
import { arteReal } from './servicos/arte.ts';
import { sortearCodigo } from './servicos/celular.ts';
import { bancoDemo } from './servicos/demonstracao.ts';
import { ENDERECO_LINKS } from './servicos/config.ts';
import type { Autenticacao } from './servicos/autenticacao.ts';
import { aplicarTemaSalvo } from './servicos/tema.ts';
import './estilos/global.css';

const logado = !location.search.includes('entrar');
const configurado = location.search.includes('configurado');
// ?bot = imita o lado Rust do bot do Telegram (só para ver as telas; o programa de verdade fala com o Telegram).
const comBot = location.search.includes('bot');
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));
const auth: Autenticacao = {
  usuarioAtual: async () => (logado ? { id: 'x', email: 'parceira@exemplo.com' } : null),
  entrar: async () => { throw new Error('Invalid login credentials'); },
  sair: async () => {},
  carregarAcesso: async () => ({ perfis: [{ id: 'p', nome: 'Parceira', apelido: '@parceira', organizacaoId: 'o' }] }),
};
const servicos: Servicos = {
  // Números e canais de exemplo (os mesmos da demonstração), com as lojas pendentes ou preenchidas.
  banco: {
    ...bancoDemo(),
    carregarAfiliados: async () =>
      configurado ? { amazon: { tag: 'suatag-20' }, mercadolivre: { etiqueta: 'suaetiqueta', ferramenta: '12345678' } } : {},
    salvarAfiliados: async () => {},
  },
  ponte: {
    disponivel: comBot,
    abrirEncurtado: async () => { throw new Error('fora do programa'); },
    lerPagina: async () => { throw new Error('fora do programa'); },
    baixarFoto: async () => { throw new Error('fora do programa'); },
    shopeeLinkCurto: async () => { throw new Error('fora do programa'); },
    segredoExiste: async () => false,
    gravarSegredo: async () => {},
    apagarSegredo: async () => {},
    salvarArte: async () => { throw new Error('fora do programa'); },
    mostrarArte: async () => {},
    telegramGravarToken: async () => { if (!comBot) throw new Error('fora do programa'); },
    telegramTokenExiste: async () => comBot,
    telegramApagarToken: async () => {},
    telegramConferir: async (_p, canal) => {
      if (!comBot) throw new Error('fora do programa');
      await espera(500);
      const arrumado = canal.startsWith('@') ? canal : `@${canal.replace(/^(https?:\/\/)?t\.me\//, '')}`;
      return { canal: arrumado, status: { bot: '@vitrine_bot', canal: 'Achadinhos da José', canalPublico: arrumado, administrador: true, podePublicar: true } };
    },
    telegramPublicar: async () => {
      if (!comBot) throw new Error('fora do programa');
      await espera(700);
      return { resultado: 'publicado', mensagem: 7, endereco: null };
    },
  },
  arte: arteReal,
  // Não sobe nada: só devolve um endereço com a cara do de verdade para ver o QR code.
  celular: {
    enviar: async () => {
      await new Promise((r) => setTimeout(r, 400));
      return { endereco: `${ENDERECO_LINKS}/c/${sortearCodigo()}`, expiraEm: new Date(Date.now() + 24 * 60 * 60 * 1000) };
    },
    enviarImagem: async () => ({ codigo: sortearCodigo(), expiraEm: new Date(Date.now() + 24 * 60 * 60 * 1000) }),
    enviarFila: async () => ({ endereco: `${ENDERECO_LINKS}/f/${sortearCodigo()}`, expiraEm: new Date(Date.now() + 24 * 60 * 60 * 1000) }),
  },
  fila: filaLocal,
};
aplicarTemaSalvo();
naoAbrirArquivoArrastado();
createRoot(document.getElementById('raiz')!).render(<StrictMode><App auth={auth} servicos={servicos} /></StrictMode>);
