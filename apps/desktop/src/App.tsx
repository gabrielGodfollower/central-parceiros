import { useEffect, useState } from 'react';
import { SeletorTema } from './componentes/SeletorTema.tsx';
import { TestarLink } from './componentes/TestarLink.tsx';
import { lerInfoPrograma, type InfoPrograma } from './servicos/programa.ts';

export function App() {
  const [info, setInfo] = useState<InfoPrograma | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    lerInfoPrograma()
      .then(setInfo)
      .catch((e: unknown) => setErro(String(e)));
  }, []);

  return (
    <div className="janela">
      <header className="topo">
        <div className="marca">
          <span className="logo" aria-hidden>
            CP
          </span>
          <div>
            <h1>Central Parceiros</h1>
            <p className="apoio">
              {info ? `Versão ${info.versao} · ${info.sistema}` : erro ? `Erro ao falar com o programa: ${erro}` : 'Rodando fora do programa'}
            </p>
          </div>
        </div>
        <SeletorTema />
      </header>
      <main className="conteudo">
        <TestarLink />
      </main>
    </div>
  );
}
