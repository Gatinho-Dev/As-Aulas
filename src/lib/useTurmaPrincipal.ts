import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useAuth } from '../auth/AuthContext';

export type MinhaTurma = {
  class_id: string;
  name: string;
  school_year: number;
  shift: string | null;
};

export function useTurmaPrincipal() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [minhasTurmas, setMinhasTurmas] = useState<MinhaTurma[] | null>(null);
  const [pendentes, setPendentes] = useState<string[]>([]);
  const [removidas, setRemovidas] = useState<string[]>([]);
  const [principalId, setPrincipalId] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    if (!userId) {
      setMinhasTurmas(null);
      setPendentes([]);
      setRemovidas([]);
      setPrincipalId(null);
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErro(null);
    const [memRes, prefRes] = await Promise.all([
      supabase
        .from('class_memberships')
        .select('class_id, membership_status, classes(id, name, school_year, shift, active)')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }).order('class_id'),
      supabase.from('user_preferences').select('preferred_class_id').eq('user_id', userId).maybeSingle(),
    ]);
    if (memRes.error || prefRes.error) {
      setPrincipalId(null);
      setErro('Não foi possível carregar suas turmas.');
      setMinhasTurmas([]);
      setCarregando(false);
      return;
    }
    const vinculos = memRes.data;
    setPendentes(vinculos.filter(m => m.membership_status === 'pendente').map(m => m.class_id));
    setRemovidas(vinculos.filter(m => m.membership_status === 'removido').map(m => m.class_id));
    const lista = vinculos.flatMap(m => {
      const sala = Array.isArray(m.classes) ? m.classes[0] : m.classes;
      if (m.membership_status !== 'ativo' || !sala?.active) return [];
      return [{ class_id: m.class_id, name: sala.name, school_year: sala.school_year, shift: sala.shift }];
    });
    setMinhasTurmas(lista);
    const pref = prefRes.data?.preferred_class_id as string | undefined;
    setPrincipalId(pref && lista.some((t) => t.class_id === pref) ? pref : (lista[0]?.class_id ?? null));
    setCarregando(false);
  }, [userId]);

  useEffect(() => {
    void recarregar();
  }, [recarregar]);

  // Quando define em /turmas, as outras telas (Início, Lições...) atualizam na hora, sem precisar recarregar.
  useEffect(() => {
    const aoMudar = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id) setPrincipalId(id);
    };
    window.addEventListener('turma-principal-mudou', aoMudar);
    return () => window.removeEventListener('turma-principal-mudou', aoMudar);
  }, []);

  async function definirPrincipal(turmaId: string): Promise<string | null> {
    if (!userId) return 'Sessão expirada. Entre novamente.';
    const { error } = await supabase
      .from('user_preferences')
      .upsert({ user_id: userId, preferred_class_id: turmaId }, { onConflict: 'user_id' });
    if (error) return 'Não foi possível trocar a turma principal. Verifique se você está nela e tente de novo.';
    setPrincipalId(turmaId);
    // Avisa outras telas abertas na mesma aba/navegação.
    window.dispatchEvent(new CustomEvent('turma-principal-mudou', { detail: turmaId }));
    return null;
  }

  async function entrarEAtivar(turmaId: string) {
    const { data, error } = await supabase.rpc('solicitar_turma', { p_class_id: turmaId });
    if (error) return {
      erro: error.code === '42501' ? 'Vínculo indisponível. Consulte a direção.' : 'Não foi possível entrar na turma. Tente novamente.',
      pendente: false,
    };
    await recarregar();
    if (data === 'ativo') window.dispatchEvent(new CustomEvent('turma-principal-mudou', { detail: turmaId }));
    return { erro: null, pendente: data === 'pendente' };
  }

  const principal = minhasTurmas?.find((t) => t.class_id === principalId) ?? null;

  return { minhasTurmas, pendentes, removidas, principalId, principal, carregando, erro, recarregar, definirPrincipal, entrarEAtivar };
}
