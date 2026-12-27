export default function ErroDados({ mensagem, tentar }: { mensagem: string; tentar?: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
    >
      <p>{mensagem}</p>
      <button
        type="button"
        className="min-h-11 font-semibold underline"
        onClick={tentar ?? (() => window.location.reload())}
      >
        Tentar novamente
      </button>
    </div>
  );
}
