import { todasPaginas } from '../lib/paginacao';
import { supabase } from '../lib/supabase';
import type { AutorResumo } from '../lib/pessoa';

import { dayKey } from '../lib/datas';
export { TZ, formatDateTime, formatDate, prazoLocal, prazoISO, dayKey, addDays, diffDays } from '../lib/datas';

export type AssignmentType = 'licao_casa' | 'trabalho' | 'prova';

export const TYPE_LABEL: Record<AssignmentType, string> = {
  licao_casa: 'Lição de casa',
  trabalho: 'Trabalho',
  prova: 'Prova',
};

export type AssignmentRow = {
  id: string;
  type: AssignmentType;
  title: string;
  due_at: string;
  priority?: 'baixa' | 'media' | 'alta';
  class_id?: string;
  subject_id?: string;
  classes?: { name: string } | null;
  subjects?: { name: string; color: string } | null;
  autor?: AutorResumo | null;
  professor?: string | null;
};

export type ProgressStatus = 'pendente' | 'em_andamento' | 'concluida';

export type Progress = {
  assignment_id: string;
  personal_status: ProgressStatus;
  completed_at: string | null;
};

export type ItemStatus = 'pendente' | 'concluida' | 'atrasada';

export function statusOf(dueIso: string, personal: ProgressStatus | undefined, agora = Date.now()): ItemStatus {
  if (personal === 'concluida') return 'concluida';
  return new Date(dueIso).getTime() < agora ? 'atrasada' : 'pendente';
}

// Dá prioridade ao que ainda pode ser entregue. Preserva a lista original, usada pelo calendário.
export function ordenarPorPrazo<T extends Pick<AssignmentRow, 'id' | 'due_at'>>(
  itens: T[],
  progresso: Record<string, Progress>,
  agora: number,
): T[] {
  return itens
    .map((item) => {
      const prazo = Date.parse(item.due_at);
      const concluida = progresso[item.id]?.personal_status === 'concluida';
      const grupo = concluida ? 2 : prazo < agora ? 1 : 0;
      return { item, grupo, ordem: grupo === 0 ? prazo : -prazo };
    })
    .sort((a, b) => a.grupo - b.grupo || a.ordem - b.ordem)
    .map(({ item }) => item);
}

/** Grava o progresso pessoal do aluno (um registro por aluno e atividade). */
export async function saveProgress(
  assignmentId: string,
  userId: string,
  personal: ProgressStatus,
): Promise<string | null> {
  const { error } = await supabase.from('assignment_progress').upsert(
    {
      assignment_id: assignmentId,
      user_id: userId,
      personal_status: personal,
      completed_at: personal === 'concluida' ? new Date().toISOString() : null,
    },
    { onConflict: 'assignment_id,user_id' },
  );
  return error ? error.message : null;
}

/** Mapa "turma:disciplina" -> nome do professor responsável. */
export async function carregarProfessores(): Promise<Record<string, string>> {
  const mapa: Record<string, string> = {};
  const linhas = await todasPaginas((inicio, fim) =>
    supabase
      .from('class_subjects')
      .select('class_id, subject_id, teacher_name', { count: 'exact' })
      .order('class_id')
      .order('subject_id')
      .range(inicio, fim),
  ).catch(() => []);
  for (const linha of linhas) {
    if (linha.teacher_name) mapa[`${linha.class_id}:${linha.subject_id}`] = linha.teacher_name;
  }
  return mapa;
}

export function professorDe(
  mapa: Record<string, string>,
  classId: string | null | undefined,
  subjectId: string | null | undefined,
): string | null {
  if (!classId || !subjectId) return null;
  return mapa[`${classId}:${subjectId}`] ?? null;
}

export async function loadAssignments(type?: AssignmentType, turmaId?: string | null): Promise<AssignmentRow[]> {
  const [linhas, professores] = await Promise.all([
    todasPaginas((inicio, fim) => {
      const query = supabase
        .from('assignments')
        .select(
          'id, type, title, due_at, priority, class_id, subject_id, classes(name), subjects(name, color), autor:profiles!assignments_created_by_fkey(display_name, avatar_path, accent_color)',
          { count: 'exact' },
        )
        .eq('status', 'publicada')
        .lte('published_at', new Date().toISOString());
      if (type) query.eq('type', type);
      if (turmaId) query.eq('class_id', turmaId);
      return query.order('due_at').order('id').range(inicio, fim);
    }),
    type ? carregarProfessores() : Promise.resolve({}),
  ]);
  return (linhas as unknown as AssignmentRow[]).map((linha) => ({
    ...linha,
    professor: professorDe(professores, linha.class_id, linha.subject_id),
  }));
}

export async function loadProgressMap(userId: string): Promise<Record<string, Progress>> {
  const linhas = await todasPaginas((inicio, fim) =>
    supabase
      .from('assignment_progress')
      .select('assignment_id, personal_status, completed_at', { count: 'exact' })
      .eq('user_id', userId)
      .order('assignment_id')
      .range(inicio, fim),
  );
  return Object.fromEntries(linhas.map((row) => [row.assignment_id, row]));
}

export function anosEntrega(itens: AssignmentRow[]): string[] {
  return Array.from(new Set(itens.map((i) => dayKey(i.due_at).slice(0, 4))))
    .sort()
    .reverse();
}

export function noAno(item: AssignmentRow, ano: string): boolean {
  return !ano || dayKey(item.due_at).slice(0, 4) === ano;
}

export function avisoDaTurma(
  aviso: { is_global?: boolean; announcement_targets?: { class_id: string }[] },
  turma: string | null,
): boolean {
  return !turma || !!aviso.is_global || !!aviso.announcement_targets?.some((t) => t.class_id === turma);
}
