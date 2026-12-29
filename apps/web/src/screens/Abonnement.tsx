// Atelier : sauvegarde, export, abonnement. Source : design/prototype/Abonnement.dc.html
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { diffDays, fmtDateLongue, fmtHeure, fmtJourMois, fmtTelephone, initiales, LIMITE_CLIENTS_GRATUIT, montantAbonnement, palierEffectif, PRIX_PALIERS, toISODate, dateRelanceAbonnement, type Palier } from '@atelier/core';
import { db } from '../db/db';
import { css } from '../ui/css';
import { BottomNav, ECRAN } from '../ui/BottomNav';
import { IconNuageOk } from '../ui/icons';
import { useAujourdhui, useSession, useSync } from '../lib/session';
import { souscrire } from '../lib/api';
import { config } from '../lib/config';
import { telechargerExport } from '../lib/export';
import { demanderDeconnexion } from '../lib/compte';
import { FeuilleAtelier } from './Feuilles';

const PALIERS: { id: Palier; nom: string; desc: string; per: string; reco: boolean }[] = [
  { id: 'gratuit', nom: 'Gratuit', desc: '20 clients · commandes · caisse · rappels wa.me', per: 'pour toujours', reco: false },
  { id: 'atelier', nom: 'Atelier', desc: 'Clients illimités · paiement à distance · note vocale · 3 membres', per: '/ mois', reco: true },
  { id: 'pro', nom: 'Pro', desc: 'Membres illimités · tableau de bord · vitrine · reçus PDF', per: '/ mois', reco: false },
];
const NOM_PALIER: Record<Palier, string> = { gratuit: 'Gratuit', atelier: 'Atelier', pro: 'Pro' };

export function Abonnement() {
  const { session, atelier, engine } = useSession();
  const sync = useSync();
  const aujourdhui = useAujourdhui();
  const nbClients = useLiveQuery(async () => (await db.client.toArray()).filter((c) => !c.deleted_at).length, []) ?? 0;
  // Utilisateurs = comptes qui se connectent (patron + membres ayant rejoint) ; les membres sans compte
  // (apprenti sur le téléphone du patron, invitation en attente) ne font pas sortir du mode solo.
  const nbUtilisateurs = useLiveQuery(async () => (await db.utilisateur.toArray()).filter((u) => !u.deleted_at && (u.role === 'patron' || u.auth_user_id)).length, []) ?? 1;
  const enCours = useLiveQuery(async () => (await db.abonnement.toArray()).filter((a) => !a.deleted_at && a.statut === 'en_attente').sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null, []);
  const [cible, setCible] = useState<Palier | null>(null);
  const [periode, setPeriode] = useState<'mensuel' | 'annuel'>('mensuel');
  const [info, setInfo] = useState<string | null>(null);
  const [exportEnCours, setExportEnCours] = useState(false);

  const [modifier, setModifier] = useState(false);

  const palier = palierEffectif(atelier, aujourdhui);
  const echu = !!atelier && atelier.palier !== 'gratuit' && palier === 'gratuit';
  const nomAtelier = atelier?.nom ?? '';
  const derniere = sync.derniereSynchro ? new Date(sync.derniereSynchro) : null;
  const quand = derniere ? jourRelatif(toISODate(derniere), aujourdhui) + ' ' + fmtHeure(derniere) : 'jamais';
  const enAttente = sync.enAttente;
  const actif = !!derniere && !sync.erreur;
  const def = cible ? PALIERS.find((p) => p.id === cible)! : null;
  const prix = cible ? PRIX_PALIERS[cible] : null;
  const exp = atelier?.date_expiration ?? null;
  const relance = exp && palier !== 'gratuit' && aujourdhui >= dateRelanceAbonnement(exp);

  async function payer(moyen: 'om' | 'momo') {
    setInfo(null);
    if (!cible || cible === 'gratuit' || !session) return;
    // Prix non publié (`[PRIX]`) : en mode mock (démo, tests), on simule un paiement à 0 F pour
    // dérouler le parcours complet ; avec un vrai agrégateur, aucun débit n'est lancé.
    const mensuel = PRIX_PALIERS[cible].montant ?? (config.syncMode === 'mock' ? 0 : null);
    if (mensuel === null) {
      setInfo('Tarif du palier en cours de validation : le paiement ouvrira dès que le prix sera publié.');
      return;
    }
    if (!sync.enLigne) {
      setInfo('Pas de réseau : le paiement de l’abonnement demande une connexion.');
      return;
    }
    const tel = atelier?.telephone;
    if (!tel) {
      setInfo('Ajoutez le numéro de l’atelier (« Modifier l’atelier ») pour payer par Mobile Money.');
      return;
    }
    try {
      await souscrire(session.atelier_id, { palier: cible, periode, telephone: tel, moyen, montant: montantAbonnement(mensuel, periode) });
      setInfo(`Demande envoyée au ${fmtTelephone(tel)} : validez le paiement sur votre téléphone.`);
      setTimeout(() => void engine.synchroniser(), 5000);
    } catch {
      setInfo('Le paiement n’a pas pu être lancé. Réessayez dans un moment.');
    }
  }

  async function exporter() {
    setExportEnCours(true);
    try {
      await telechargerExport(nomAtelier || 'atelier', aujourdhui);
    } finally {
      setExportEnCours(false);
    }
  }

  return (
    <div style={css(ECRAN)}>
      <div style={css('padding:52px 20px 14px;background:#fff;border-bottom:1px solid #E6E1D6;display:flex;align-items:center;gap:12px')}>
        <div style={css('width:48px;height:48px;border-radius:14px;background:#155E4A;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:16px')}>{initiales(nomAtelier || 'A')}</div>
        <div style={css('flex:1;display:flex;flex-direction:column;gap:2px')}>
          <h1 style={css('margin:0;font-size:18px;font-weight:700')}>{nomAtelier}</h1>
          <div style={css('font-size:12px;color:#5B5750')}>
            {atelier?.ville ?? ''} · FCFA · {nbUtilisateurs <= 1 ? '1 utilisateur (mode solo)' : `${nbUtilisateurs} utilisateurs`}
          </div>
        </div>
        <Link to="/equipe" style={css('font-size:12px;font-weight:700;color:#155E4A;padding:8px')}>
          Équipe
        </Link>
      </div>

      <div className="scroll" style={css('flex:1;overflow:auto;padding:14px 20px 12px;display:flex;flex-direction:column;gap:12px')}>
        <div style={css('background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;flex-shrink:0')}>
          <div style={css('display:flex;align-items:center;gap:10px')}>
            <IconNuageOk size={22} stroke={actif ? '#0B6B3F' : '#B4551F'} />
            <div style={css('flex:1;display:flex;flex-direction:column;gap:1px')}>
              <div style={css('font-size:14px;font-weight:700')}>{actif ? 'Sauvegarde cloud active' : 'Sauvegarde cloud en attente'}</div>
              <div style={css('font-size:12px;color:#5B5750')}>
                Dernière synchro : {quand} · {enAttente} élément{enAttente > 1 ? 's' : ''} en attente
              </div>
            </div>
          </div>
          <div style={css('display:flex;gap:8px')}>
            <button onClick={() => void engine.synchroniser()} disabled={sync.enCours} style={css('flex:1;height:40px;border-radius:10px;border:1.5px solid #D9D3C7;background:#fff;font:600 12px Inter,sans-serif;color:#1A1A1A;cursor:pointer')}>
              {sync.enCours ? 'Synchronisation…' : 'Synchroniser'}
            </button>
            <button onClick={() => void exporter()} disabled={exportEnCours} style={css('flex:1;height:40px;border-radius:10px;border:1.5px solid #D9D3C7;background:#fff;font:600 12px Inter,sans-serif;color:#1A1A1A;cursor:pointer')}>
              Exporter mes données
            </button>
          </div>
        </div>

        <div style={css('display:flex;justify-content:space-between;align-items:center;padding:4px 2px 0')}>
          <span style={css('font-size:11px;font-weight:700;letter-spacing:.08em;color:#6B675F;text-transform:uppercase')}>Abonnement</span>
          <span style={css('font-size:11px;color:#5B5750')}>
            Palier actuel : <b style={css('color:#1A1A1A')}>{NOM_PALIER[palier]}</b>
          </span>
        </div>

        {palier === 'gratuit' && (
          <div style={css('background:#FFF1E0;border:1px solid #F1D5A8;border-radius:12px;padding:10px 12px;font-size:12px;color:#8A4B10;line-height:1.4;flex-shrink:0')}>
            <b>
              {nbClients} / {LIMITE_CLIENTS_GRATUIT} clients
            </b>{' '}
            utilisés sur le palier Gratuit. Au-delà, les nouveaux clients restent enregistrés mais le paiement à distance et les rappels sont mis en pause.
          </div>
        )}
        {echu && exp && (
          <div role="status" style={css('background:#FDECEA;border-radius:12px;padding:10px 12px;font-size:12px;color:#9A1F12;line-height:1.4;flex-shrink:0')}>
            Votre palier {NOM_PALIER[atelier!.palier]} a expiré le <b>{fmtDateLongue(exp)}</b>. Vos données sont gardées ; renouvelez pour retrouver vos fonctions.
          </div>
        )}
        {relance && exp && (
          <div role="status" style={css('background:#FFF1E0;border:1px solid #F1D5A8;border-radius:12px;padding:10px 12px;font-size:12px;color:#8A4B10;line-height:1.4;flex-shrink:0')}>
            Votre palier {NOM_PALIER[palier]} expire le <b>{fmtDateLongue(exp)}</b>. Renouvelez pour garder vos fonctions.
          </div>
        )}

        <div style={css('display:flex;flex-direction:column;gap:8px')}>
          {PALIERS.map((p) => {
            const on = p.id === cible;
            const actuel = p.id === palier;
            return (
              <button
                key={p.id}
                aria-pressed={on}
                onClick={() => {
                  setInfo(null);
                  setCible(actuel || p.id === 'gratuit' ? null : on ? null : p.id);
                }}
                style={css(`display:flex;align-items:center;gap:12px;background:${on ? '#E3F0EA' : '#fff'};border:2px solid ${on ? '#155E4A' : actuel ? '#B9B2A4' : '#E6E1D6'};border-radius:14px;padding:12px 14px;cursor:pointer;text-align:left;font-family:Inter,sans-serif;color:#1A1A1A`)}
              >
                <div style={css('flex:1;display:flex;flex-direction:column;gap:2px')}>
                  <div style={css('display:flex;align-items:center;gap:8px')}>
                    <span style={css('font-size:15px;font-weight:700')}>{p.nom}</span>
                    {p.reco && <span style={css('font-size:10px;font-weight:700;background:#D9822B;color:#fff;border-radius:999px;padding:2px 7px')}>Recommandé</span>}
                  </div>
                  <div style={css('font-size:12px;color:#5B5750;line-height:1.35')}>{p.desc}</div>
                </div>
                <div style={css('display:flex;flex-direction:column;align-items:flex-end;gap:1px;white-space:nowrap')}>
                  <span style={css('font-size:15px;font-weight:700')}>{PRIX_PALIERS[p.id].mensuel}</span>
                  <span style={css('font-size:10px;color:#5B5750')}>{p.per}</span>
                </div>
              </button>
            );
          })}
        </div>

        {def && prix && (
          <div style={css('background:#1A1A1A;color:#fff;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;flex-shrink:0')}>
            <div style={css('display:flex;justify-content:space-between;align-items:center')}>
              <span style={css('font-size:13px;font-weight:700')}>Payer le palier {def.nom}</span>
              <button
                onClick={() => setPeriode(periode === 'mensuel' ? 'annuel' : 'mensuel')}
                aria-label={periode === 'mensuel' ? 'Passer au paiement annuel' : 'Passer au paiement mensuel'}
                style={css('font-size:12px;opacity:.8;border:0;background:transparent;color:#fff;padding:0;cursor:pointer;font-family:Inter,sans-serif')}
              >
                {periode === 'mensuel' ? `${prix.mensuel} / mois · annuel : 2 mois offerts` : `annuel : 10 × ${prix.mensuel} · 2 mois offerts`}
              </button>
            </div>
            <div style={css('display:flex;gap:8px')}>
              <button onClick={() => void payer('om')} style={css('flex:1;height:44px;border-radius:10px;border:0;background:#F28C1E;color:#1A1A1A;font:700 13px Inter,sans-serif;cursor:pointer')}>
                Orange Money
              </button>
              <button onClick={() => void payer('momo')} style={css('flex:1;height:44px;border-radius:10px;border:0;background:#F5C400;color:#1A1A1A;font:700 13px Inter,sans-serif;cursor:pointer')}>
                MTN MoMo
              </button>
            </div>
            {(info || enCours) && (
              <div role="status" style={css('font-size:12px;opacity:.85;line-height:1.4')}>
                {info ?? `Paiement ${NOM_PALIER[enCours!.palier]} en attente de confirmation (réf. ${enCours!.ref_paiement ?? '—'}).`}
              </div>
            )}
          </div>
        )}

        <div style={css('display:flex;justify-content:space-between;flex-shrink:0')}>
          <button type="button" onClick={() => setModifier(true)} style={css('border:0;background:transparent;color:#155E4A;font:600 13px Inter,sans-serif;cursor:pointer;padding:10px 2px')}>
            Modifier l’atelier
          </button>
          {session && (
            <button type="button" onClick={() => void demanderDeconnexion(session, engine)} style={css('border:0;background:transparent;color:#5B5750;font:600 13px Inter,sans-serif;cursor:pointer;padding:10px 2px')}>
              {session.demo ? 'Quitter la démonstration' : 'Se déconnecter'}
            </button>
          )}
        </div>
      </div>

      <BottomNav onglet="atelier" />
      {modifier && atelier && <FeuilleAtelier atelier={atelier} onFermer={() => setModifier(false)} />}
    </div>
  );
}

function jourRelatif(jour: string, aujourdhui: string): string {
  const d = diffDays(jour, aujourdhui);
  if (d === 0) return 'aujourd’hui';
  if (d === 1) return 'hier';
  return `le ${fmtJourMois(jour)}`;
}
