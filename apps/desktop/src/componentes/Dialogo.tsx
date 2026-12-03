import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

/**
 * Diálogo comum do programa (status do Telegram, confirmações, limpar histórico...).
 * Usa o <dialog> nativo: Esc fecha, o foco fica preso dentro e volta para quem abriu.
 * Cores sempre pelas variáveis do tema (corrige o modal preto com texto escuro da prévia).
 */
export function Dialogo(props: {
  aberto: boolean;
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  acoes?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId(); // único: a mesma tela pode ter mais de um diálogo

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (props.aberto && !d.open) {
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
    } else if (!props.aberto && d.open) {
      if (typeof d.close === 'function') d.close();
      else d.removeAttribute('open');
    }
  }, [props.aberto]);

  return (
    <dialog
      ref={ref}
      className="dialogo"
      aria-labelledby={idTitulo}
      onCancel={(e) => {
        e.preventDefault();
        props.aoFechar();
      }}
      onClick={(e) => {
        if (e.target === ref.current) props.aoFechar(); // clique no fundo escuro
      }}
    >
      <div className="dialogo-cabeca">
        <h2 id={idTitulo}>{props.titulo}</h2>
        <button type="button" className="icone" aria-label="Fechar" onClick={props.aoFechar}>
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="dialogo-corpo">{props.children}</div>
      <div className="acoes">
        {props.acoes ?? (
          <button type="button" className="principal" onClick={props.aoFechar}>
            Entendi
          </button>
        )}
      </div>
    </dialog>
  );
}
