import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { toISODate, type Atelier, type Utilisateur } from '@atelier/core';
import { db, getMeta } from '../db/db';
import { horloge } from '../db/repo';
import type { EtatSync, SyncEngine } from '../sync/engine';

export interface Session {
  atelier_id: string;
  utilisateur_id: string;
  demo?: boolean;
}

interface Ctx {
  session: Session | null;
  atelier: Atelier | undefined;
  moi: Utilisateur | undefined;
  estPatron: boolean;
  engine: SyncEngine;
  pret: boolean;
}

const C = createContext<Ctx | null>(null);

export function SessionProvider({ engine, children }: { engine: SyncEngine; children: ReactNode }) {
  const meta = useLiveQuery(async () => ({ s: await getMeta<Session | null>('session', null) }), []);
  const session = meta?.s ?? null;
  const atelier = useLiveQuery(() => (session ? db.atelier.get(session.atelier_id) : undefined), [session?.atelier_id]);
  const moi = useLiveQuery(() => (session ? db.utilisateur.get(session.utilisateur_id) : undefined), [session?.utilisateur_id]);
  const estPatron = !moi || moi.role === 'patron';
  return <C.Provider value={{ session, atelier, moi, estPatron, engine, pret: meta !== undefined }}>{children}</C.Provider>;
}

export function useSession(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error('SessionProvider manquant');
  return c;
}

/** Heure courante (horloge injectable), rafraîchie chaque minute. */
export function useNow(): Date {
  const [d, setD] = useState(() => horloge.now());
  useEffect(() => {
    const t = setInterval(() => setD(horloge.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  return d;
}

export function useAujourdhui(): string {
  return toISODate(useNow());
}

export function useSync(): EtatSync {
  const { engine } = useSession();
  const [e, setE] = useState(engine.etat);
  useEffect(() => {
    const off = engine.abonner(setE);
    return () => {
      off();
    };
  }, [engine]);
  return e;
}
