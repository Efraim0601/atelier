import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import type { SyncEngine } from './sync/engine';
import { SessionProvider, useSession } from './lib/session';
import { Main } from './screens/Main';
import { Clients } from './screens/Clients';
import { NouveauClient } from './screens/NouveauClient';
import { Mensurations } from './screens/Mensurations';
import { NouvelleCommande } from './screens/NouvelleCommande';
import { CommandeDetail } from './screens/Commande';
import { Caisse } from './screens/Caisse';
import { Equipe } from './screens/Equipe';
import { Abonnement } from './screens/Abonnement';
import { Compte } from './screens/Compte';

function Garde({ children, patron = false }: { children: ReactNode; patron?: boolean }) {
  const { session, pret, estPatron } = useSession();
  if (!pret) return null;
  if (!session) return <Navigate to="/compte" replace />;
  if (patron && !estPatron) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App({ engine }: { engine: SyncEngine }) {
  return (
    <SessionProvider engine={engine}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Routes>
          <Route path="/compte" element={<Compte />} />
          <Route path="/" element={<Garde><Main /></Garde>} />
          <Route path="/clients" element={<Garde><Clients /></Garde>} />
          <Route path="/clients/nouveau" element={<Garde><NouveauClient /></Garde>} />
          <Route path="/clients/:id" element={<Garde><Mensurations /></Garde>} />
          <Route path="/commandes/nouvelle" element={<Garde><NouvelleCommande /></Garde>} />
          <Route path="/commandes/:id" element={<Garde><CommandeDetail /></Garde>} />
          <Route path="/caisse" element={<Garde patron><Caisse /></Garde>} />
          <Route path="/equipe" element={<Garde><Equipe /></Garde>} />
          <Route path="/atelier" element={<Garde patron><Abonnement /></Garde>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </SessionProvider>
  );
}
