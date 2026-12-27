import { aplicarTema, type Tema } from '../theme';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export type Profile = {
  id: string;
  display_name: string;
  tema: Tema;
  username: string | null;
  avatar_path: string | null;
  role: 'admin' | 'student' | 'teacher';
  active: boolean;
  tutorial_concluido_em: string | null;
  /** Conta de demonstração: o tutorial abre em todo acesso, mesmo já concluído. */
  tutorial_sempre_visivel: boolean;
  profile_completed_at: string | null;
};

const CAMPOS_PERFIL =
  'id, display_name, tema, username, avatar_path, role, active, tutorial_concluido_em, tutorial_sempre_visivel, profile_completed_at';

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  profileError: boolean;
  escuro: boolean;
  salvandoTema: boolean;
  salvarTema: (tema: Tema) => Promise<boolean>;
  signIn: (nick: string, password: string) => Promise<string | null>;
  signUp: (name: string, nick: string, password: string, classId: string) => Promise<string | null>;
  signInTeacher: (email: string, password: string) => Promise<string | null>;
  signUpTeacher: (
    fullName: string,
    email: string,
    password: string,
    subject: string,
    classes: string[],
  ) => Promise<{ error: string | null; confirmed: boolean }>;
  signInWithGoogle: () => Promise<string | null>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  concluirTutorial: (concluido: boolean) => Promise<string | null>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const [saida, setSaida] = useState<'normal' | 'saindo' | 'local' | 'falha'>('normal');
  const [profileError, setProfileError] = useState(false);
  const [inicializado, setInicializado] = useState(false);
  const userId = session?.user.id;
  const versao = useRef(0);
  const [escuro, setEscuro] = useState(() => document.documentElement.classList.contains('dark'));
  const [salvandoTema, setSalvandoTema] = useState(false);

  useEffect(() => {
    if (!profile?.id || profile.id !== userId) return;
    const atualizar = () => setEscuro(aplicarTema(profile.tema ?? 'sistema'));
    atualizar();
    const sistema = window.matchMedia('(prefers-color-scheme: dark)');
    sistema.addEventListener('change', atualizar);
    return () => sistema.removeEventListener('change', atualizar);
  }, [userId, profile?.id, profile?.tema]);

  async function salvarTema(tema: Tema) {
    if (!userId || !profile || salvandoTema) return false;
    const anterior = profile.tema;
    const escolher = (valor: Tema) => setProfile((p) => (p?.id === userId ? { ...p, tema: valor } : p));
    setSalvandoTema(true);
    escolher(tema);
    try {
      const { error } = await supabase.from('profiles').update({ tema }).eq('id', userId).select('id').single();
      if (error) throw error;
      return true;
    } catch {
      escolher(anterior);
      return false;
    } finally {
      setSalvandoTema(false);
    }
  }

  useEffect(() => {
    // INITIAL_SESSION também cobre a restauração inicial e o retorno OAuth.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (_event === 'SIGNED_IN') setSaida('normal');
      setInicializado(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const refreshProfile = useCallback(async () => {
    const atual = ++versao.current;
    setProfileError(false);
    if (!userId) {
      setProfile(null);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase.from('profiles').select(CAMPOS_PERFIL).eq('id', userId).maybeSingle();
    if (atual !== versao.current) return;
    setProfile(error ? null : (data as Profile | null));
    setProfileError(!!error || !data);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    if (!inicializado) return;
    setLoading(true);
    void refreshProfile();
    return () => {
      versao.current++;
    };
  }, [inicializado, refreshProfile]);

  async function signIn(nick: string, password: string) {
    // O nick aponta para o e-mail interno da conta. Trocar o nick depois não quebra o login.
    const { data: email, error: erroBusca } = await supabase.rpc('email_de_login_por_nick', { p_nick: nick.trim() });
    if (erroBusca) return traduzirErro(erroBusca.message);
    if (!email) {
      // O nick existe mas é de professor: orienta para a área certa em vez de erro genérico.
      const { data: papel } = await supabase.rpc('papel_por_nick', { p_nick: nick.trim() });
      if (papel === 'teacher') return 'Esta conta é de professor. Entre pela Área dos professores.';
      return 'Nick ou senha incorretos.';
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return traduzirErro(error.message);
    // Conta de professor nunca entra pelo login de aluno.
    const userId = data.user?.id;
    if (userId) {
      const { data: perfil } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle();
      if ((perfil as { role?: string } | null)?.role === 'teacher') {
        await supabase.auth.signOut();
        return 'Esta conta é de professor. Entre pela Área dos professores.';
      }
    }
    return null;
  }

  async function signUp(name: string, nick: string, password: string, classId: string) {
    const { data, error } = await supabase.auth.signUp({
      // E-mail interno aleatório: não depende do nick, que o aluno pode trocar depois.
      email: emailInternoAleatorio(),
      password,
      options: { data: { display_name: name, username: nick.trim(), class_id: classId } },
    });
    if (error) return traduzirErro(error.message);
    return data.session
      ? null
      : 'Cadastro sem sessão. Peça à escola para verificar a confirmação de e-mail das contas por nick.';
  }

  async function signInTeacher(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return error ? traduzirErroProfessor(error.message) : null;
  }

  async function signUpTeacher(fullName: string, email: string, password: string, subject: string, classes: string[]) {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          display_name: fullName.trim(),
          solicitacao_docente: { materia: subject.trim(), salas: classes },
        },
        emailRedirectTo: window.location.origin + '/professores',
      },
    });
    return { error: error ? traduzirErroProfessor(error.message) : null, confirmed: !!data.session };
  }

  async function signInWithGoogle() {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/entrar` },
    });
    return error ? traduzirErroGoogle(error.message) : null;
  }

  async function signOut() {
    if (saida === 'saindo') return;
    setSaida('saindo');
    try {
      const { error } = await supabase.auth.signOut();
      if (!error) {
        setSaida('normal');
        return;
      }
    } catch {
      // O SDK pode já ter apagado a sessão local quando a revogação remota falha.
    }
    try {
      const { data, error } = await supabase.auth.getSession();
      setSaida(!error && !data.session ? 'local' : 'falha');
    } catch {
      setSaida('falha');
    }
  }

  async function concluirTutorial(concluido: boolean) {
    const userId = session?.user.id;
    if (!userId) return 'Sessão expirada. Entre novamente.';
    const valor = concluido ? new Date().toISOString() : null;
    const { error } = await supabase.from('profiles').update({ tutorial_concluido_em: valor }).eq('id', userId);
    if (error) return 'Não foi possível salvar o progresso do tutorial.';
    setProfile((atual) => (atual?.id === userId ? { ...atual, tutorial_concluido_em: valor } : atual));
    return null;
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        profile: profile?.id === userId ? profile : null,
        loading: !inicializado || loading || (!!userId && profile?.id !== userId && !profileError),
        profileError,
        escuro,
        salvandoTema,
        salvarTema,
        signIn,
        signUp,
        signInTeacher,
        signUpTeacher,
        signInWithGoogle,
        signOut,
        refreshProfile,
        concluirTutorial,
      }}
    >
      {saida === 'normal' ? (
        children
      ) : (
        <main className="mx-auto max-w-md space-y-4 p-8">
          <h1 className="text-2xl font-bold">As Aulas</h1>
          {saida === 'saindo' ? (
            <p role="status">Encerrando sua sessão…</p>
          ) : saida === 'local' ? (
            <>
              <p role="status">Você saiu deste aparelho. Não foi possível confirmar a saída nos outros aparelhos.</p>
              <button
                type="button"
                onClick={() => setSaida('normal')}
                className="min-h-11 rounded-xl bg-indigo-700 px-4 text-white"
              >
                Continuar
              </button>
            </>
          ) : (
            <>
              <p role="alert">
                Não foi possível confirmar a saída deste aparelho. Verifique a internet e tente sair novamente antes de
                deixá-lo.
              </p>
              <button
                type="button"
                onClick={() => void signOut()}
                className="min-h-11 rounded-xl bg-indigo-700 px-4 text-white"
              >
                Tentar sair novamente
              </button>
              <button type="button" onClick={() => setSaida('normal')} className="ml-3 min-h-11 underline">
                Voltar à conta
              </button>
            </>
          )}
        </main>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider.');
  return ctx;
}

// Contas de aluno entram com nick; o nick é um apelido trocável e aponta para o e-mail interno.
export const NICK_REGEX = /^[A-Za-z0-9_.]{3,20}$/;

function emailInternoAleatorio(): string {
  return `${crypto.randomUUID()}@alunos.as-aulas.local`;
}

function traduzirErroProfessor(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login') || m.includes('invalid email or password')) return 'E-mail ou senha incorretos.';
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('already exists'))
    return 'Já existe uma conta com este e-mail. Tente entrar.';
  if (m.includes('password should be at least')) return 'A senha deve ter pelo menos 6 caracteres.';
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar.';
  if (m.includes('rate limit')) return 'Muitas tentativas. Aguarde alguns minutos.';
  if (m.includes('fetch') || m.includes('network'))
    return 'Falha de conexão. Verifique sua internet e tente novamente.';
  return 'Não foi possível concluir. Verifique os dados e tente novamente.';
}

function traduzirErroGoogle(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('provider is not enabled') || m.includes('unsupported provider'))
    return 'O login com Google não está disponível no momento.';
  if (m.includes('fetch') || m.includes('network'))
    return 'Falha de conexão. Verifique sua internet e tente novamente.';
  return 'Não foi possível iniciar o login com Google. Tente novamente.';
}

function traduzirErro(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login')) return 'Nick ou senha incorretos.';
  if (m.includes('already registered') || m.includes('already been registered') || m.includes('profiles_username'))
    return 'Já existe uma conta com este nick.';
  if (m.includes('password should be at least')) return 'A senha deve ter pelo menos 6 caracteres.';
  if (m.includes('email not confirmed')) return 'Confirme seu acesso antes de entrar.';
  if (m.includes('username') || m.includes('profiles_username_check'))
    return 'Nick inválido: use de 3 a 20 letras, números ou _.';
  if (m.includes('rate limit')) return 'Muitas tentativas. Aguarde alguns minutos.';
  if (m.includes('fetch') || m.includes('network'))
    return 'Falha de conexão. Verifique sua internet e tente novamente.';
  return 'Não foi possível concluir a operação. Tente novamente.';
}
