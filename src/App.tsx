import { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './auth/AuthContext';
import Layout from './pages/Layout';
import Turmas from './pages/Turmas';
import Notificacoes from './pages/Notificacoes';
import Onboarding from './pages/Onboarding';
const Login = lazy(() => import('./pages/Login'));
const Professores = lazy(() => import('./pages/Professores'));
const PainelProfessor = lazy(() => import('./pages/PainelProfessor'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Assignments = lazy(() => import('./pages/Assignments'));
const AssignmentDetail = lazy(() => import('./pages/AssignmentDetail'));
const Trabalhos = lazy(() => import('./pages/Trabalhos'));
const Provas = lazy(() => import('./pages/Provas'));
const Avisos = lazy(() => import('./pages/Avisos'));
const TurmaDetalhe = lazy(() => import('./pages/TurmaDetalhe'));
const Disciplinas = lazy(() => import('./pages/Disciplinas'));
const Calendario = lazy(() => import('./pages/Calendario'));
const Horario = lazy(() => import('./pages/Horario'));
const Desempenho = lazy(() => import('./pages/Desempenho'));
const Conquistas = lazy(() => import('./pages/Conquistas'));
const Busca = lazy(() => import('./pages/Busca'));
const Admin = lazy(() => import('./pages/Admin'));
const Perfil = lazy(() => import('./pages/Perfil'));
const PerfilColega = lazy(() => import('./pages/PerfilColega'));
const Representante = lazy(() => import('./pages/Representante'));
const TutorIA = lazy(() => import('./pages/TutorIA'));
const Configuracoes = lazy(() => import('./pages/Configuracoes'));

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/entrar" element={<Login />} />
          <Route path="/professores" element={<Professores />} />
          <Route element={<Layout />}>
            <Route path="/bem-vindo" element={<Onboarding />} />
            <Route path="/" element={<Dashboard />} />
            <Route path="/licoes" element={<Assignments />} />
            <Route path="/licoes/:id" element={<AssignmentDetail />} />
            <Route path="/trabalhos" element={<Trabalhos />} />
            <Route path="/trabalhos/:id" element={<AssignmentDetail />} />
            <Route path="/provas" element={<Provas />} />
            <Route path="/provas/:id" element={<AssignmentDetail />} />
            <Route path="/avisos" element={<Avisos />} />
            <Route path="/turmas" element={<Turmas />} />
            <Route path="/turmas/:id" element={<TurmaDetalhe />} />
            <Route path="/disciplinas" element={<Disciplinas />} />
            <Route path="/calendario" element={<Calendario />} />
            <Route path="/horario" element={<Horario />} />
            <Route path="/desempenho" element={<Desempenho />} />
            <Route path="/conquistas" element={<Conquistas />} />
            <Route path="/busca" element={<Busca />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/notificacoes" element={<Notificacoes />} />
            <Route path="/perfil" element={<Perfil />} />
            <Route path="/perfil/:id" element={<PerfilColega />} />
            <Route path="/configuracoes" element={<Configuracoes />} />
            <Route path="/representante" element={<Representante />} />
            <Route path="/professor" element={<PainelProfessor />} />
            <Route path="/tutor" element={<TutorIA />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
