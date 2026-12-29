// Équipe : répartition (patron) et « Mes tâches » (membre). Source : design/prototype/Equipe.dc.html
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  avancerEtape,
  chargeMembre,
  couleursTache,
  echeanceTache,
  etatCommande,
  indexPrete,
  initiales,
  nomAbrege,
  precisionModele,
  titreTache,
  trierCommandes,
  toE164,
  waLink,
  type Client,
  type Commande,
  type Utilisateur,
} from '@atelier/core';
import { db } from '../db/db';
import { nouvelle, nowISO, write } from '../db/repo';
import { css } from '../ui/css';
import { BottomNav, ECRAN } from '../ui/BottomNav';
import { IconAssigner } from '../ui/icons';
import { useAujourdhui, useSession } from '../lib/session';
import { useVerrou } from './Feuilles';
import { demanderDeconnexion } from '../lib/compte';

const COULEURS_MEMBRES = ['#1B4F8F', '#8A3B6E', '#4A6B2A', '#7A4E2D', '#155E4A', '#B4551F'];
let vueMemo: 'patron' | 'tailleur' = 'patron';

export function Equipe() {
  const { session, moi, estPatron, engine } = useSession();
  const aujourdhui = useAujourdhui();
  const [vue, setVueState] = useState<'patron' | 'tailleur'>(estPatron ? vueMemo : 'tailleur');
  const setVue = (v: 'patron' | 'tailleur') => {
    vueMemo = v;
    setVueState(v);
  };
  const [assign, setAssign] = useState(false);
  const [inviter, setInviter] = useState(false);
  const membres = useLiveQuery(async () => (await db.utilisateur.toArray()).filter((u) => !u.deleted_at && u.role === 'membre').sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)), []);
  const commandes = useLiveQuery(async () => (await db.commande.toArray()).filter((c) => !c.deleted_at), []);
  const clients = useLiveQuery(async () => new Map((await db.client.toArray()).map((c) => [c.id, c] as [string, Client])), []);

  const actives = useMemo(() => trierCommandes((commandes ?? []).filter((c) => etatCommande(c, aujourdhui) !== 'livree'), aujourdhui), [commandes, aujourdhui]);
  const aAssigner = actives.find((c) => !c.assigne_a) ?? null;
  const tachesDe = (u: Utilisateur) => actives.filter((c) => c.assigne_a === u.id);
  const nomClient = (c: Commande) => clients?.get(c.client_id)?.nom ?? '';
  const premierMot = (s: string) => s.trim().split(/\s+/)[0] ?? '';
  // Vue tailleur : le membre connecté, ou (aperçu patron) le premier membre.
  const tailleur = estPatron ? membres?.[0] : moi;

  async function assigner(u: Utilisateur) {
    if (!aAssigner) return;
    await write('commande', { ...aAssigner, assigne_a: u.id });
    setAssign(false);
  }

  return (
    <div style={css(ECRAN)}>
      <div style={css('padding:52px 20px 12px;background:#fff;border-bottom:1px solid #E6E1D6;display:flex;flex-direction:column;gap:12px')}>
        <div style={css('display:flex;align-items:center;justify-content:space-between')}>
          <h1 style={css('margin:0;font-size:22px;font-weight:700')}>Équipe</h1>
          <span style={css('font-size:11px;font-weight:700;color:#7A4E2D;background:#F6E7D8;border-radius:999px;padding:4px 9px')}>V1.1 · visible dès 2 membres</span>
        </div>
        {estPatron && (
          <div role="tablist" style={css('display:flex;gap:6px;background:#F5F2EC;border-radius:12px;padding:4px')}>
            {(
              [
                ['patron', 'Vue patron'],
                ['tailleur', 'Vue tailleur'],
              ] as const
            ).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={vue === id} onClick={() => setVue(id)} style={css(`flex:1;border:0;border-radius:9px;background:${vue === id ? '#fff' : 'transparent'};color:${vue === id ? '#155E4A' : '#5B5750'};font:600 13px Inter,sans-serif;height:38px;cursor:pointer`)}>
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {estPatron && vue === 'patron' && (
        <div className="scroll" style={css('flex:1;overflow:auto;padding:12px 20px 12px;display:flex;flex-direction:column;gap:8px')}>
          <div style={css('font-size:11px;font-weight:700;letter-spacing:.08em;color:#6B675F;text-transform:uppercase;padding:0 2px')}>Qui fait quoi · aujourd’hui</div>
          {(membres ?? []).map((m) => {
            const ts = tachesDe(m);
            const ch = chargeMembre(ts.length);
            return (
              <div key={m.id} style={css('background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;flex-shrink:0')}>
                <div style={css('display:flex;align-items:center;gap:10px')}>
                  <div style={css(`width:38px;height:38px;border-radius:50%;background:${m.couleur_avatar};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px`)}>{m.initiales}</div>
                  <div style={css('flex:1;display:flex;flex-direction:column;gap:1px')}>
                    <div style={css('font-size:14px;font-weight:700')}>{m.nom}</div>
                    <div style={css('font-size:12px;color:#5B5750')}>
                      {m.fonction ?? 'Membre'} · {ts.length} tâche{ts.length > 1 ? 's' : ''} en cours
                    </div>
                  </div>
                  <div role="meter" aria-label={`Charge de ${m.nom}`} aria-valuenow={ch.charge} aria-valuemin={0} aria-valuemax={100} style={css('width:60px;height:6px;border-radius:3px;background:#EDE9E0;overflow:hidden')}>
                    <div style={css(`width:${ch.charge}%;height:100%;background:${ch.chargeC}`)} />
                  </div>
                </div>
                {ts.length > 0 && (
                  <div style={css('display:flex;flex-direction:column;gap:6px')}>
                    {ts.map((c) => (
                      <Link key={c.id} to={`/commandes/${c.id}`} style={css('display:flex;align-items:center;gap:8px;font-size:12px;background:#F5F2EC;border-radius:8px;padding:5px 10px;color:#1A1A1A')}>
                        <span style={css(`width:8px;height:8px;border-radius:50%;background:${couleursTache(c, aujourdhui).point};flex-shrink:0`)} />
                        <span style={css('flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>
                          {titreTache(c.titre)} {premierMot(nomClient(c))} · {c.etapes[c.statut_index]?.libelle}
                        </span>
                        <span style={css('color:#5B5750;white-space:nowrap')}>{echeanceTache(c.date_remise, aujourdhui)}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {aAssigner && (membres?.length ?? 0) > 0 && (
            <button aria-expanded={assign} onClick={() => setAssign(!assign)} style={css('height:50px;border-radius:14px;border:0;background:#155E4A;color:#fff;font:700 14px Inter,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;flex-shrink:0')}>
              <IconAssigner />
              Assigner « {titreTache(aAssigner.titre)} {premierMot(nomClient(aAssigner))} » à…
            </button>
          )}
          {assign && aAssigner && (
            <div style={css('background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:6px;display:flex;flex-direction:column;gap:2px;flex-shrink:0')}>
              {(membres ?? []).map((m) => (
                <button key={m.id} onClick={() => void assigner(m)} style={css('display:flex;align-items:center;gap:10px;border:0;border-radius:10px;background:transparent;padding:10px 12px;font:600 13px Inter,sans-serif;color:#1A1A1A;cursor:pointer;text-align:left')}>
                  <span style={css(`width:28px;height:28px;border-radius:50%;background:${m.couleur_avatar};color:#fff;display:flex;align-items:center;justify-content:center;font-size:11px`)}>{m.initiales}</span>
                  <span style={css('flex:1')}>{m.nom}</span>
                  <span style={css('font-size:11px;color:#5B5750')}>{chargeMembre(tachesDe(m).length).note}</span>
                </button>
              ))}
            </div>
          )}

          {!assign && (
            <button onClick={() => setInviter(true)} style={css('border:0;background:transparent;color:#155E4A;font:600 13px Inter,sans-serif;cursor:pointer;padding:10px;flex-shrink:0')}>
              + Ajouter un membre
            </button>
          )}
          {inviter && session && <FeuilleMembre atelierId={session.atelier_id} rang={membres?.length ?? 0} onFermer={() => setInviter(false)} />}
        </div>
      )}

      {vue === 'tailleur' && (
        <div className="scroll" style={css('flex:1;overflow:auto;padding:14px 20px 12px;display:flex;flex-direction:column;gap:10px')}>
          {tailleur ? (
            <>
              <div style={css('display:flex;align-items:center;gap:10px;background:#E6EEF8;border-radius:14px;padding:12px 14px;flex-shrink:0')}>
                <div style={css(`width:38px;height:38px;border-radius:50%;background:${tailleur.couleur_avatar};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px`)}>{tailleur.initiales}</div>
                <div style={css('display:flex;flex-direction:column;gap:1px')}>
                  <div style={css('font-size:14px;font-weight:700')}>Mes tâches · {premierMot(tailleur.nom)}</div>
                  <div style={css('font-size:12px;color:#1B4F8F')}>{tailleur.fonction ?? 'Membre'} · pas d’accès à la caisse ni aux stats</div>
                </div>
              </div>
              {tachesDe(tailleur).map((c) => {
                const col = couleursTache(c, aujourdhui);
                const pret = c.statut_index >= indexPrete(c.etapes);
                const precision = precisionModele(c.description);
                return (
                  <div key={c.id} style={css('background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:8px;flex-shrink:0')}>
                    <div style={css('display:flex;justify-content:space-between;align-items:flex-start;gap:8px')}>
                      <div style={css('display:flex;flex-direction:column;gap:2px;min-width:0')}>
                        <div style={css('font-size:14px;font-weight:700')}>
                          {c.titre} — {nomAbrege(nomClient(c))}
                        </div>
                        <div style={css('font-size:12px;color:#5B5750')}>
                          {c.etapes[c.statut_index]?.libelle}
                          {precision ? ` · ${precision}` : ''}
                        </div>
                      </div>
                      <span style={css(`font-size:11px;font-weight:700;padding:4px 8px;border-radius:999px;background:${col.bg};color:${col.fg};white-space:nowrap`)}>{echeanceTache(c.date_remise, aujourdhui)}</span>
                    </div>
                    <div style={css('display:flex;gap:8px')}>
                      <Link to={`/clients/${c.client_id}${c.jeu_mesures_id ? `?jeu=${c.jeu_mesures_id}` : ''}`} style={css('flex:1;height:40px;border-radius:10px;border:1.5px solid #D9D3C7;background:#fff;color:#1A1A1A;font:600 12px Inter,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;box-sizing:border-box')}>
                        Voir mesures
                      </Link>
                      <button
                        disabled={pret}
                        onClick={() => {
                          // Un membre avance jusqu'à « Prête » ; la livraison (et l'encaissement) restent au patron.
                          const r = avancerEtape(c, nowISO());
                          if (r) void write('commande', { ...c, ...r });
                        }}
                        style={css(`flex:1.3;height:40px;border-radius:10px;border:0;background:#155E4A;color:#fff;font:700 12px Inter,sans-serif;cursor:pointer;opacity:${pret ? 0.5 : 1}`)}
                      >
                        {pret ? 'Prête ✓' : 'Étape terminée ✓'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          ) : (
            <div style={css('font-size:13px;color:#5B5750;padding:8px 2px')}>Aucun membre pour l’instant.</div>
          )}
          {!estPatron && session && (
            <button type="button" onClick={() => void demanderDeconnexion(session, engine)} style={css('border:0;background:transparent;color:#5B5750;font:600 13px Inter,sans-serif;cursor:pointer;padding:12px;flex-shrink:0')}>
              {session.demo ? 'Quitter la démonstration' : 'Se déconnecter'}
            </button>
          )}
        </div>
      )}

      <BottomNav onglet={estPatron ? 'atelier' : 'taches'} />
    </div>
  );
}

/** Ajout d'un membre : fiche créée tout de suite (assignable hors ligne), invitation envoyée par WhatsApp. */
function FeuilleMembre({ atelierId, rang, onFermer }: { atelierId: string; rang: number; onFermer: () => void }) {
  const [nom, setNom] = useState('');
  const [fonction, setFonction] = useState('Tailleur');
  const [tel, setTel] = useState('');
  const [lien, setLien] = useState<string | null>(null);
  const verrou = useVerrou();
  const e164 = toE164(tel);
  const telInvalide = tel.trim() !== '' && !e164;

  async function creer() {
    const u: Utilisateur = nouvelle(atelierId, {
      nom: nom.trim(),
      telephone: e164,
      role: 'membre' as const,
      fonction: fonction.trim() || null,
      initiales: initiales(nom.trim()),
      couleur_avatar: COULEURS_MEMBRES[rang % COULEURS_MEMBRES.length]!,
      auth_user_id: null,
    });
    await write('utilisateur', u);
    setLien(`${location.origin}/compte?invitation=${u.id}`);
  }

  const champ = css('height:46px;border:1px solid #D9D3C7;border-radius:12px;padding:0 12px;font:500 15px Inter,sans-serif;color:#1A1A1A;background:#fff;outline:none;width:100%;box-sizing:border-box');
  return (
    <div role="dialog" aria-modal="true" aria-label="Ajouter un membre" onClick={onFermer} style={css('position:absolute;inset:0;background:rgba(26,26,26,.35);display:flex;align-items:flex-end;z-index:20')}>
      <div onClick={(e) => e.stopPropagation()} style={css('width:100%;background:#fff;border-radius:18px 18px 0 0;padding:16px 16px 28px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box')}>
        <div style={css('font-size:16px;font-weight:700')}>Ajouter un membre</div>
        {!lien ? (
          <>
            <input aria-label="Nom du membre" placeholder="Nom" value={nom} onChange={(e) => setNom(e.target.value)} style={champ} />
            <input aria-label="Fonction" placeholder="Tailleur, apprenti…" value={fonction} onChange={(e) => setFonction(e.target.value)} style={champ} />
            <input aria-label="Téléphone (WhatsApp)" placeholder="6 77 00 11 22" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} style={champ} />
            {telInvalide && (
              <div role="status" style={css('font-size:12px;color:#5B5750')}>
                Numéro à 9 chiffres, ex. 6 77 12 34 56.
              </div>
            )}
            <button disabled={nom.trim().length < 2 || telInvalide} onClick={() => void verrou(creer)} style={css('height:50px;border-radius:12px;border:0;background:#155E4A;color:#fff;font:700 15px Inter,sans-serif;cursor:pointer')}>
              Ajouter
            </button>
          </>
        ) : (
          <>
            <div style={css('font-size:13px;color:#5B5750;line-height:1.4')}>{nom} peut déjà recevoir des tâches. Pour qu’il ou elle les voie sur son téléphone, envoyez-lui l’invitation :</div>
            <a href={waLink(e164, `Bonjour ${nom}, rejoignez l’atelier sur l’application : ${lien}`)} target="_blank" rel="noreferrer" style={css('height:48px;border-radius:12px;background:#25D366;color:#073B1E;font:700 14px Inter,sans-serif;display:flex;align-items:center;justify-content:center')}>
              Envoyer l’invitation via WhatsApp
            </a>
            <button onClick={onFermer} style={css('height:44px;border-radius:12px;border:1.5px solid #D9D3C7;background:#fff;color:#1A1A1A;font:600 14px Inter,sans-serif;cursor:pointer')}>
              Terminer
            </button>
          </>
        )}
      </div>
    </div>
  );
}
