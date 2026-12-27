import { anosEntrega, type AssignmentRow } from '../pages/assignmentUtils';

export default function FiltroAno({
  itens,
  ano,
  onChange,
}: {
  itens: AssignmentRow[];
  ano: string;
  onChange: (valor: string) => void;
}) {
  const anos = anosEntrega(itens);
  if (ano && !anos.includes(ano)) anos.unshift(ano);
  return (
    <label className="grid gap-1 text-sm font-medium">
      <span>Ano da entrega</span>
      <select
        value={ano}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
      >
        <option value="">Todos os anos</option>
        {anos.map((valor) => (
          <option key={valor}>{valor}</option>
        ))}
      </select>
    </label>
  );
}
