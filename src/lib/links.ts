export function linkWeb(url: unknown): url is string {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false;
  try {
    return !!new URL(url).hostname;
  } catch {
    return false;
  }
}

export const linkAviso = (id: string) => '/avisos?aviso=' + encodeURIComponent(id);
export const linkEvento = (id: string) => '/calendario?evento=' + encodeURIComponent(id);

// Os registros anteriores à página de detalhes têm apenas o endereço do mural ou calendário.
export function destinoNotificacao(item: {
  link_path: string;
  announcement_id?: string | null;
  event_id?: string | null;
}): string {
  if (item.announcement_id) return linkAviso(item.announcement_id);
  if (item.event_id) return linkEvento(item.event_id);
  return /^\/(?![\/\\])/.test(item.link_path) ? item.link_path : '/';
}
