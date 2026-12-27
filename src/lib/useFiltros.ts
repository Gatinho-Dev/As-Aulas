import { useSearchParams } from 'react-router-dom';

// Mantém a seleção ao abrir um detalhe, voltar no navegador ou recarregar a lista.
// Substituir evita criar uma entrada no histórico a cada mudança de filtro.
export function useFiltros() {
  const [parametros, substituir] = useSearchParams();
  function alterar(campo: string, valor: string) {
    // BrowserRouter já atualizou a URL mesmo se a renderização anterior ainda estiver em transição.
    const proximos = new URLSearchParams(window.location.search);
    proximos.set(campo, valor);
    substituir(proximos, { replace: true });
  }
  function limpar(iniciais: Record<string, string> = {}) {
    substituir(iniciais, { replace: true });
  }
  return { parametros, alterar, limpar };
}
