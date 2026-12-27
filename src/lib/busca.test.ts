import { describe, expect, it } from 'vitest';
import { padraoBusca, termoBusca, textoComparavel } from './busca';

describe('busca em português', () => {
  it('encontra títulos com e sem acentos, inclusive com letras maiúsculas', () => {
    const procura = (termo: string) => new RegExp(padraoBusca(termo), 'iu');
    expect(procura('Licao').test('Lição de História')).toBe(true);
    expect(procura('Matemática').test('MATEMATICA')).toBe(true);
    expect(procura('reuniao').test('REUNIÃO')).toBe(true);
    expect(procura('  si\u0301labas   to\u0302nicas ').test('Sílabas tônicas')).toBe(true);
    expect(procura('avaliacão').test('Aula de inglês')).toBe(false);
  });

  it('preserva caracteres literais nos títulos', () => {
    for (const termo of [
      '3,5%',
      'x+y',
      'a.b',
      '[A]',
      '(A|B)',
      'C++',
      '.*',
      'a_b',
      '$5',
      '^abc',
      'X?',
      'a{3}',
      'a\\b',
    ]) {
      const padrao = new RegExp(padraoBusca(termo), 'iu');
      expect(padrao.test(termo)).toBe(true);
      expect(padrao.test('abcabcabc')).toBe(false);
    }
  });

  it('limita a consulta e ignora variações de espaços e acentuação nos filtros locais', () => {
    expect(termoBusca('  teste\n  de   turma ')).toBe('teste de turma');
    expect(termoBusca('x'.repeat(120))).toHaveLength(100);
    expect(textoComparavel('  João   Luís ')).toBe('joao luis');
    expect(textoComparavel('Índice')).toBe(textoComparavel('indice'));
  });
});
