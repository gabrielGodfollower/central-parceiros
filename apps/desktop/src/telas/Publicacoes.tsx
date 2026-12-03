import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { EstadoVazio } from '../componentes/EstadoVazio.tsx';

export function Publicacoes() {
  return (
    <div className="pilha">
      <Cabecalho titulo="Publicações" />
      <section className="painel">
        <EstadoVazio titulo="Nada publicado ainda">
          Cada envio aparece aqui com a situação de verdade: “Texto copiado”, “Envio confirmado” ou “Publicado”.
        </EstadoVazio>
      </section>
    </div>
  );
}
