import { Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { aplicarTema, temaSalvo, type Tema } from '../servicos/tema.ts';

const OPCOES: { tema: Tema; rotulo: string; Icone: typeof Sun }[] = [
  { tema: 'claro', rotulo: 'Tema claro', Icone: Sun },
  { tema: 'escuro', rotulo: 'Tema escuro', Icone: Moon },
  { tema: 'sistema', rotulo: 'Seguir o Windows', Icone: Monitor },
];

export function SeletorTema() {
  const [atual, setAtual] = useState<Tema>(temaSalvo);
  return (
    <div className="seletor-tema" role="radiogroup" aria-label="Tema">
      {OPCOES.map(({ tema, rotulo, Icone }) => (
        <button
          key={tema}
          type="button"
          role="radio"
          aria-checked={atual === tema}
          title={rotulo}
          aria-label={rotulo}
          onClick={() => {
            aplicarTema(tema);
            setAtual(tema);
          }}
        >
          <Icone size={16} aria-hidden />
        </button>
      ))}
    </div>
  );
}
