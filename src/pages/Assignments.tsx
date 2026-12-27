import ListaEmPartes from '../components/ListaEmPartes';
import { useFiltros } from '../lib/useFiltros';
import LinkAtividade from '../components/LinkAtividade';
import FiltroAno from '../components/FiltroAno';
import ErroDados from '../components/ErroDados';
import { useAtividades } from './useAtividades';
import { useAgora } from '../lib/useAgora';
import { Link } from 'react-router-dom';
import AutorConteudo from '../components/AutorConteudo';
import ProfessorResponsavel from '../components/ProfessorResponsavel';
import { formatDateTime, noAno, ordenarPorPrazo, statusOf } from './assignmentUtils';

export default function Assignments() {
  const { items, progress, principal, pendentes, error, falha, pendingId, mudar } = useAtividades('licao_casa');
  const agora = useAgora();
  const { parametros, alterar, limpar } = useFiltros();
  const ano = parametros.get('ano') ?? '';
  const situacao = parametros.get('situacao') ?? '';
  const disciplina = parametros.get('disciplina') ?? '';
  if (falha) return <ErroDados mensagem={falha} />;
  if (items === null) {
    return (
      <div className="space-y-3" role="status" aria-label="Carregando lições">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        ))}
      </div>
    );
  }

  const disciplinas = new Map(
    items.flatMap((i) => (i.subject_id && i.subjects ? [[i.subject_id, i.subjects.name] as const] : [])),
  );
  const visiveis = ordenarPorPrazo(
    items.filter(
      (item) =>
        noAno(item, ano) &&
        (!disciplina || disciplina === item.subject_id) &&
        (!situacao || statusOf(item.due_at, progress[item.id]?.personal_status, agora) === situacao),
    ),
    progress,
    agora,
  );
  return (
    <section aria-labelledby="titulo-licoes">
      <h1 id="titulo-licoes" className="text-2xl font-bold">
        Lições de casa
      </h1>

      {principal && (
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {principal.name} ·{' '}
          <Link className="underline" to="/turmas">
            Trocar turma
          </Link>
        </p>
      )}
      {!principal && pendentes.length > 0 && (
        <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Aguardando aprovação da direção.{' '}
          <Link className="underline" to="/turmas">
            Ver solicitações
          </Link>
        </p>
      )}
      <div className="filtros-licoes" role="group" aria-label="Filtrar lições">
        <FiltroAno itens={items} ano={ano} onChange={(v) => alterar('ano', v)} />
        <label>
          Disciplina
          <select value={disciplina} onChange={(e) => alterar('disciplina', e.target.value)}>
            <option value="">Todas as disciplinas</option>
            {[...disciplinas]
              .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))
              .map(([id, nome]) => (
                <option key={id} value={id}>
                  {nome}
                </option>
              ))}
          </select>
        </label>
        <label>
          <span id="filtro-situacao">Situação</span>
          <select
            aria-labelledby="filtro-situacao"
            value={situacao}
            onChange={(e) => alterar('situacao', e.target.value)}
          >
            <option value="">Todas</option>
            <option value="pendente">Pendentes</option>
            <option value="atrasada">Atrasadas</option>
            <option value="concluida">Concluídas</option>
          </select>
        </label>
      </div>
      <div className="flex items-center justify-between gap-2 text-sm">
        <p role="status">
          {visiveis.length} de {items.length} lições
        </p>
        {(ano || situacao || disciplina) && (
          <button type="button" onClick={() => limpar()} className="min-h-11 font-semibold underline">
            Limpar filtros
          </button>
        )}
      </div>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </p>
      )}

      {visiveis.length === 0 && !error ? (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <p className="font-medium">
            {items.length ? 'Nenhuma lição com esses filtros.' : 'Nenhuma lição publicada para sua turma.'}
          </p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {items.length
              ? 'Experimente outra combinação de filtros.'
              : 'Quando sua turma tiver lições publicadas, elas aparecerão aqui.'}
          </p>
        </div>
      ) : (
        <ListaEmPartes itens={visiveis} nome="lições" className="mt-6 space-y-3">
          {(item) => {
            const status = statusOf(item.due_at, progress[item.id]?.personal_status, agora);
            const concluida = status === 'concluida';
            return (
              <li
                key={item.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <LinkAtividade
                    to={`/licoes/${item.id}`}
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
                    {item.subjects?.name} · {item.classes?.name} · Entrega: {formatDateTime(item.due_at)}
                  </p>
                  <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">
                    {labelStatus(status)}
                  </p>
                  <ProfessorResponsavel nome={item.professor} className="mt-1" />
                  <AutorConteudo autor={item.autor} className="mt-0.5" />
                </div>
                <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">
                  <LinkAtividade
                    to={`/licoes/${item.id}`}
                    className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 px-3 py-3 text-[15px] font-medium hover:bg-slate-100 sm:min-h-11 sm:py-2 sm:text-sm dark:border-slate-700 dark:hover:bg-slate-800"
                  >
                    Detalhes
                  </LinkAtividade>
                  <button
                    type="button"
                    onClick={() => void mudar(item, concluida ? 'pendente' : 'concluida')}
                    disabled={!!pendingId}
                    className="min-h-12 rounded-xl bg-indigo-700 px-3 py-3 text-[15px] font-semibold text-white hover:bg-indigo-800 active:scale-[0.99] disabled:opacity-60 sm:min-h-11 sm:py-2 sm:text-sm"
                  >
                    {pendingId === item.id ? 'Salvando…' : concluida ? 'Desfazer' : 'Concluir'}
                  </button>
                </div>
              </li>
            );
          }}
        </ListaEmPartes>
      )}
    </section>
  );
}

export function labelStatus(status: 'pendente' | 'concluida' | 'atrasada'): string {
  return status === 'concluida' ? 'Concluída' : status === 'atrasada' ? 'Atrasada' : 'Pendente';
}
