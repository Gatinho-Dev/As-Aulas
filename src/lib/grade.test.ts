import { describe, expect, it } from 'vitest';
import { GRADE, type Linha } from '../data/horario6D';
import { gradeValida, modeloDeGrade, numerarAulas, validarHorarios } from './grade';

describe('grade semanal', () => {
  it('continua lendo as grades antigas', () => {
    expect(gradeValida(GRADE)).toBe(true);
    expect(validarHorarios(GRADE)).toBeNull();
  });
  it('não aceita linha com dias ausentes ou aula sem número', () => {
    expect(gradeValida([{ tipo: 'aula', numero: 1, horario: '07:00–07:50', dias: [] }])).toBe(false);
    expect(gradeValida([{ ...GRADE[0], numero: null }])).toBe(false);
  });
  it('evita sobreposição e horário invertido', () => {
    expect(validarHorarios([GRADE[0], GRADE[0]])).toContain('anterior');
    expect(validarHorarios([{ ...GRADE[0], horario: '09:00–08:00' }])).toContain('início');
    expect(validarHorarios([{ ...GRADE[0], horario: '25:00–26:00' }])).toContain('início');
  });
  it('aceita diferentes traços ao importar e padroniza a gravação', () => {
    const linhas = [{ ...GRADE[0], horario: '07:00 - 07:50' }];
    expect(validarHorarios(linhas)).toBeNull();
    expect(numerarAulas(linhas)[0].horario).toBe('07:00–07:50');
    expect(validarHorarios([{ ...GRADE[0], horario: '07:00–07:50–08:00' }])).toContain('início');
  });
  it('renumera após remover uma aula e ignora o intervalo', () => {
    const linhas = numerarAulas(GRADE.slice(1));
    expect(linhas[0]).toMatchObject({ numero: 1 });
    expect(linhas[2]).toMatchObject({ numero: 2 });
    expect(GRADE[1]).toMatchObject({ numero: 2 });
  });
  it('impede publicar uma grade vazia ou incompleta', () => {
    const grade: Linha[] = [
      { tipo: 'aula', numero: 1, horario: '07:00–07:50', dias: Array(5).fill({ materia: ' ', professor: '' }) },
    ];
    expect(validarHorarios(grade)).toContain('Segunda-feira');
    expect(validarHorarios([])).toContain('aula');
  });
});

describe('modelos de grade', () => {
  it('mantém horários e intervalos sem reaproveitar automaticamente os professores ou disciplinas', () => {
    const modelo = modeloDeGrade(GRADE, false);
    expect(modelo.map((l) => [l.tipo, l.horario])).toEqual(GRADE.map((l) => [l.tipo, l.horario]));
    expect(modelo.filter((l) => l.tipo === 'aula').every((l) => l.dias.every((d) => !d.professor && !d.materia))).toBe(
      true,
    );
    expect(validarHorarios(modelo)).toMatch(/disciplina/);
  });
  it('permite incluir as matérias em um rascunho independente da origem', () => {
    const modelo = modeloDeGrade(GRADE, true);
    expect(validarHorarios(modelo)).toBeNull();
    const aula = modelo.find((l) => l.tipo === 'aula')!;
    const original = GRADE.find((l) => l.tipo === 'aula')!;
    expect(aula.dias[0]).toEqual({ materia: original.dias[0].materia, professor: '' });
    aula.dias[0].materia = 'Outra';
    expect(original.dias[0].materia).not.toBe('Outra');
  });
});
