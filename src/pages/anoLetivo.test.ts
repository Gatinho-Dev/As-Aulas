import { describe, expect, it, vi } from 'vitest';
import {
  anosEntrega,
  avisoDaTurma,
  dayKey,
  ordenarPorPrazo,
  prazoISO,
  prazoLocal,
  type AssignmentRow,
} from './assignmentUtils';
import { buildView } from './Dashboard';
import { todasPaginas } from '../lib/paginacao';

vi.mock('../lib/supabase', () => ({ supabase: {} }));

const atividade = (due_at: string): AssignmentRow => ({ id: due_at, due_at, title: 'Lição', type: 'licao_casa' });

describe('calendário da escola', () => {
  it('faz a virada do ano à meia-noite de São Paulo', () => {
    expect(dayKey('2027-01-01T02:59:59Z')).toBe('2026-12-31');
    expect(dayKey('2027-01-01T03:00:00Z')).toBe('2027-01-01');
    expect(anosEntrega([atividade('2027-01-01T02:00:00Z'), atividade('2027-02-03T10:00:00Z')])).toEqual([
      '2027',
      '2026',
    ]);
  });
  it.each([
    ['2027-01-01T00:00', '2027-01-01T03:00:00.000Z'],
    ['2027-12-31T23:59', '2028-01-01T02:59:00.000Z'],
    ['2028-02-29T10:01', '2028-02-29T13:01:00.000Z'],
  ])('mantém a hora digitada ao salvar e editar %s', (local, iso) => {
    expect(prazoISO(local)).toBe(iso);
    expect(prazoLocal(iso)).toBe(local);
  });
  it.each(['', '2027-02-29T08:00', '2027-02-01T25:00', '2027-04-31T09:00'])('rejeita data inválida %s', (valor) => {
    expect(prazoISO(valor)).toBeNull();
  });
  it('separa atrasadas das pendentes e inclui todo o sétimo dia mesmo em janeiro', () => {
    const assignments = [
      '2025-12-31T12:00Z',
      '2026-12-30T10:00Z',
      '2026-12-31T22:00Z',
      '2027-01-08T02:59Z',
      '2027-01-08T03:00Z',
    ].map(atividade);
    const view = buildView(
      { assignments, progress: {}, announcements: [], events: [] },
      Date.parse('2026-12-31T10:00Z'),
    );
    expect(view.atrasadas).toBe(1);
    expect(view.pendentes).toBe(1);
    expect(view.hoje).toHaveLength(1);
    expect(view.proximos.map((i) => i.dia)).toEqual(['2027-01-07']);
  });
  it('prioriza próximos prazos, atrasos recentes e depois as concluídas sem alterar o calendário', () => {
    const itens = ['2025-12-01', '2026-12-01', '2027-01-02', '2027-01-04', '2027-01-03'].map(atividade);
    const lista = ordenarPorPrazo(
      itens,
      {
        '2027-01-02': { assignment_id: '2027-01-02', personal_status: 'concluida', completed_at: null },
      },
      Date.parse('2027-01-01'),
    );
    expect(lista.map((i) => i.id)).toEqual(['2027-01-03', '2027-01-04', '2026-12-01', '2025-12-01', '2027-01-02']);
    expect(itens[0].id).toBe('2025-12-01');
  });
  it('preserva avisos globais e limita os demais à sala selecionada', () => {
    const aviso = { announcement_targets: [{ class_id: 'a' }] };
    expect(avisoDaTurma({ is_global: true }, 'b')).toBe(true);
    expect(avisoDaTurma(aviso, 'a')).toBe(true);
    expect(avisoDaTurma(aviso, 'b')).toBe(false);
    expect(avisoDaTurma(aviso, null)).toBe(true);
  });
});

describe('paginação', () => {
  it('respeita limites menores do servidor', async () => {
    const todos = await todasPaginas(async (inicio) => ({ data: [inicio], error: null, count: 3 }));
    expect(todos).toEqual([0, 1, 2]);
  });
  it('não entrega resultados parciais após erro', async () => {
    await expect(
      todasPaginas(async (inicio) => ({
        data: [inicio],
        error: inicio ? { message: 'falha' } : null,
        count: 3,
      })),
    ).rejects.toThrow('falha');
  });
});
