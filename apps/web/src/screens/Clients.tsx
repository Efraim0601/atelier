// Clients. Source : design/prototype/Clients.dc.html
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { fmtF, initiales } from '@atelier/core';
import { db } from '../db/db';
import { css } from '../ui/css';
import { BottomNav, ECRAN } from '../ui/BottomNav';
import { IconPlus, IconRecherche } from '../ui/icons';
import { useSession } from '../lib/session';
import { lignesClients, rechercher } from '../lib/clients';

export function Clients() {
  const { estPatron } = useSession();
  const [q, setQ] = useState('');
  const [sp] = useSearchParams();
  const pourCommande = sp.get('pour') === 'commande';
  const data = useLiveQuery(async () => {
    const [clients, jeux, commandes, paiements] = await Promise.all([db.client.toArray(), db.jeu_mesures.toArray(), db.commande.toArray(), db.paiement.toArray()]);
    return lignesClients(clients, jeux, commandes, paiements);
  }, []);
  const tous = useMemo(() => data ?? [], [data]);
  const clients = useMemo(() => rechercher(tous, q), [tous, q]);

  return (
    <div style={css(ECRAN)}>
      <div style={css('padding:52px 20px 14px;background:#fff;border-bottom:1px solid #E6E1D6;display:flex;flex-direction:column;gap:12px')}>
        <div style={css('display:flex;align-items:center;justify-content:space-between')}>
          <h1 style={css('margin:0;font-size:22px;font-weight:700')}>Clients</h1>
          <span style={css('font-size:12px;color:#6B675F;font-weight:500')}>{tous.length} fiches · toutes hors ligne</span>
        </div>
        <label style={css('display:flex;align-items:center;gap:10px;background:#F5F2EC;border:1px solid #D9D3C7;border-radius:12px;padding:0 14px;height:46px')}>
          <IconRecherche />
          <span style={css('position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)')}>Rechercher un client</span>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nom ou numéro…"
            style={css('flex:1;border:0;background:transparent;font:500 15px Inter,sans-serif;color:#1A1A1A;outline:none;min-width:0;-webkit-appearance:none;appearance:none;padding:0')}
          />
        </label>
      </div>

      <div className="scroll" style={css('flex:1;overflow:hidden;padding:12px 20px 0;display:flex;flex-direction:column;gap:8px;overflow-y:auto')}>
        <div style={css('font-size:11px;font-weight:700;letter-spacing:.08em;color:#6B675F;text-transform:uppercase;padding:4px 2px')}>{clients.length} client(s)</div>
        {clients.map((c) => (
          <Link key={c.id} to={pourCommande ? `/commandes/nouvelle?client=${c.id}` : `/clients/${c.id}`} style={css('display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:12px 14px;color:#1A1A1A;min-height:64px;box-sizing:border-box;flex-shrink:0')}>
            <div style={css(`width:42px;height:42px;border-radius:50%;background:${c.couleur_avatar};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px;flex-shrink:0`)}>{initiales(c.nom)}</div>
            <div style={css('flex:1;min-width:0;display:flex;flex-direction:column;gap:2px')}>
              <div style={css('font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{c.nom}</div>
              <div style={css('font-size:12px;color:#5B5750')}>
                {c.tel} · {c.info}
              </div>
            </div>
            <div style={css('display:flex;flex-direction:column;align-items:flex-end;gap:3px;flex-shrink:0')}>
              <span style={css('font-size:11px;font-weight:700;color:#155E4A;background:#E3F0EA;border-radius:999px;padding:3px 8px')}>{c.mes} mesures</span>
              {estPatron && c.reste > 0 && <span style={css('font-size:11px;color:#B42318;font-weight:600')}>doit {fmtF(c.reste)}</span>}
            </div>
          </Link>
        ))}
        <div style={{ height: 80, flexShrink: 0 }} aria-hidden="true" />
      </div>

      <Link to="/clients/nouveau" style={css('position:absolute;right:20px;bottom:96px;height:52px;padding:0 18px 0 14px;border-radius:16px;background:#D9822B;color:#fff;display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px;box-shadow:0 8px 20px rgba(217,130,43,.35)')}>
        <IconPlus size={22} />
        Nouveau client
      </Link>

      <BottomNav onglet="clients" />
    </div>
  );
}
