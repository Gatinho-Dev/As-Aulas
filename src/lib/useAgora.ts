import { useEffect, useState } from 'react';

// Atualiza prazos e a data após a virada do dia ou ao voltar para uma aba suspensa.
export function useAgora() {
  const [agora, setAgora] = useState(Date.now);
  useEffect(() => {
    const atualizar = () => setAgora(Date.now());
    const timer = window.setInterval(atualizar, 30_000);
    document.addEventListener('visibilitychange', atualizar);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', atualizar);
    };
  }, []);
  return agora;
}
