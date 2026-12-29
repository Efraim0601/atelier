// Caisse (patron). Source : design/prototype/Caisse.dc.html
import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { barresCaisse, blocageDoux, bornesPeriode, encaissePeriode, fmtMontant, lignesRecouvrement, MOIS_LONGS, palierEffectif, regrouperParClient, resteARecouvrer, waLink, fromISODate, type Client, type LigneRecouvrement, type Periode } from '@atelier/core';
import { db } from '../db/db';
import { nouvelle, nowISO } from '../db/repo';
import { texteAEnvoyer } from '@atelier/messages';
import { lienValide } from '../lib/lien';
import { css } from '../ui/css';
import { BottomNav, ECRAN } from '../ui/BottomNav';
import { IconHorloge } from '../ui/icons';
import { useAujourdhui, useSession, useSync } from '../lib/session';
import { messageCommande } from '../lib/commandes';
import { creerLienPaiement } from '../lib/api';

let periodeMemo: Periode = 'sem';

export function Caisse() {
  const [per, setPerState] = useState<Periode>(periodeMemo);
  const setPer = (p: Periode) => {
    periodeMemo = p;
    setPerState(p);
  };
  const aujourdhui = useAujourdhui();
  const { session, atelier, engine } = useSession();
  const sync = useSync();
  const paiements = useLiveQuery(() => db.paiement.toArray(), []);
  const commandes = useLiveQuery(() => db.commande.toArray(), []);
  const clients = useLiveQuery(() => db.client.toArray(), []);
  const liens = useLiveQuery(() => db.lien_paiement.toArray(), []);

  const { debut, fin } = bornesPeriode(per, aujourdhui);
  const encaisse = encaissePeriode(paiements ?? [], debut, fin);
  const barres = barresCaisse(paiements ?? [], per, aujourdhui);
  const lignes = useMemo(() => {
    const m = new Map<string, Client>((clients ?? []).filter((c) => !c.deleted_at).map((c) => [c.id, c]));
    return regrouperParClient(lignesRecouvrement(commandes ?? [], m, paiements ?? [], aujourdhui, debut, fin));
  }, [clients, commandes, paiements, aujourdhui, debut, fin]);
  const total = resteARecouvrer(lignes);
  const nbClients = (clients ?? []).filter((c) => !c.deleted_at).length;
  const blocage = blocageDoux(palierEffectif(atelier, aujourdhui), nbClients);
  const periodeTxt = per === 'sem' ? 'cette semaine' : MOIS_LONGS[fromISODate(aujourdhui).getMonth()]!;

  async function relancer(l: LigneRecouvrement) {
    const ps = (paiements ?? []).filter((p) => p.commande_id === l.commande.id && !p.deleted_at);
    let url = lienValide(liens ?? [], l.commande.id, nowISO())?.url ?? null;
    // En ligne et hors blocage doux : on crée le lien pour l'insérer dans le message.
    if (!url && sync.enLigne && blocage.lienPaiement && session) {
      try {
        await engine.synchroniser();
        const r = await creerLienPaiement(session.atelier_id, l.commande.id);
        url = r.url;
        if (!(await db.lien_paiement.get(r.id))) {
          await db.lien_paiement.put({
            ...nouvelle(session.atelier_id, { commande_id: l.commande.id, token: r.token, montant: r.montant, statut: 'actif' as const, expire_le: new Date(Date.now() + 7 * 864e5).toISOString(), adapter: 'mock', ref_externe: null, url: r.url }),
            id: r.id,
          });
        }
      } catch {
        /* hors réseau : le message part sans la phrase du lien */
      }
    }
    const texte = await messageCommande('relance_solde', l.commande, l.client, atelier, ps, url);
    window.location.href = waLink(telephoneClient(l.client, clients ?? []), texteAEnvoyer(texte));
  }

  return (
    <div style={css(ECRAN)}>
      <div style={css('padding:52px 20px 16px;background:#1A1A1A;color:#fff;display:flex;flex-direction:column;gap:14px')}>
        <div style={css('display:flex;align-items:center;justify-content:space-between')}>
          <h1 style={css('margin:0;font-size:22px;font-weight:700')}>Caisse</h1>
          <div role="group" aria-label="Période" style={css('display:flex;gap:4px;background:rgba(255,255,255,.1);border-radius:999px;padding:3px')}>
            {(
              [
                ['sem', 'Semaine'],
                ['mois', 'Mois'],
              ] as const
            ).map(([id, label]) => (
              <button key={id} aria-pressed={per === id} onClick={() => setPer(id)} style={css(`border:0;border-radius:999px;padding:6px 12px;background:${per === id ? '#fff' : 'transparent'};color:${per === id ? '#1A1A1A' : '#fff'};font:600 12px Inter,sans-serif;cursor:pointer`)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        <div style={css('display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:10px')}>
          <div style={css('display:flex;flex-direction:column;gap:2px')}>
            <div style={css('font-size:11px;opacity:.7;font-weight:500')}>Encaissé · {periodeTxt}</div>
            <div style={css('font-size:26px;font-weight:700;letter-spacing:-.01em')}>{fmtMontant(encaisse)} F</div>
          </div>
          <div style={css('display:flex;flex-direction:column;gap:2px')}>
            <div style={css('font-size:11px;color:#F3C96B;font-weight:600')}>Reste à recouvrer</div>
            <div style={css('font-size:26px;font-weight:700;color:#F3C96B;letter-spacing:-.01em')}>{fmtMontant(total)} F</div>
          </div>
        </div>
        <div style={css('display:flex;gap:6px;align-items:flex-end;height:36px')} aria-hidden="true">
          {barres.map((b) => (
            <div key={b.label} title={`${b.label} : ${fmtMontant(b.montant)} F`} style={css(`flex:1;height:${b.h}px;background:${b.c};border-radius:4px 4px 0 0`)} />
          ))}
        </div>
        <div style={css('display:flex;justify-content:space-between;font-size:10px;opacity:.6;margin-top:-10px')}>
          {barres.map((b) => (
            <span key={b.label}>{b.label}</span>
          ))}
        </div>
      </div>

      <div className="scroll" style={css('flex:1;overflow:auto;padding:14px 20px 12px;display:flex;flex-direction:column;gap:8px')}>
        <div style={css('display:flex;justify-content:space-between;align-items:center;padding:2px 2px 4px')}>
          <span style={css('font-size:11px;font-weight:700;letter-spacing:.08em;color:#6B675F;text-transform:uppercase')}>Qui me doit combien</span>
          <span style={css('font-size:11px;color:#6B675F')}>
            {lignes.length} client{lignes.length > 1 ? 's' : ''}
          </span>
        </div>
        {lignes.map((d) => (
          <div key={d.client.id} style={css('display:flex;align-items:center;gap:12px;background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:12px 12px 12px 14px;flex-shrink:0')}>
            <div style={css('flex:1;min-width:0;display:flex;flex-direction:column;gap:2px')}>
              <div style={css('font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{d.client.nom}</div>
              <div style={css(`font-size:12px;color:${d.c}`)}>{d.info}</div>
            </div>
            <div style={css('font-size:16px;font-weight:700;color:#B4551F;white-space:nowrap')}>{fmtMontant(d.reste)} F</div>
            <a
              href={waLink(telephoneClient(d.client, clients ?? []))}
              onClick={(e) => {
                e.preventDefault();
                void relancer(d);
              }}
              aria-label={`Relancer ${d.client.nom} sur WhatsApp`}
              style={css('width:40px;height:40px;border-radius:12px;background:#E3F5EB;display:flex;align-items:center;justify-content:center;flex-shrink:0')}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0B6B3F" strokeWidth="2" aria-hidden="true">
                <path d="M21 12a9 9 0 0 1-13.3 7.9L3 21l1.1-4.6A9 9 0 1 1 21 12z" />
              </svg>
            </a>
          </div>
        ))}
        <div style={css('display:flex;align-items:center;gap:8px;font-size:12px;color:#5B5750;padding:4px 2px')}>
          <IconHorloge />
          Relance de solde = message WhatsApp pré-rempli avec le montant et le lien de paiement.
        </div>
      </div>

      <BottomNav onglet="caisse" />
    </div>
  );
}

/** Un enfant sans téléphone est joint via son parent. */
function telephoneClient(c: Client, tous: Client[]): string | null {
  if (c.telephone) return c.telephone;
  return tous.find((p) => p.id === c.parent_id)?.telephone ?? null;
}
