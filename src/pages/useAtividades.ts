import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useTurmaPrincipal } from '../lib/useTurmaPrincipal';
import {
  loadAssignments,
  loadProgressMap,
  saveProgress,
  type AssignmentRow,
  type AssignmentType,
  type Progress,
  type ProgressStatus,
} from './assignmentUtils';

export function useAtividades(tipo?: AssignmentType) {
  const userId = useAuth().session?.user.id;
  const { principalId, principal, pendentes, carregando, erro } = useTurmaPrincipal();
  const [items, setItems] = useState<AssignmentRow[] | null>(null);
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [falha, setFalha] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || carregando || erro) return;
    let ativo = true;
    setItems(null);
    setFalha(null);
    Promise.all([loadAssignments(tipo, principalId), loadProgressMap(userId)])
      .then(([lista, mapa]) => {
        if (!ativo) return;
        setItems(lista);
        setProgress(mapa);
      })
      .catch(() => {
        if (ativo) setFalha('Não foi possível carregar as atividades. Verifique sua conexão.');
      });
    return () => {
      ativo = false;
    };
  }, [userId, tipo, principalId, carregando, erro]);

  async function mudar(item: AssignmentRow, status: ProgressStatus) {
    if (!userId || pendingId) return;
    setPendingId(item.id);
    setError(null);
    try {
      const falha = await saveProgress(item.id, userId, status);
      if (falha) throw new Error(falha);
      setProgress((anterior) => ({
        ...anterior,
        [item.id]: {
          assignment_id: item.id,
          personal_status: status,
          completed_at: status === 'concluida' ? new Date().toISOString() : null,
        },
      }));
    } catch {
      setError('Não foi possível salvar sua alteração. Tente novamente.');
    } finally {
      setPendingId(null);
    }
  }

  return { items, progress, pendentes, carregando, principal, falha: erro ?? falha, error, pendingId, mudar };
}
