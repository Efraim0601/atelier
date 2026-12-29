// Accueil — commandes. Source : design/prototype/Main.dc.html
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { compteurs, couleursCarte, descriptionCarte, etatCommande, filtrerCommandes, fmtF, libelleEcheance, nomComplet, reste, salutation, trierCommandes, type Filtre, type Paiement } from '@atelier/core';
import { db } from '../db/db';
import { css } from '../ui/css';
import { BottomNav, ECRAN } from '../ui/BottomNav';
import { IconCalendrier, IconPlus } from '../ui/icons';
import { useAujourdhui, useNow, useSession, useSync } from '../lib/session';

// Filtre persistant pendant la session (survit à la navigation, pas au rechargement).
let filtreSession: Filtre = 'all';

export function Main() {
  const now = useNow();
  const aujourdhui = useAujourdhui();
  const { atelier, estPatron, engine } = useSession();
  const sync = useSync();
  const [filtre, setFiltreState] = useState<Filtre>(filtreSession);
  const setFiltre = (f: Filtre) => {
    filtreSession = f;
    setFiltreState(f);
  };
  const data = useLiveQuery(async () => {
    const [commandes, clients, paiements] = await Promise.all([db.commande.toArray(), db.client.toArray(), db.paiement.toArray()]);
    return { commandes: commandes.filter((c) => !c.deleted_at), clients: new Map(clients.map((c) => [c.id, c])), paiements };
  }, []);

  const parCommande = useMemo(() => {
    const m = new Map<string, Paiement[]>();
    for (const p of data?.paiements ?? []) m.set(p.commande_id, [...(m.get(p.commande_id) ?? []), p]);
    return m;
  }, [data?.paiements]);

  const cpt = compteurs(data?.commandes ?? [], aujourdhui);
  const liste = trierCommandes(filtrerCommandes(data?.commandes ?? [], filtre, aujourdhui), aujourdhui);

  const defs: [Filtre, string][] = [
    ['all', 'Toutes'],
    ['cours', 'En cours'],
    ['late', 'En retard'],
    ['pret', 'Prêtes'],
  ];

  const pastille = sync.enLigne
    ? sync.enAttente
      ? `En ligne · ${sync.enAttente} à synchroniser`
      : 'En ligne · synchronisé'
    : `Hors ligne · ${sync.enAttente} à synchroniser`;

  return (
    <div style={css(ECRAN)}>
      <div style={css('padding:52px 20px 12px;background:#155E4A;color:#fff;display:flex;flex-direction:column;gap:14px')}>
        <div style={css('display:flex;align-items:center;justify-content:space-between')}>
          <div style={css('display:flex;flex-direction:column;gap:2px')}>
            <div style={css('font-size:12px;opacity:.8;font-weight:500')}>{salutation(now)}</div>
            <h1 style={css('margin:0;font-size:20px;font-weight:700')}>{atelier?.nom ?? ''}</h1>
          </div>
          <button
            type="button"
            onClick={() => void engine.synchroniser()}
            aria-label={`${pastille} — synchroniser`}
            style={css('display:flex;align-items:center;gap:6px;background:rgba(255,255,255,.14);border-radius:999px;padding:6px 10px;font-size:11px;font-weight:600;border:0;color:#fff;font-family:Inter,sans-serif;cursor:pointer')}
          >
            <span style={css(`width:8px;height:8px;border-radius:50%;background:${sync.enLigne ? '#25D366' : '#F3C96B'};display:inline-block`)}></span>
            {pastille}
          </button>
        </div>
        <div style={css('display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:8px')}>
          <div style={css('background:rgba(255,255,255,.12);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px')}>
            <div style={css('font-size:22px;font-weight:700')}>{cpt.cours}</div>
            <div style={css('font-size:11px;opacity:.85')}>en cours</div>
          </div>
          <div style={css('background:#FBE3D6;color:#8A2A12;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px')}>
            <div style={css('font-size:22px;font-weight:700')}>{cpt.late}</div>
            <div style={css('font-size:11px;font-weight:600')}>en retard</div>
          </div>
          <div style={css('background:rgba(255,255,255,.12);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px')}>
            <div style={css('font-size:22px;font-weight:700')}>{cpt.pret}</div>
            <div style={css('font-size:11px;opacity:.85')}>prêtes</div>
          </div>
        </div>
      </div>

      <div role="group" aria-label="Filtres" style={css('display:flex;gap:8px;padding:14px 20px 6px;overflow-x:auto;scrollbar-width:none;flex-shrink:0')}>
        {defs.map(([id, label]) => {
          const on = filtre === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => setFiltre(id)}
              style={css(`border:1px solid ${on ? '#155E4A' : '#D9D3C7'};background:${on ? '#155E4A' : '#fff'};color:${on ? '#fff' : '#1A1A1A'};border-radius:999px;padding:9px 14px;flex-shrink:0;font:600 13px Inter,sans-serif;min-height:36px;cursor:pointer;white-space:nowrap`)}
            >
              {label}
            </button>
          );
        })}
      </div>

      <ListeCommandes>
        {liste.map((o) => {
          const etat = etatCommande(o, aujourdhui);
          const k = couleursCarte(etat);
          const client = data?.clients.get(o.client_id);
          const r = reste(o.prix_total, parCommande.get(o.id) ?? []);
          const aVerifier = (o.conflits?.length ?? 0) > 0 || (parCommande.get(o.id) ?? []).some((p) => (p.conflits?.length ?? 0) > 0);
          return (
            <Link key={o.id} to={`/commandes/${o.id}`} style={css('display:flex;flex-direction:column;gap:8px;background:#fff;border-radius:14px;padding:14px;border:1px solid #E6E1D6;color:#1A1A1A;flex-shrink:0')}>
              <div style={css('display:flex;justify-content:space-between;align-items:flex-start;gap:8px')}>
                <div style={css('display:flex;flex-direction:column;gap:2px;min-width:0')}>
                  <div style={css('font-size:15px;font-weight:700')}>{client ? nomComplet(client.nom, client.civilite) : ''}</div>
                  <div style={css('font-size:13px;color:#5B5750;white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{descriptionCarte(o.description)}</div>
                </div>
                <span style={css(`font-size:11px;font-weight:700;padding:4px 8px;border-radius:999px;background:${k.badgeBg};color:${k.badgeFg};white-space:nowrap`)}>{o.etapes[o.statut_index]?.libelle}</span>
              </div>
              <div style={css('display:flex;justify-content:space-between;align-items:center;font-size:12px')}>
                <div style={css(`display:flex;align-items:center;gap:5px;color:${k.dateColor};font-weight:600`)}>
                  <IconCalendrier />
                  {libelleEcheance(o, aujourdhui)}
                  {aVerifier && <span style={css('margin-left:6px;font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;background:#FFF1E0;color:#8A4B10')}>à vérifier</span>}
                </div>
                {estPatron && (
                  <div style={css('color:#5B5750')}>
                    Reste <b style={css('color:#1A1A1A')}>{fmtF(r)}</b>
                  </div>
                )}
              </div>
            </Link>
          );
        })}
      </ListeCommandes>

      <Link to="/commandes/nouvelle" aria-label="Nouvelle commande" style={css('position:absolute;right:20px;bottom:96px;width:56px;height:56px;border-radius:18px;background:#D9822B;color:#fff;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 20px rgba(217,130,43,.35)')}>
        <IconPlus />
      </Link>

      <BottomNav onglet="commandes" roue />
    </div>
  );
}

/** Liste défilante ; virtualisée au-delà de 50 cartes (fenêtre glissante simple). */
function ListeCommandes({ children }: { children: React.ReactNode[] }) {
  const [debut, setDebut] = useState(0);
  const HAUTEUR = 104; // carte (94) + gap (10)
  const virtual = children.length > 50;
  const visibles = virtual ? children.slice(Math.max(0, debut - 10), debut + 30) : children;
  const avant = virtual ? Math.max(0, debut - 10) * HAUTEUR : 0;
  const apres = virtual ? Math.max(0, children.length - (debut + 30)) * HAUTEUR : 0;
  return (
    <div
      className="scroll"
      onScroll={virtual ? (e) => setDebut(Math.floor(e.currentTarget.scrollTop / HAUTEUR)) : undefined}
      style={css('flex:1;overflow:hidden;padding:6px 20px 0;display:flex;flex-direction:column;gap:10px;overflow-y:auto')}
    >
      {avant > 0 && <div style={{ height: avant, flexShrink: 0 }} />}
      {visibles}
      {apres > 0 && <div style={{ height: apres, flexShrink: 0 }} />}
      <div style={{ height: 80, flexShrink: 0 }} aria-hidden="true" />
    </div>
  );
}
