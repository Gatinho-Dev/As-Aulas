// O navegador pode lançar SecurityError até ao acessar a propriedade de armazenamento.
// Só preferências locais, sem dados de autenticação, usam esta alternativa em memória.
function preferencias(tipo: 'sessionStorage' | 'localStorage') {
  const memoria = new Map<string, string | null>();
  return {
    ler(chave: string): string | null {
      if (memoria.has(chave)) return memoria.get(chave) ?? null;
      try {
        return window[tipo].getItem(chave);
      } catch {
        return null;
      }
    },
    gravar(chave: string, valor: string | null) {
      try {
        if (valor === null) window[tipo].removeItem(chave);
        else window[tipo].setItem(chave, valor);
        memoria.delete(chave);
      } catch {
        memoria.set(chave, valor);
      }
    },
  };
}

export const nestaAba = preferencias('sessionStorage');
export const nesteNavegador = preferencias('localStorage');
