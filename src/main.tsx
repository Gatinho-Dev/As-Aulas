import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import LimiteErro from './components/LimiteErro';
import { aplicarTemaSalvo } from './theme';
import './index.css';

aplicarTemaSalvo();

const Demonstracao = lazy(() => import('./pages/Demonstracao'));
const App = lazy(() => import('./App'));
const url = import.meta.env.VITE_SUPABASE_URL;
const configurado = /^https?:\/\//.test(url) && !!import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LimiteErro>
      <Suspense
        fallback={
          <p role="status" className="p-8 text-center">
            Carregando As Aulas…
          </p>
        }
      >
        {window.location.pathname.replace(/\/$/, '') === '/demonstracao' ? (
          <Demonstracao />
        ) : configurado ? (
          <App />
        ) : (
          <main role="alert" className="mx-auto max-w-lg space-y-4 p-8">
            <h1 className="text-xl font-bold">As Aulas</h1>
            <p>Falta configurar a conexão com a escola. Avise a administração.</p>
            <a className="font-semibold underline" href="/demonstracao">
              Abrir demonstração local
            </a>
            {import.meta.env.DEV && <p>Preencha o arquivo .env.local conforme o .env.example e reinicie o servidor.</p>}
          </main>
        )}
      </Suspense>
    </LimiteErro>
  </StrictMode>,
);
