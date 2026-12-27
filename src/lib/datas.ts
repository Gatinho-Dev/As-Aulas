export const TZ = 'America/Sao_Paulo';

// Reutiliza os formatadores ao desenhar listas longas, inclusive no Tutor.
const opcoes: Intl.DateTimeFormatOptions = { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' };
const data = new Intl.DateTimeFormat('pt-BR', opcoes);
const dataHora = new Intl.DateTimeFormat('pt-BR', { ...opcoes, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function formatDateTime(iso: string): string {
  const instante = Date.parse(iso);
  return Number.isFinite(instante) ? dataHora.format(instante) : '';
}

export function formatDate(iso: string): string {
  // Uma coluna DATE representa o dia inteiro, sem conversão da meia-noite UTC.
  const instante = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + 'T12:00:00Z' : iso);
  return Number.isFinite(instante) ? data.format(instante) : '';
}

const dataSP = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ });
const horaSP = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function prazoLocal(iso: string): string {
  return dayKey(iso) + 'T' + horaSP.format(new Date(iso));
}

// datetime-local não carrega fuso. Calcula o deslocamento da escola e valida a volta,
// inclusive para datas inexistentes, sem depender do relógio local do navegador.
export function prazoISO(valor: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  const base = Date.parse(valor + 'Z');
  if (!Number.isFinite(base)) return null;
  const local = prazoLocal(new Date(base).toISOString());
  const iso = new Date(base + (base - Date.parse(local + 'Z'))).toISOString();
  return prazoLocal(iso) === valor ? iso : null;
}

/** Chave YYYY-MM-DD do dia no fuso de São Paulo. */
export function dayKey(date: Date | string): string {
  return dataSP.format(new Date(date));
}

/** Soma dias a uma chave YYYY-MM-DD. */
export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Dias inteiros entre duas chaves YYYY-MM-DD (b - a). */
export function diffDays(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}
