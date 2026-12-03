import type { ReactNode } from 'react';

/** O que aparece onde ainda não há dado de verdade (nada de número de demonstração). */
export function EstadoVazio(props: { titulo: string; children?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="vazio">
      <strong>{props.titulo}</strong>
      {props.children && <p>{props.children}</p>}
      {props.acao}
    </div>
  );
}
