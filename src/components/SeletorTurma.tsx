import { useState } from 'react';

export type OpcaoTurma = { id: string; name: string; school_year: number; requires_approval?: boolean };

export function anosDisponiveis(turmas: { school_year: number }[]): number[] {
  return [...new Set(turmas.map((t) => t.school_year))].sort((a, b) => a - b);
}

type Props = {
  turmas: OpcaoTurma[] | null;
  id: string;
  selecionar: (id: string) => void;
};

const botao =
  'min-h-11 rounded-xl border px-2 py-2 font-semibold border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 aria-pressed:border-indigo-700 aria-pressed:bg-indigo-700 aria-pressed:text-white aria-pressed:hover:bg-indigo-800';

export default function SeletorTurma({ turmas, id, selecionar }: Props) {
  const [ano, setAno] = useState<number | undefined>(turmas?.find((t) => t.id === id)?.school_year);
  if (!turmas)
    return (
      <p role="status" className="text-sm">
        Carregando turmas…
      </p>
    );
  if (!turmas.length)
    return (
      <p role="status" className="text-sm">
        Não há turmas disponíveis. Fale com a escola.
      </p>
    );
  return (
    <div className="space-y-4 text-sm">
      <fieldset>
        <legend className="mb-2 font-medium">1. Escolha o ano</legend>
        <div className="grid grid-cols-4 gap-2">
          {anosDisponiveis(turmas).map((a) => (
            <button
              key={a}
              type="button"
              className={botao}
              aria-pressed={ano === a}
              onClick={() => {
                if (ano !== a) selecionar('');
                setAno(a);
              }}
            >
              {a}º
            </button>
          ))}
        </div>
      </fieldset>
      {ano && (
        <fieldset>
          <legend className="mb-2 font-medium">2. Escolha a sala</legend>
          <div className="grid grid-cols-2 gap-2">
            {turmas
              .filter((t) => t.school_year === ano)
              .map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={botao}
                  aria-pressed={id === t.id}
                  onClick={() => selecionar(t.id)}
                >
                  {t.name}
                  {t.requires_approval && <span className="block text-xs font-normal">Com aprovação da direção</span>}
                </button>
              ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
