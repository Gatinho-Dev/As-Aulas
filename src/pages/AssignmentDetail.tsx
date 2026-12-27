import { linkWeb } from '../lib/links';
import { useAgora } from '../lib/useAgora';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthContext';
import AutorConteudo from '../components/AutorConteudo';
import ProfessorResponsavel from '../components/ProfessorResponsavel';
import type { AutorResumo } from '../lib/pessoa';
import {
  carregarProfessores,
  formatDateTime,
  professorDe,
  saveProgress,
  statusOf,
  type AssignmentType,
  type Progress,
} from './assignmentUtils';
import { labelStatus } from './Assignments';

type Detail = {
  id: string;
  type: AssignmentType;
  title: string;
  description: string | null;
  instructions: string | null;
  reference_materials: string | null;
  links: { label?: string; url: string }[];
  due_at: string;
  priority: string;
  classes: { name: string } | null;
  subjects: { name: string; color: string } | null;
  autor: AutorResumo | null;
  class_id: string;
  subject_id: string;
  professor: string | null;
};

export default function AssignmentDetail() {
  const { id } = useParams();
  const { session } = useAuth();
  const userId = session?.user.id;
  if (!id || !userId) return null;
  return <ConteudoAtividade key={id + userId} id={id} userId={userId} />;
}

function ConteudoAtividade({ id, userId }: { id: string; userId: string }) {
  const agora = useAgora();
  const { state } = useLocation();
  const [item, setItem] = useState<Detail | null | undefined>(undefined);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let ativo = true;
    async function carregar() {
      const [a, p, professores] = await Promise.all([
        supabase
          .from('assignments')
          .select(
            'id, type, title, description, instructions, reference_materials, links, due_at, priority, class_id, subject_id, classes(name), subjects(name, color), autor:profiles!assignments_created_by_fkey(display_name, avatar_path, accent_color)',
          )
          .eq('id', id)
          .eq('status', 'publicada')
          .lte('published_at', new Date().toISOString())
          .maybeSingle(),
        supabase
          .from('assignment_progress')
          .select('assignment_id, personal_status, completed_at')
          .eq('assignment_id', id)
          .eq('user_id', userId)
          .maybeSingle(),
        carregarProfessores(),
      ]);
      if (!ativo) return;
      if (a.error || p.error) {
        setError('Não foi possível carregar esta atividade. Tente novamente.');
        setItem(null);
        return;
      }
      const encontrado = (a.data as unknown as Detail | null) ?? null;
      setItem(
        encontrado
          ? { ...encontrado, professor: professorDe(professores, encontrado.class_id, encontrado.subject_id) }
          : null,
      );
      setProgress((p.data as Progress | null) ?? null);
    }
    void carregar();
    return () => {
      ativo = false;
    };
  }, [id, userId]);

  async function toggle() {
    if (!item || busy) return;
    const personal_status = progress?.personal_status === 'concluida' ? 'pendente' : 'concluida';
    setBusy(true);
    setError(null);
    try {
      const falha = await saveProgress(id, userId, personal_status);
      if (falha) throw new Error(falha);
      setProgress({
        assignment_id: id,
        personal_status,
        completed_at: personal_status === 'concluida' ? new Date().toISOString() : null,
      });
    } catch {
      setError('Não foi possível salvar sua alteração. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  if (item === undefined) {
    return <div className="h-40 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" role="status" />;
  }

  if (item === null) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">{error ?? 'Esta atividade não existe ou você não tem acesso a ela.'}</p>
        <Link to="/" className="mt-3 inline-block text-indigo-700 hover:underline dark:text-indigo-300">
          Voltar para a visão geral
        </Link>
      </div>
    );
  }

  const links = Array.isArray(item.links) ? item.links.filter((l) => linkWeb(l?.url)) : [];
  const status = statusOf(item.due_at, progress?.personal_status, agora);
  const [rota, secao] = {
    licao_casa: ['/licoes', 'Lições de casa'],
    trabalho: ['/trabalhos', 'Trabalhos'],
    prova: ['/provas', 'Provas'],
  }[item.type] ?? ['/', 'Visão geral'];

  const turma = typeof state?.origem === 'string' && /^\/turmas\/[a-zA-Z0-9-]+$/.test(state.origem);
  const origem = turma || state?.origem === '/desempenho' ? state.origem : rota;
  const filtros =
    state?.origem === origem && typeof state?.filtros === 'string' && state.filtros.startsWith('?')
      ? state.filtros
      : '';
  return (
    <article className="space-y-6">
      <Link
        to={origem + filtros}
        state={{ voltarAtividade: item.id }}
        className="text-sm font-medium text-indigo-700 hover:underline dark:text-indigo-300"
      >
        ← {turma ? 'Voltar à turma' : origem === '/desempenho' ? 'Meu Desempenho' : secao}
      </Link>
      <header>
        <h1 className="text-2xl font-bold">{item.title}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {item.subjects?.name} · {item.classes?.name} · Entrega: {formatDateTime(item.due_at)} · {labelStatus(status)}
        </p>
        <ProfessorResponsavel nome={item.professor} prefixo="Professor(a) responsável" className="mt-2" />
        <AutorConteudo autor={item.autor} className="mt-0.5" />
      </header>

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={() => void toggle()}
        disabled={busy}
        className="rounded-lg bg-indigo-700 px-4 py-2.5 font-semibold text-white hover:bg-indigo-800 disabled:opacity-60"
      >
        {busy
          ? 'Salvando…'
          : progress?.personal_status === 'concluida'
            ? 'Desfazer conclusão'
            : 'Marcar como concluída'}
      </button>

      <Section titulo="Descrição" texto={item.description} />
      <Section titulo="Instruções" texto={item.instructions} />
      <Section titulo="Materiais de referência" texto={item.reference_materials} />

      {links.length > 0 && (
        <section>
          <h2 className="font-semibold">Links</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {links.map((l, i) => (
              <li key={i}>
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-700 hover:underline dark:text-indigo-300"
                >
                  {(typeof l.label === 'string' && l.label) || l.url}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

function Section({ titulo, texto }: { titulo: string; texto: string | null }) {
  if (!texto) return null;
  return (
    <section>
      <h2 className="font-semibold">{titulo}</h2>
      <p className="mt-2 whitespace-pre-line text-slate-700 dark:text-slate-300">{texto}</p>
    </section>
  );
}
