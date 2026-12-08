import { useEffect, useState } from 'react';
import { MenuLateral } from './componentes/MenuLateral.tsx';
import { NOME_PAGINA, type Pagina } from './componentes/navegacao.ts';
import { servicosReais, type Servicos } from './servicos/afiliados.ts';
import { autenticacaoSupabase, type Acesso, type Autenticacao, type Usuario } from './servicos/autenticacao.ts';
import { lerInfoPrograma, type InfoPrograma } from './servicos/programa.ts';
import { Canais } from './telas/Canais.tsx';
import { Configuracoes } from './telas/Configuracoes.tsx';
import { Dashboard } from './telas/Dashboard.tsx';
import { Entrar } from './telas/Entrar.tsx';
import { FilaCelular } from './telas/FilaCelular.tsx';
import { NovaOferta } from './telas/NovaOferta.tsx';
import { Ofertas } from './telas/Ofertas.tsx';
import { Publicacoes } from './telas/Publicacoes.tsx';
import { Relatorios } from './telas/Relatorios.tsx';

const CHAVE_MENU = 'central.menuRecolhido';

function menuRecolhidoSalvo(): boolean {
  try {
    return localStorage.getItem(CHAVE_MENU) === 'sim';
  } catch {
    return false;
  }
}

/** Programa de verdade: login no Supabase. (O modo demonstração saiu em 04/12/2026, a pedido do Pit.) */
export function App({ auth = autenticacaoSupabase, servicos = servicosReais }: { auth?: Autenticacao; servicos?: Servicos }) {
  return <Programa auth={auth} servicos={servicos} />;
}

function Programa({ auth, servicos }: { auth: Autenticacao; servicos: Servicos }) {
  const [usuario, setUsuario] = useState<Usuario | null | undefined>(undefined); // undefined = conferindo
  const [acesso, setAcesso] = useState<Acesso | null>(null);
  const [pagina, setPagina] = useState<Pagina>('nova');
  const [recolhido, setRecolhido] = useState(menuRecolhidoSalvo);
  const [info, setInfo] = useState<InfoPrograma | null>(null);
  const [erroInfo, setErroInfo] = useState<string | null>(null);
  // Link colado em Nova oferta: continua lá se a pessoa for a Configurações e voltar.
  const [rascunhoLink, setRascunhoLink] = useState('');

  useEffect(() => {
    lerInfoPrograma()
      .then(setInfo)
      .catch((e: unknown) => setErroInfo(String(e)));
    auth
      .usuarioAtual()
      .then(setUsuario)
      .catch(() => setUsuario(null));
  }, [auth]);

  useEffect(() => {
    if (!usuario) return;
    auth
      .carregarAcesso()
      .then(setAcesso)
      .catch(() => setAcesso({ perfis: [] }));
  }, [auth, usuario]);

  const versao = info ? `Versão ${info.versao} · ${info.sistema}` : erroInfo ? `Erro ao falar com o programa: ${erroInfo}` : 'Rodando fora do programa';

  if (usuario === undefined) {
    return <div className="carregando" role="status" aria-label="Abrindo" />;
  }
  if (usuario === null) return <Entrar auth={auth} aoEntrar={setUsuario} />;

  async function sair() {
    await auth.sair().catch(() => undefined);
    setAcesso(null);
    setUsuario(null);
  }

  const perfil = acesso?.perfis[0];
  const quem = perfil?.apelido || perfil?.nome || usuario.email;
  const irParaNova = () => setPagina('nova');

  return (
    <div className={`app${recolhido ? ' recolhido' : ''}`}>
      <MenuLateral
        atual={pagina}
        irPara={setPagina}
        recolhido={recolhido}
        quem={quem}
        sair={sair}
        alternar={() => {
          setRecolhido((r) => {
            try {
              localStorage.setItem(CHAVE_MENU, r ? 'nao' : 'sim');
            } catch {
              /* só não fica salvo */
            }
            return !r;
          });
        }}
      />
      <div className="area">
        <header className="topo">
          <nav aria-label="Você está em" className="trilha">
            <span>Vitrine Studio</span>
            <span aria-hidden>/</span>
            <strong>{NOME_PAGINA[pagina]}</strong>
          </nav>
          <span className="etiqueta">{versao}</span>
        </header>
        {acesso && acesso.perfis.length === 0 && (
          <p className="aviso-faixa" role="status">
            Sua conta ainda não está ligada a nenhum perfil. Peça ao administrador da parceria para liberar.
          </p>
        )}
        <main className="principal-area" key={pagina}>
          {pagina === 'dashboard' && <Dashboard perfil={perfil} servicos={servicos} irPara={setPagina} />}
          {pagina === 'nova' && (
            <NovaOferta perfil={perfil} servicos={servicos} link={rascunhoLink} aoMudarLink={setRascunhoLink} irPara={setPagina} />
          )}
          {pagina === 'fila' && <FilaCelular perfil={perfil} servicos={servicos} irParaNovaOferta={irParaNova} />}
          {pagina === 'ofertas' && <Ofertas perfil={perfil} servicos={servicos} irParaNovaOferta={irParaNova} />}
          {pagina === 'canais' && <Canais perfil={perfil} servicos={servicos} irParaNovaOferta={irParaNova} />}
          {pagina === 'publicacoes' && <Publicacoes perfil={perfil} servicos={servicos} irParaNovaOferta={irParaNova} />}
          {pagina === 'relatorios' && <Relatorios perfil={perfil} servicos={servicos} />}
          {pagina === 'configuracoes' && (
            <Configuracoes email={usuario.email} versao={versao} sair={sair} perfil={perfil} servicos={servicos} />
          )}
        </main>
      </div>
    </div>
  );
}
