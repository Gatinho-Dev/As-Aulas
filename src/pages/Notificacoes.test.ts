import { beforeEach, describe, expect, it, vi } from 'vitest';

const estado = vi.hoisted(() => ({
  contador: null as number | null,
  notificacoes: [] as { id: string; kind: string }[],
  lidas: [] as string[],
  prefs: { notif_avisos: true, notif_atividades: true, notif_eventos: true } as Record<string, boolean>,
  erroLidas: null as string | null,
}));

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: async () => estado.contador == null
      ? { data: null, error: { code: 'PGRST202' } }
      : { data: estado.contador, error: null },
    from: (tabela: string) => ({
      select: () => {
        if (tabela === 'notifications' || tabela === 'notification_reads') {
          const leituras = tabela === 'notification_reads';
          const lista = leituras ? estado.lidas.map((notification_id) => ({ notification_id })) : estado.notificacoes;
          const query = {
            eq: () => query,
            order: () => query,
            range: (inicio: number, fim: number) => Promise.resolve({
              data: lista.slice(inicio, fim + 1),
              count: lista.length,
              error: leituras && estado.erroLidas ? { message: estado.erroLidas } : null,
            }),
          };
          return query;
        }
        return {
          eq: () => ({ maybeSingle: () => Promise.resolve({ data: estado.prefs, error: null }) }),
        };
      },
    }),
  },
}));

import { loadUnreadCount } from './Notificacoes';

const tresNaoLidasDeDoisTipos = [
  { id: 'n1', kind: 'nova_atividade' },
  { id: 'n2', kind: 'novo_aviso' },
  { id: 'n3', kind: 'evento_importante' },
  { id: 'n4', kind: 'prova_proxima' },
  { id: 'n5', kind: 'novo_aviso' },
];

describe('loadUnreadCount', () => {
  beforeEach(() => {
    estado.contador = null;
    estado.notificacoes = tresNaoLidasDeDoisTipos;
    estado.lidas = ['n1', 'n2'];
    estado.prefs = { notif_avisos: true, notif_atividades: true, notif_eventos: true };
    estado.erroLidas = null;
  });

  it('usa o total fornecido pelo banco sem baixar o histórico', async () => {
    estado.contador = 1280;
    expect(await loadUnreadCount('usuario-1')).toBe(1280);
  });

  it('considera páginas além das 100 primeiras e leituras antigas', async () => {
    estado.notificacoes = Array.from({length: 1050}, (_, i) => ({id: String(i), kind: 'novo_aviso'}));
    estado.lidas = estado.notificacoes.slice(0, 1010).map((n) => n.id);
    expect(await loadUnreadCount('usuario-1')).toBe(40);
  });

  it('subtrai as notificações lidas do total', async () => {
    expect(await loadUnreadCount('usuario-1')).toBe(3);
  });

  it('retorna zero quando todas estão lidas', async () => {
    estado.lidas = tresNaoLidasDeDoisTipos.map((n) => n.id);
    expect(await loadUnreadCount('usuario-1')).toBe(0);
  });

  it('retorna zero em caso de erro, sem mostrar contador falso', async () => {
    estado.erroLidas = 'permission denied';
    expect(await loadUnreadCount('usuario-1')).toBe(0);
  });

  it('não conta tipos que o aluno desligou nas preferências', async () => {
    estado.prefs = { notif_avisos: false, notif_atividades: true, notif_eventos: true };
    // n2 e n5 são avisos (desligados) e n2 já está lida: sobram n3 e n4.
    expect(await loadUnreadCount('usuario-1')).toBe(2);
  });
});
