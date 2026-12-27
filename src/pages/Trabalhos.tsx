import ListaEmPartes from '../components/ListaEmPartes';
import { useFiltros } from '../lib/useFiltros';
import LinkAtividade from '../components/LinkAtividade';
import FiltroAno from '../components/FiltroAno';
import ErroDados from '../components/ErroDados';
import { useAtividades } from './useAtividades';
import { useAgora } from '../lib/useAgora';
import { useMemo } from 'react';
import AutorConteudo from '../components/AutorConteudo';
import ProfessorResponsavel from '../components/ProfessorResponsavel';
import {
  formatDateTime,
  noAno,
  ordenarPorPrazo,
  statusOf,
  type AssignmentRow,
  type ProgressStatus,
} from './assignmentUtils';

const COLUNAS: { status: ProgressStatus; label: string }[] = [
  { status: 'pendente', label: 'A fazer' },
  { status: 'em_andamento', label: 'Em andamento' },
  { status: 'concluida', label: 'Concluído' },
];

export default function Trabalhos() {
  const { items, progress, error, falha, pendingId, mudar } = useAtividades('trabalho');
  const { parametros, alterar, limpar } = useFiltros();
  const ano = parametros.get('ano') ?? '';
  const disciplina = parametros.get('disciplina') ?? '';
  const visao = parametros.get('visao') === 'quadro' ? 'quadro' : 'lista';
  const agora = useAgora();
  const disciplinas = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const i of items ?? []) if (i.subject_id && i.subjects) mapa.set(i.subject_id, i.subjects.name);
    return [...mapa.entries()];
  }, [items]);

  const filtrados = useMemo(
    () =>
      ordenarPorPrazo(
        (items ?? []).filter((i) => (!disciplina || i.subject_id === disciplina) && noAno(i, ano)),
        progress,
        agora,
      ),
    [items, disciplina, ano, progress, agora],
  );

  if (falha) return <ErroDados mensagem={falha} />;
  if (items === null) {
    return (
      <div className="space-y-3" role="status" aria-label="Carregando trabalhos">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        ))}
      </div>
    );
  }

  const statusDe = (item: AssignmentRow): ProgressStatus => progress[item.id]?.personal_status ?? 'pendente';

  return (
    <section aria-labelledby="titulo-trabalhos" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 id="titulo-trabalhos" className="text-2xl font-bold">
          Trabalhos
        </h1>
        <div className="flex flex-wrap items-end gap-2">
          <FiltroAno itens={items} ano={ano} onChange={(v) => alterar('ano', v)} />
          <label className="text-sm">
            <span className="mb-1 block font-medium">Disciplina</span>
            <select
              value={disciplina}
              onChange={(e) => alterar('disciplina', e.target.value)}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="">Todas as disciplinas</option>
              {disciplinas.map(([id, nome]) => (
                <option key={id} value={id}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
          <div
            className="inline-flex rounded-lg border border-slate-300 p-0.5 dark:border-slate-700"
            role="group"
            aria-label="Visualização"
          >
            {(['lista', 'quadro'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={visao === v}
                onClick={() => alterar('visao', v)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  visao === v ? 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200' : ''
                }`}
              >
                {v === 'lista' ? 'Lista' : 'Quadro'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </p>
      )}

      {filtrados.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <p className="font-medium">
            {items.length ? 'Nenhum trabalho com esses filtros.' : 'Nenhum trabalho publicado para você ainda.'}
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {items.length ? (
              <button type="button" className="min-h-11 underline" onClick={() => limpar({ visao })}>
                Limpar filtros
              </button>
            ) : (
              'Quando sua turma tiver trabalhos publicados, eles aparecerão aqui.'
            )}
          </p>
        </div>
      ) : visao === 'lista' ? (
        <ListaEmPartes itens={filtrados} nome="trabalhos" className="space-y-3">
          {(item) => (
            <li
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900"
            >
              <Cartao item={item} status={statusDe(item)} />
              <label className="shrink-0 text-sm">
                <span className="sr-only">Andamento de {item.title}</span>
                <select
                  value={statusDe(item)}
                  disabled={!!pendingId}
                  onChange={(e) => void mudar(item, e.target.value as ProgressStatus)}
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 sm:w-auto dark:border-slate-700 dark:bg-slate-900"
                >
                  {COLUNAS.map((c) => (
                    <option key={c.status} value={c.status}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            </li>
          )}
        </ListaEmPartes>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {COLUNAS.map((coluna) => {
            const cards = filtrados.filter((i) => statusDe(i) === coluna.status);
            return (
              <section
                key={coluna.status}
                aria-label={coluna.label}
                className="rounded-xl bg-slate-100 p-3 dark:bg-slate-900"
              >
                <h2 className="mb-3 flex items-center justify-between text-sm font-semibold">
                  {coluna.label}
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs dark:bg-slate-800">{cards.length}</span>
                </h2>
                <ListaEmPartes
                  itens={cards}
                  nome={'em ' + coluna.label}
                  campo={'mostrar_' + coluna.status}
                  className="space-y-2"
                >
                  {(item) => (
                    <li
                      key={item.id}
                      className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950"
                    >
                      <Cartao item={item} status={statusDe(item)} />
                      <label className="mt-2 block text-xs">
                        <span className="sr-only">Mover {item.title}</span>
                        <select
                          value={statusDe(item)}
                          disabled={!!pendingId}
                          onChange={(e) => void mudar(item, e.target.value as ProgressStatus)}
                          className="w-full rounded-md border border-slate-300 bg-white px-2 py-1 dark:border-slate-700 dark:bg-slate-900"
                        >
                          {COLUNAS.map((c) => (
                            <option key={c.status} value={c.status}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </li>
                  )}
                </ListaEmPartes>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Cartao({ item, status }: { item: AssignmentRow; status: ProgressStatus }) {
  const estado = statusOf(item.due_at, status);
  const rotulo = estado === 'concluida' ? 'Concluído' : estado === 'atrasada' ? 'Atrasado' : 'No prazo';
  return (
    <div className="min-w-0">
      <LinkAtividade
        to={`/trabalhos/${item.id}`}
        className="font-semibold text-indigo-800 hover:underline dark:text-indigo-300"
      >
        {item.title}
      </LinkAtividade>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        <span
          className="inline-block size-2.5 rounded-full align-middle"
          style={{ backgroundColor: item.subjects?.color }}
          aria-hidden="true"
        />{' '}
        {item.subjects?.name} · {item.classes?.name} · Prazo: {formatDateTime(item.due_at)}
      </p>
      <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">{rotulo}</p>
      <ProfessorResponsavel nome={item.professor} className="mt-1" />
      <AutorConteudo autor={item.autor} className="mt-0.5" />
    </div>
  );
}
