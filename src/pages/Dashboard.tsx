import { linkAviso, linkEvento } from '../lib/links';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ThinkingOrb } from 'thinking-orbs';
import {
  CalendarDays,
  CheckCircle2,
  Clock3,
  ListChecks,
  FolderKanban,
  ClipboardCheck,
  type LucideIcon,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import { useAtividades } from './useAtividades';
import { useAgora } from '../lib/useAgora';
import ErroDados from '../components/ErroDados';
import AutorConteudo from '../components/AutorConteudo';
import type { AutorResumo } from '../lib/pessoa';
import {
  TYPE_LABEL,
  TZ,
  addDays,
  dayKey,
  formatDateTime,
  avisoDaTurma,
  statusOf,
  type AssignmentRow,
  type ItemStatus,
  type Progress,
} from './assignmentUtils';

type EventRow = {
  id: string;
  title: string;
  category: string;
  class_id: string | null;
  starts_at: string;
  location: string | null;
  classes: { name: string } | null;
};

type AnnouncementRow = {
  id: string;
  title: string;
  category: string;
  importance: string;
  published_at: string;
  is_global?: boolean;
  autor?: AutorResumo | null;
  announcement_targets?: { class_id: string }[];
};

type Data = {
  assignments: AssignmentRow[];
  progress: Record<string, Progress>;
  events: EventRow[];
  announcements: AnnouncementRow[];
};

async function avisosRecentes(turmaId: string | null) {
  const avisos: AnnouncementRow[] = [];
  const agora = new Date().toISOString();
  let inicio = 0;
  while (avisos.length < 3) {
    const { data, error, count } = await supabase
      .from('announcements')
      .select(
        'id, title, category, importance, published_at, is_global, autor:profiles!announcements_author_id_fkey(display_name, avatar_path, accent_color), announcement_targets(class_id)',
        { count: 'exact' },
      )
      .eq('status', 'publicado')
      .lte('published_at', agora)
      .or('expires_at.is.null,expires_at.gt.' + agora)
      .order('published_at', { ascending: false })
      .order('id')
      .range(inicio, inicio + 19);
    if (error) throw error;
    if (!data.length) break;
    avisos.push(...(data as unknown as AnnouncementRow[]).filter((a) => avisoDaTurma(a, turmaId)));
    inicio += data.length;
    if (inicio >= (count ?? inicio)) break;
  }
  return avisos.slice(0, 3);
}

export default function Dashboard() {
  const { profile } = useAuth();
  const { items, principal, pendentes, progress, falha, error, pendingId, mudar, carregando } = useAtividades();
  const turmaId = principal?.class_id ?? null;
  const [agenda, setAgenda] = useState<Pick<Data, 'events' | 'announcements'> | null>(null);
  const [erroAgenda, setErroAgenda] = useState(false);
  const agora = useAgora();

  useEffect(() => {
    if (carregando || falha) return;
    let ativo = true;
    setAgenda(null);
    setErroAgenda(false);
    const eventos = supabase
      .from('events')
      .select('id, title, category, starts_at, location, class_id, classes(name)')
      .is('cancelled_at', null)
      .gte('starts_at', new Date().toISOString());
    if (turmaId) eventos.or('class_id.is.null,class_id.eq.' + turmaId);
    Promise.all([eventos.order('starts_at').limit(5), avisosRecentes(turmaId)])
      .then(([res, announcements]) => {
        if (res.error) throw res.error;
        if (ativo) setAgenda({ events: res.data as unknown as EventRow[], announcements });
      })
      .catch(() => {
        if (ativo) setErroAgenda(true);
      });
    return () => {
      ativo = false;
    };
  }, [turmaId, carregando, falha]);

  const data = useMemo(
    () =>
      items && agenda
        ? {
            ...agenda,
            assignments: items,
            progress,
            events: agenda.events.filter((e) => Date.parse(e.starts_at) >= agora),
          }
        : null,
    [items, agenda, progress, agora],
  );
  const view = useMemo(() => data && buildView(data, agora), [data, agora]);
  function toggle(item: AssignmentRow) {
    return mudar(item, progress[item.id]?.personal_status === 'concluida' ? 'pendente' : 'concluida');
  }

  if (falha || erroAgenda) return <ErroDados mensagem={falha ?? 'Não foi possível carregar os avisos e eventos.'} />;

  if (!data || !view) {
    return (
      <div className="space-y-4" role="status" aria-label="Carregando painel">
        <div className="flex h-16 items-center justify-center">
          <ThinkingOrb state="working" size={64} />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      </div>
    );
  }

  const nome = profile?.display_name?.split(' ')[0] ?? 'aluno';
  const ano = dayKey(new Date(agora)).slice(0, 4);
  const total = view.pendentes + view.concluidas + view.atrasadas;
  const percentual = total ? Math.round((100 * view.concluidas) / total) : 0;
  const hoje = new Date(agora).toLocaleDateString('pt-BR', {
    timeZone: TZ,
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      <header
        data-tutorial="inicio"
        className="relative isolate overflow-hidden rounded-3xl bg-indigo-950 p-5 text-white sm:p-6"
      >
        <div aria-hidden className="fundo-quadriculado fundo-quadriculado-escuro absolute inset-0 -z-10" />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight wrap-anywhere sm:text-3xl">Olá, {nome}! 👋</h1>
            <p className="mt-1 text-sm text-indigo-100 first-letter:uppercase">{hoje}</p>
          </div>
          {principal && (
            <Link
              to="/turmas"
              className="inline-flex min-h-11 flex-wrap items-center gap-x-3 rounded-xl bg-white/10 px-3 py-2 text-sm hover:bg-white/15"
            >
              <span className="font-semibold wrap-anywhere">{principal.name}</span>
              <span className="text-indigo-100 underline underline-offset-2">Trocar turma</span>
            </Link>
          )}
        </div>
        {total > 0 && (
          <Link to={'/desempenho?ano=' + ano} className="mt-4 block rounded-lg text-sm hover:underline">
            <span className="flex items-center justify-between gap-3">
              <span>
                Progresso de {ano} · {view.concluidas} de {total}
              </span>
              <strong className="tabular-nums text-emerald-300">{percentual}%</strong>
            </span>
            <span aria-hidden className="mt-2 block h-2 rounded-full bg-white/20">
              <span
                className="block h-full rounded-full bg-emerald-400 motion-safe:transition-[width]"
                style={{ width: percentual + '%' }}
              />
            </span>
          </Link>
        )}
      </header>

      {profile?.role !== 'admin' && !principal && (
        <div
          className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950"
          role="status"
        >
          <p className="font-medium text-indigo-900 dark:text-indigo-100">
            {pendentes.length ? 'Sua matrícula está em análise.' : 'Você ainda não está em nenhuma turma.'}
          </p>
          <p className="mt-1 text-sm text-indigo-800 dark:text-indigo-200">
            {pendentes.length
              ? 'A direção precisa aprovar sua entrada para liberar as atividades.'
              : 'Escolha sua turma para ver lições, provas, avisos e horários.'}
          </p>
          <Link
            to="/turmas"
            className="mt-3 inline-block rounded-lg bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800"
          >
            {pendentes.length ? 'Ver solicitações' : 'Escolher minha turma'}
          </Link>
        </div>
      )}

      {error && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
      <div data-tutorial="atividades">
        <Secao titulo="Para hoje">
          {view.hoje.length === 0 ? (
            <Vazio texto="Nenhuma atividade vence hoje." />
          ) : (
            <ul className="space-y-2">
              {view.hoje.map((item) => (
                <ItemAtividade
                  key={item.id}
                  item={item}
                  concluida={data.progress[item.id]?.personal_status === 'concluida'}
                  pending={pendingId === item.id}
                  disabled={!!pendingId}
                  onToggle={() => void toggle(item)}
                />
              ))}
            </ul>
          )}
        </Secao>
      </div>

      <section aria-labelledby="estatisticas" className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
          <h2 id="estatisticas" className="font-semibold">
            Atividades de {ano}
          </h2>
          <Link to="/desempenho" className="text-sm font-medium text-indigo-800 underline dark:text-indigo-300">
            Ver outros anos
          </Link>
        </div>
        <Stat icon={ListChecks} label="Tarefas pendentes" value={view.pendentes} />
        <Stat icon={CheckCircle2} label="Tarefas concluídas" value={view.concluidas} />
        <Stat icon={FolderKanban} label="Trabalhos em andamento" value={view.trabalhosEmAndamento} />
        <Stat icon={ClipboardCheck} label="Próximas provas" value={view.proximasProvas.length} />
        <Stat
          icon={Clock3}
          label="Atividades atrasadas"
          value={view.atrasadas}
          tone={view.atrasadas > 0 ? 'danger' : undefined}
        />
        <Stat
          icon={CalendarDays}
          label="Próximo evento"
          value={view.proximoEvento ? formatDateTime(view.proximoEvento.starts_at).slice(0, 5) : '—'}
          hint={view.proximoEvento?.title}
        />
      </section>

      <Secao titulo="Próximos prazos (7 dias)">
        {view.proximos.length === 0 ? (
          <Vazio texto="Nenhum prazo nos próximos sete dias." />
        ) : (
          <ul className="space-y-2">
            {view.proximos.map((item) => (
              <ItemAtividade
                key={item.id}
                item={item}
                concluida={data.progress[item.id]?.personal_status === 'concluida'}
                pending={pendingId === item.id}
                disabled={!!pendingId}
                onToggle={() => void toggle(item)}
              />
            ))}
          </ul>
        )}
      </Secao>

      <div className="grid gap-8 md:grid-cols-2">
        <Secao titulo="Próximas provas">
          {view.proximasProvas.length === 0 ? (
            <Vazio texto="Nenhuma prova próxima." />
          ) : (
            <ul className="space-y-2">
              {view.proximasProvas.slice(0, 5).map((p) => (
                <li key={p.id}>
                  <Link
                    to={`/provas/${p.id}`}
                    className="block rounded-lg border border-slate-200 bg-white p-3 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800"
                  >
                    <span className="font-medium">{p.title}</span>
                    <span className="block text-sm text-slate-600 dark:text-slate-400">
                      {p.subjects?.name} · {formatDateTime(p.due_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Secao>

        <div data-tutorial="datas">
          <Secao titulo="Calendário resumido">
            {data.events.length === 0 ? (
              <Vazio texto="Sua agenda está livre por enquanto." />
            ) : (
              <ul className="space-y-2">
                {data.events.map((e) => (
                  <li
                    key={e.id}
                    className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <Link
                      to={linkEvento(e.id)}
                      className="font-semibold wrap-anywhere text-indigo-800 hover:underline dark:text-indigo-300"
                    >
                      {e.title}
                    </Link>
                    <span className="block text-sm text-slate-600 dark:text-slate-400">
                      {formatDateTime(e.starts_at)}
                      {e.classes?.name ? ` · ${e.classes.name}` : ''}
                      {e.location ? ` · ${e.location}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Secao>
        </div>
      </div>

      <Secao titulo="Avisos recentes">
        {data.announcements.length === 0 ? (
          <Vazio texto="Ainda não há avisos publicados." />
        ) : (
          <ul className="space-y-2">
            {data.announcements.map((a) => (
              <li
                key={a.id}
                className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
              >
                <Link
                  to={linkAviso(a.id)}
                  className="font-semibold wrap-anywhere text-indigo-800 hover:underline dark:text-indigo-300"
                >
                  {a.title}
                </Link>
                <span className="block text-sm text-slate-600 dark:text-slate-400">
                  {formatDateTime(a.published_at)}
                </span>
                <AutorConteudo autor={a.autor} className="mt-1" />
              </li>
            ))}
          </ul>
        )}
        <Link
          to="/avisos"
          className="mt-2 inline-block text-sm font-medium text-indigo-800 hover:underline dark:text-indigo-300"
        >
          Ver todos os avisos
        </Link>
      </Secao>

      <Secao titulo="Progresso da semana">
        {view.semana.total === 0 ? (
          <Vazio texto="O progresso aparecerá quando as atividades começarem a ser registradas nesta semana." />
        ) : (
          <div className="space-y-2" aria-label="Atividades da semana por dia">
            {view.semana.dias.map((d) => (
              <div key={d.key} className="grid grid-cols-[3rem_1fr_2.5rem] items-center gap-3 text-sm">
                <span className="text-slate-600 dark:text-slate-400">{d.label}</span>
                <div className="flex h-3 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="bg-emerald-600"
                    style={{ width: `${(d.concluidas / view.semana.max) * 100}%` }}
                    title={`${d.concluidas} concluídas`}
                  />
                  <div
                    className="bg-amber-500"
                    style={{ width: `${(d.pendentes / view.semana.max) * 100}%` }}
                    title={`${d.pendentes} pendentes`}
                  />
                </div>
                <span className="text-right text-slate-600 dark:text-slate-400">{d.concluidas + d.pendentes}</span>
              </div>
            ))}
            <p className="flex gap-4 pt-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
                Concluídas
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-amber-500" aria-hidden="true" />
                Pendentes
              </span>
            </p>
          </div>
        )}
      </Secao>
    </div>
  );
}

export function buildView(data: Data, now = Date.now()) {
  const today = dayKey(new Date(now));

  const withStatus = data.assignments.map((a) => ({
    ...a,
    dia: dayKey(a.due_at),
    estado: statusOf(a.due_at, data.progress[a.id]?.personal_status, now),
  }));

  const doAno = withStatus.filter((a) => a.dia.slice(0, 4) === today.slice(0, 4));
  const pendentes = doAno.filter((a) => a.estado === 'pendente').length;
  const concluidas = doAno.filter((a) => a.estado === 'concluida').length;
  const atrasadas = doAno.filter((a) => a.estado === 'atrasada').length;
  const trabalhosEmAndamento = doAno.filter(
    (a) => a.type === 'trabalho' && data.progress[a.id]?.personal_status === 'em_andamento',
  ).length;
  const proximasProvas = withStatus.filter((a) => a.type === 'prova' && new Date(a.due_at).getTime() >= now);

  const hoje = withStatus.filter((a) => a.dia === today);
  const limite = addDays(today, 7);
  const proximos = withStatus.filter((a) => a.dia > today && a.dia <= limite);

  // Semana (segunda a domingo) no fuso de São Paulo, agrupando pelo prazo.
  const weekdayIdx = new Date(`${today}T12:00:00Z`).getUTCDay();
  const monday = addDays(today, -((weekdayIdx + 6) % 7));
  const labels = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  const dias = labels.map((label, i) => {
    const key = addDays(monday, i);
    const doDia = withStatus.filter((a) => a.dia === key);
    return {
      key,
      label,
      concluidas: doDia.filter((a) => a.estado === 'concluida').length,
      pendentes: doDia.filter((a) => a.estado !== 'concluida').length,
    };
  });
  const total = dias.reduce((s, d) => s + d.concluidas + d.pendentes, 0);
  const max = Math.max(1, ...dias.map((d) => d.concluidas + d.pendentes));

  return {
    pendentes,
    concluidas,
    atrasadas,
    trabalhosEmAndamento,
    proximasProvas,
    hoje,
    proximos,
    semana: { dias, total, max },
    proximoEvento: data.events[0] ?? null,
  };
}

type ItemView = AssignmentRow & { estado: ItemStatus };

function caminhoDe(item: AssignmentRow): string {
  const secao = item.type === 'licao_casa' ? 'licoes' : item.type === 'trabalho' ? 'trabalhos' : 'provas';
  return `/${secao}/${item.id}`;
}

function ItemAtividade({
  item,
  concluida,
  pending,
  disabled,
  onToggle,
}: {
  item: ItemView;
  concluida: boolean;
  pending: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  const rotulo = item.estado === 'concluida' ? 'Concluída' : item.estado === 'atrasada' ? 'Atrasada' : 'Pendente';
  const cor =
    item.estado === 'atrasada'
      ? 'text-red-700 dark:text-red-300'
      : item.estado === 'concluida'
        ? 'text-emerald-800 dark:text-emerald-300'
        : 'text-amber-800 dark:text-amber-300';
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
      <div className="min-w-0">
        <Link
          to={caminhoDe(item)}
          className="font-semibold wrap-anywhere text-indigo-800 hover:underline dark:text-indigo-300"
        >
          {item.title}
        </Link>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          <span
            className="inline-block size-2.5 rounded-full align-middle"
            style={{ backgroundColor: item.subjects?.color }}
            aria-hidden="true"
          />{' '}
          {item.subjects?.name} · {item.classes?.name} · {TYPE_LABEL[item.type]} · Prazo: {formatDateTime(item.due_at)}
        </p>
        <p className={`mt-1 text-xs font-medium uppercase tracking-wide ${cor}`}>{rotulo}</p>
      </div>
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        className="min-h-12 w-full shrink-0 rounded-xl bg-indigo-700 px-4 py-3 text-[15px] font-semibold text-white hover:bg-indigo-800 active:scale-[0.99] disabled:opacity-60 sm:w-auto sm:min-h-11 sm:py-2 sm:text-sm"
      >
        {pending ? 'Salvando…' : concluida ? 'Desfazer conclusão' : 'Marcar como concluída'}
      </button>
    </li>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: number | string;
  hint?: string;
  tone?: 'danger';
}) {
  const alerta = tone === 'danger';
  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-1">
        <p className={`text-xl font-bold tabular-nums sm:text-2xl ${alerta ? 'text-red-700 dark:text-red-300' : ''}`}>
          {value}
        </p>
        <Icon
          aria-hidden
          className={`size-5 shrink-0 ${alerta ? 'text-red-600' : 'text-indigo-700 dark:text-indigo-300'}`}
        />
      </div>
      <p className="mt-1 text-[13px] leading-snug text-slate-600 sm:text-sm dark:text-slate-400">{label}</p>
      {hint && <p className="mt-1 truncate text-xs text-slate-600 dark:text-slate-300">{hint}</p>}
    </div>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo}>
      <h2 className="mb-3 text-lg font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

function Vazio({ texto }: { texto: string }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-400">
      {texto}
    </p>
  );
}
