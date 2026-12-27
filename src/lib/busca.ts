export const LIMITE_BUSCA = 100;

export function termoBusca(valor: string) {
  return Array.from(valor.normalize('NFC').trim().replace(/\s+/g, ' ')).slice(0, LIMITE_BUSCA).join('');
}

export function textoComparavel(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim()
    .replace(/\s+/g, ' ');
}

const letras: Record<string, string> = {
  a: '[aáàãâäÁÀÃÂÄ]',
  c: '[cçÇ]',
  e: '[eéèêëÉÈÊË]',
  i: '[iíìîïÍÌÎÏ]',
  o: '[oóòõôöÓÒÕÔÖ]',
  u: '[uúùûüÚÙÛÜ]',
  n: '[nñÑ]',
};

// No PostgREST, imatch aceita uma expressão regular. A entrada deve ser literal.
// Só os grupos de letras definidos acima têm significado especial.
export function padraoBusca(valor: string) {
  return textoComparavel(termoBusca(valor))
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/[aceioun]/g, (letra) => letras[letra]);
}
