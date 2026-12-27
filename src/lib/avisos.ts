import { supabase } from './supabase';
import { todasPaginas } from './paginacao';
import type { AutorResumo } from './pessoa';

export type Aviso = {
  id: string;
  title: string;
  body: string;
  category: string;
  importance: 'normal' | 'importante' | 'urgente';
  is_global: boolean;
  link_url: string | null;
  published_at: string;
  autor: AutorResumo | null;
  announcement_targets: { class_id: string; classes: { name: string } | null }[];
};

export async function carregarAvisos(alvo?: string | null): Promise<Aviso[]> {
  const agora = new Date().toISOString();
  const lista = await todasPaginas((inicio, fim) => {
    const busca = supabase
      .from('announcements')
      .select(
        'id, title, body, category, importance, is_global, link_url, published_at, autor:profiles!announcements_author_id_fkey(display_name, avatar_path, accent_color), announcement_targets(class_id, classes(name))',
        { count: 'exact' },
      )
      .eq('status', 'publicado')
      .lte('published_at', agora)
      .or('expires_at.is.null,expires_at.gt.' + agora);
    if (alvo) busca.eq('id', alvo);
    return busca.order('published_at', { ascending: false }).order('id').range(inicio, fim);
  });
  return lista as unknown as Aviso[];
}
