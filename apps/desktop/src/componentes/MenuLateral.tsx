import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { PAGINAS, type Pagina } from './navegacao.ts';

export function MenuLateral(props: {
  atual: Pagina;
  irPara: (p: Pagina) => void;
  recolhido: boolean;
  alternar: () => void;
  quem: string;
  sair: () => void;
}) {
  const inicial = (props.quem.replace(/^@/, '')[0] ?? '?').toUpperCase();
  return (
    <aside className="lateral">
      <div className="marca">
        <span className="monograma" aria-hidden>
          VS
        </span>
        <span className="texto-menu">Vitrine Studio</span>
      </div>
      <nav aria-label="Menu principal">
        {PAGINAS.map(({ id, nome, Icone }) => (
          <button
            key={id}
            type="button"
            className="item-menu"
            aria-current={props.atual === id ? 'page' : undefined}
            aria-label={nome}
            title={props.recolhido ? nome : undefined}
            onClick={() => props.irPara(id)}
          >
            <Icone size={18} aria-hidden />
            <span className="texto-menu">{nome}</span>
          </button>
        ))}
      </nav>
      <div className="rodape-menu">
        <button
          type="button"
          className="item-menu"
          aria-expanded={!props.recolhido}
          aria-label={props.recolhido ? 'Expandir menu' : 'Recolher menu'}
          title={props.recolhido ? 'Expandir menu' : undefined}
          onClick={props.alternar}
        >
          {props.recolhido ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
          <span className="texto-menu">Recolher menu</span>
        </button>
        <div className="perfil">
          <span className="avatar" aria-hidden>
            {inicial}
          </span>
          <span className="texto-menu quem" title={props.quem}>
            {props.quem}
          </span>
          <button type="button" className="icone texto-menu" aria-label="Sair" title="Sair" onClick={props.sair}>
            <LogOut size={16} aria-hidden />
          </button>
        </div>
      </div>
    </aside>
  );
}
