import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { EstadoVazio } from '../componentes/EstadoVazio.tsx';

export function Ofertas(props: { irParaNovaOferta: () => void }) {
  return (
    <div className="pilha">
      <Cabecalho titulo="Ofertas">
        <button type="button" className="principal" onClick={props.irParaNovaOferta}>
          Nova oferta
        </button>
      </Cabecalho>
      <section className="painel">
        <EstadoVazio titulo="Nenhuma oferta salva">
          As ofertas criadas em Nova oferta ficam aqui, com foto, preço e os links de cada canal.
        </EstadoVazio>
      </section>
    </div>
  );
}
