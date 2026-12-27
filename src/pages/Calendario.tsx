import { linkEvento, linkWeb } from '../lib/links';
import { useAgora } from '../lib/useAgora';
import { todasPaginas } from '../lib/paginacao';
import ErroDados from '../components/ErroDados';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useTurmaPrincipal } from '../lib/useTurmaPrincipal';
import { addDays, dayKey, formatDateTime, TYPE_LABEL, TZ, type AssignmentType } from './assignmentUtils';
import { inputClass } from './Login';

type Visao = 'mes' | 'semana' | 'lista';

type Item = {
  key: string;
  titulo: string;
  iso: string;
  dia: string;
  tipo: AssignmentType | 'evento';
  rota: string;
  cancelado: boolean;
  descricao?: string | null;
  fim?: string | null;
  local?: string | null;
  link?: string | null;
  turmaId: string | null;
  turma: string;
  disciplinaId: string | null;
  disciplina: string | null;
};

type Linha = {
  id: string;
  type?: AssignmentType;
  title: string;
  due_at?: string;
  starts_at?: string;
  cancelled_at?: string | null;
  ends_at?: string | null;
  location?: string | null;
  link_url?: string | null;
  description?: string | null;
  class_id: string | null;
  subject_id: string | null;
  classes: { name: string } | null;
  subjects: { name: string } | null;
};

const ROTA: Record<AssignmentType, string> = {
  licao_casa: '/licoes',
  trabalho: '/trabalhos',
  prova: '/provas',
};

const DIAS_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
}

function diaLongo(key: string): string {
  return new Date(`${key}T12:00:00Z`).toLocaleDateString('pt-BR', {
    timeZone: TZ,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

/** Primeiro dia da semana (segunda) que contém a chave. */
function inicioDaSemana(key: string): string {
  const wd = new Date(`${key}T12:00:00Z`).getUTCDay();
  return addDays(key, -((wd + 6) % 7));
}

/** Desloca uma chave YYYY-MM-DD em meses, mantendo o dia 1. */
function mesVizinho(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
}

function nomeMes(key: string): string {
  return new Date(`${key}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: TZ, month: 'long', year: 'numeric' });
}

export default function Calendario() {
  const [params] = useSearchParams();
  const alvo = params.get('evento');
  const hojeKey = dayKey(new Date(useAgora()));
  const [visao, setVisao] = useState<Visao>(() => window.matchMedia('(max-width: 639px)').matches ? 'lista' : 'mes');
  const [ancora, setAncora] = useState(hojeKey);
  const [escolhaTurma, setTurmaFiltro] = useState<string | null>(null);
  const [disciplinaFiltro, setDisciplinaFiltro] = useState('');
  const [itens, setItens] = useState<Item[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const { principalId, principal, minhasTurmas, carregando, erro: erroTurma } = useTurmaPrincipal();
  const turmaFiltro = escolhaTurma ?? principalId ?? '';

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      const [a, e] = await Promise.all([
        todasPaginas((inicio, fim) => supabase.from('assignments')
          .select('id, type, title, due_at, class_id, subject_id, classes(name), subjects(name)', { count: 'exact' })
          .eq('status', 'publicada').lte('published_at', new Date().toISOString())
          .order('due_at').order('id').range(inicio, fim)),
        todasPaginas((inicio, fim) => supabase.from('events')
          .select('id, title, starts_at, ends_at, cancelled_at, location, link_url, description, class_id, subject_id, classes(name), subjects(name)', { count: 'exact' })
          .order('starts_at').order('id').range(inicio, fim)),
      ]);
      if (!ativo) return;
      const mapear = (l: Linha, tipo: Item['tipo'], iso: string): Item => ({
        key: `${tipo}-${l.id}`,
        titulo: l.title,
        iso,
        dia: dayKey(iso),
        tipo,
        cancelado: !!l.cancelled_at,
        descricao: l.description,
        fim: l.ends_at,
        local: l.location,
        link: l.link_url,
        rota: tipo === 'evento' ? linkEvento(l.id) : `${ROTA[tipo]}/${l.id}`,
        turmaId: l.class_id,
        turma: l.classes?.name ?? 'Geral',
        disciplinaId: l.subject_id,
        disciplina: l.subjects?.name ?? null,
      });
      const lista = [
        ...(a as unknown as Linha[]).map((l) => mapear(l, l.type!, l.due_at!)),
        ...(e as unknown as Linha[]).map((l) => mapear(l, 'evento', l.starts_at!)),
      ].sort((x, y) => Date.parse(x.iso) - Date.parse(y.iso));
      setErro(null);
      setItens(lista);
    }
    void carregar().catch(() => {
      if (ativo) setErro('Não foi possível carregar o calendário. Verifique sua conexão.');
    });
    return () => {
      ativo = false;
    };
  }, []);

  const turmas = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of minhasTurmas ?? []) m.set(t.class_id, t.name);
    for (const i of itens ?? []) if (i.turmaId) m.set(i.turmaId, i.turma);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [minhasTurmas, itens]);

  const disciplinas = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of itens ?? []) if (i.disciplinaId && i.disciplina) m.set(i.disciplinaId, i.disciplina);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [itens]);

  const filtrados = useMemo(
    () =>
      (itens ?? []).filter(
        (i) =>
          !i.cancelado && (!turmaFiltro || !i.turmaId || i.turmaId === turmaFiltro) &&
          (!disciplinaFiltro || i.disciplinaId === disciplinaFiltro),
      ),
    [itens, turmaFiltro, disciplinaFiltro],
  );

  const porDia = useMemo(() => {
    const m: Record<string, Item[]> = {};
    for (const i of filtrados) (m[i.dia] ??= []).push(i);
    return m;
  }, [filtrados]);

  function navegar(direcao: -1 | 1) {
    if (visao === 'mes') setAncora((k) => mesVizinho(k, direcao));
    else if (visao === 'semana') setAncora((k) => addDays(k, 7 * direcao));
  }

  const tituloPeriodo =
    visao === 'mes'
      ? nomeMes(ancora)
      : visao === 'semana'
        ? `${diaLongo(inicioDaSemana(ancora))} a ${diaLongo(addDays(inicioDaSemana(ancora), 6))}`
        : 'Próximos eventos e prazos';

  const celulasMes = useMemo(() => {
    const primeiro = `${ancora.slice(0, 7)}-01`;
    const inicio = inicioDaSemana(primeiro);
    return Array.from({ length: 42 }, (_, n) => addDays(inicio, n));
  }, [ancora]);

  const diasSemana = useMemo(() => {
    const inicio = inicioDaSemana(ancora);
    return Array.from({ length: 7 }, (_, n) => addDays(inicio, n));
  }, [ancora]);

  const listaFutura = useMemo(
    () => filtrados.filter((i) => i.dia >= hojeKey),
    [filtrados, hojeKey],
  );

  const selectClass = inputClass + ' w-auto min-w-40';

  if (erroTurma || erro) return <ErroDados mensagem={erroTurma || erro!} />;
  if (carregando) return <p role="status">Carregando turmas…</p>;
  if (alvo && itens) {
    const evento = itens.find((i) => i.key === 'evento-' + alvo);
    return (
      <article className="space-y-4">
        <Link to="/calendario" className="font-medium text-indigo-800 underline dark:text-indigo-300">← Voltar ao calendário</Link>
        {evento ? (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <header>
              <p className="text-sm font-medium text-indigo-800 dark:text-indigo-300">Evento · {evento.turma}</p>
              <h1 className="mt-1 text-2xl font-bold">{evento.titulo}</h1>
            </header>
            {evento.cancelado && <p role="status" className="rounded-lg bg-amber-100 p-3 font-semibold text-amber-900">Este evento foi cancelado.</p>}
            <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
              <dt className="font-semibold">Início</dt><dd><time dateTime={evento.iso}>{formatDateTime(evento.iso)}</time></dd>
              {evento.fim && <><dt className="font-semibold">Término</dt><dd><time dateTime={evento.fim}>{formatDateTime(evento.fim)}</time></dd></>}
              {evento.local && <><dt className="font-semibold">Local</dt><dd>{evento.local}</dd></>}
              {evento.disciplina && <><dt className="font-semibold">Disciplina</dt><dd>{evento.disciplina}</dd></>}
            </dl>
            <p className="text-xs text-slate-600 dark:text-slate-400">Horário de Brasília</p>
            {evento.descricao && <p className="whitespace-pre-line">{evento.descricao}</p>}
            {!evento.cancelado && linkWeb(evento.link) && <a href={evento.link} target="_blank" rel="noopener noreferrer"
              className="inline-block font-medium text-indigo-800 underline dark:text-indigo-300">Abrir link do evento</a>}
          </section>
        ) : <h1 className="font-semibold">Este evento não está mais disponível para a sua conta.</h1>}
      </article>
    );
  }
  return (
    <section aria-labelledby="titulo-calendario" className="space-y-5">
      <div>
        <h1 id="titulo-calendario" className="text-2xl font-bold">
          Calendário
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">Prazos e eventos no horário de Brasília.</p>
        {principal && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400" role="status">
            Turma principal: <strong>{principal.name}</strong>.{' '}
            <Link to="/turmas" className="font-medium text-indigo-800 hover:underline dark:text-indigo-300">
              Trocar
            </Link>
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-end gap-3 [&_select]:max-w-full">
        <div role="group" aria-label="Modo de visualização" className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700">
          {(
            [
              ['mes', 'Mês'],
              ['semana', 'Semana'],
              ['lista', 'Lista'],
            ] as [Visao, string][]
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              aria-pressed={visao === v}
              onClick={() => setVisao(v)}
              className={`min-h-11 px-4 py-1.5 text-sm font-medium first:rounded-l-lg last:rounded-r-lg ${
                visao === v
                  ? 'bg-indigo-700 text-white'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="cal-turma" className="mb-1 block text-sm font-medium">Turma</label>
          <select id="cal-turma" value={turmaFiltro} onChange={(e) => setTurmaFiltro(e.target.value)} className={selectClass}>
            <option value="">Todas as minhas</option>
            {turmas.map(([id, nome]) => (
              <option key={id} value={id}>{nome}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="cal-disc" className="mb-1 block text-sm font-medium">Disciplina</label>
          <select id="cal-disc" value={disciplinaFiltro} onChange={(e) => setDisciplinaFiltro(e.target.value)} className={selectClass}>
            <option value="">Todas</option>
            {disciplinas.map(([id, nome]) => (
              <option key={id} value={id}>{nome}</option>
            ))}
          </select>
        </div>
      </div>

      {itens === null ? (
        <div role="status" aria-label="Carregando calendário" className="h-96 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
      ) : (
        <>
          {visao !== 'lista' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button type="button" onClick={() => navegar(-1)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                  Anterior <span className="sr-only">{visao === 'mes' ? 'mês' : 'semana'}</span>
                </button>
                <button type="button" onClick={() => setAncora(hojeKey)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                  Hoje
                </button>
                <button type="button" onClick={() => navegar(1)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                  Próximo <span className="sr-only">{visao === 'mes' ? 'mês' : 'semana'}</span>
                </button>
              </div>
              <h2 className="text-lg font-semibold first-letter:uppercase">{tituloPeriodo}</h2>
            </div>
          )}

          {visao === 'mes' && (
            <div className="overflow-x-auto">
              <div className="grid min-w-[42rem] grid-cols-7 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800">
                {DIAS_SEMANA.map((d) => (
                  <div key={d} className="bg-slate-100 px-2 py-1 text-center text-xs font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    {d}
                  </div>
                ))}
                {celulasMes.map((dia) => {
                  const doMes = dia.slice(0, 7) === ancora.slice(0, 7);
                  const lista = porDia[dia] ?? [];
                  return (
                    <div
                      key={dia}
                      className={`min-h-24 p-1.5 ${doMes ? 'bg-white dark:bg-slate-950' : 'bg-slate-100 text-slate-600 dark:bg-slate-900 dark:text-slate-400'}`}
                    >
                      <p className={`mb-1 text-xs font-semibold ${dia === hojeKey ? 'inline-block rounded-full bg-indigo-700 px-1.5 text-white' : ''}`}>
                        <time dateTime={dia}>{Number(dia.slice(8))}</time>
                      </p>
                      <ul className="space-y-1">
                        {lista.slice(0, 3).map((i) => (
                          <li key={i.key}>
                            <EventoChip item={i} />
                          </li>
                        ))}
                        {lista.length > 3 && (
                          <li><button type="button" onClick={() => { setAncora(dia); setVisao('semana'); }}
                            className="text-xs font-semibold underline" aria-label={`Ver todos os itens de ${diaLongo(dia)}`}>
                            +{lista.length - 3} · Ver todos
                          </button></li>
                        )}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {visao === 'semana' && (
            <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-7">
              {diasSemana.map((dia) => (
                <li key={dia} className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="mb-2 text-sm font-semibold first-letter:uppercase">
                    <time dateTime={dia}>{diaLongo(dia)}</time>
                  </h3>
                  {(porDia[dia] ?? []).length === 0 ? (
                    <p className="text-xs text-slate-500">Nada previsto.</p>
                  ) : (
                    <ul className="space-y-2">
                      {(porDia[dia] ?? []).map((i) => (
                        <li key={i.key}>
                          <EventoChip item={i} comHora />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}

          {visao === 'lista' && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">{tituloPeriodo}</h2>
              {listaFutura.length === 0 ? (
                <p className="text-sm text-slate-600 dark:text-slate-400">Nada previsto a partir de hoje.</p>
              ) : (
                Object.entries(
                  listaFutura.reduce<Record<string, Item[]>>((acc, i) => {
                    (acc[i.dia] ??= []).push(i);
                    return acc;
                  }, {}),
                ).map(([dia, lista]) => (
                  <section key={dia} aria-label={diaLongo(dia)}>
                    <h3 className="mb-2 text-sm font-semibold first-letter:uppercase text-slate-700 dark:text-slate-300">{diaLongo(dia)}</h3>
                    <ul className="space-y-2">
                      {lista.map((i) => (
                        <li key={i.key}>
                          <EventoChip item={i} comHora />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function EventoChip({ item, comHora = false }: { item: Item; comHora?: boolean }) {
  const rotulo = item.tipo === 'evento' ? 'Evento' : TYPE_LABEL[item.tipo];
  const texto = `${rotulo}: ${item.titulo}${comHora ? ` · ${hora(item.iso)}` : ''} (${item.turma})`;
  const tons = {
    evento: 'bg-violet-50 text-violet-900 dark:bg-violet-950 dark:text-violet-200',
    prova: 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
    trabalho: 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
    licao_casa: 'bg-indigo-50 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200',
  };
  const classe = (comHora ? 'min-h-11 whitespace-normal break-words px-3 py-3 text-sm ' : 'truncate px-1.5 py-1 text-xs ')
    + 'block rounded-lg font-medium hover:underline ' + tons[item.tipo];
  return (
    <Link to={item.rota} className={classe} title={texto}>
      {texto}
    </Link>
  );
}
