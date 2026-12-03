// Só para conferência visual: `pnpm dev` e abrir http://localhost:1420/previa.html (ou ?entrar para a tela de login): abre o programa logado com uma conta de mentira.
// ?configurado = lojas já preenchidas (Amazon e Mercado Livre); sem ele, tudo pendente.
// A arte é a de verdade (mesmo desenho do programa); salvar baixa o PNG pelo navegador.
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
    disponivel: false,
    abrirEncurtado: async () => { throw new Error('fora do programa'); },
    shopeeLinkCurto: async () => { throw new Error('fora do programa'); },
    segredoExiste: async () => false,
    gravarSegredo: async () => {},
    apagarSegredo: async () => {},
    salvarArte: async () => { throw new Error('fora do programa'); },
    mostrarArte: async () => {},
  },
  arte: arteReal,
  // Não sobe nada: só devolve um endereço com a cara do de verdade para ver o QR code.
  celular: {
    enviar: async () => {
      await new Promise((r) => setTimeout(r, 400));
      return { endereco: `${ENDERECO_LINKS}/c/${sortearCodigo()}`, expiraEm: new Date(Date.now() + 24 * 60 * 60 * 1000) };
    },
  },
};
aplicarTemaSalvo();
naoAbrirArquivoArrastado();
createRoot(document.getElementById('raiz')!).render(<StrictMode><App auth={auth} servicos={servicos} /></StrictMode>);
