import { Component, type ReactNode } from 'react';

export default class LimiteErro extends Component<{ children: ReactNode }, { falha: boolean }> {
  state = { falha: false };

  static getDerivedStateFromError() {
    return { falha: true };
  }

  render() {
    if (!this.state.falha) return this.props.children;
    return (
      <section role="alert" className="mx-auto max-w-lg space-y-4 p-8">
        <h1 className="text-xl font-bold">Não foi possível abrir esta página</h1>
        <p>Verifique sua conexão e recarregue a página. Se o problema continuar, avise a escola.</p>
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            className="rounded-lg bg-indigo-700 px-4 py-3 text-white"
            onClick={() => window.location.reload()}
          >
            Recarregar
          </button>
          <a href="/" className="underline">
            Voltar ao início
          </a>
        </div>
      </section>
    );
  }
}
