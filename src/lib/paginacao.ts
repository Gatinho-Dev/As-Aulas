// A API limita cada resposta. A consulta deve sempre ordenar também por uma chave única.
export async function todasPaginas<T>(
  buscar: (
    inicio: number,
    fim: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
    count?: number | null;
  }>,
): Promise<T[]> {
  const linhas: T[] = [];
  const tamanho = 500;
  while (true) {
    const { data, error, count } = await buscar(linhas.length, linhas.length + tamanho - 1);
    if (error) throw new Error(error.message);
    if (!data?.length) return linhas;
    linhas.push(...data);
    if (count != null ? linhas.length >= count : data.length < tamanho) return linhas;
  }
}
