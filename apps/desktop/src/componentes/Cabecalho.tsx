import type { ReactNode } from 'react';

export function Cabecalho(props: { titulo: string; children?: ReactNode }) {
  return (
    <div className="cabeca">
      <h1>{props.titulo}</h1>
      {props.children}
    </div>
  );
}
