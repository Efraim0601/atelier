// Détail d'une commande. Source : design/prototype/Commande.dc.html
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  avancerEtape,
  blocageDoux,
  palierEffectif,
  detailModele,
  fmtF,
  fmtMontant,
  libelleRemise,
  parseMontant,
  reste,
  resoudreConflit,
  revenirEtape,
  toISODate,
  totalRecu,
  waLink,
  type Commande,
  type MoyenPaiement,
  type Paiement,
  type TypeMessage,
} from '@atelier/core';
import { texteAEnvoyer, typePourEtape } from '@atelier/messages';
import { db } from '../db/db';
import { horloge, nouvelle, nowISO, write } from '../db/repo';
import { css } from '../ui/css';
import { BottomNav, ECRAN } from '../ui/BottomNav';
import { IconFermer, IconFleche, IconLien, IconRegle, IconRetour, IconWhatsApp } from '../ui/icons';
import { useAujourdhui, useSession, useSync } from '../lib/session';
import { libellePaiement, messageCommande, MOYEN_LIBELLE, typeEncaissement } from '../lib/commandes';
import { annulerRappels } from '../lib/rappels';
import { creerLienPaiement, erreurPaiement } from '../lib/api';
import { lienValide } from '../lib/lien';
import { FeuilleCommande, useVerrou } from './Feuilles';
import { urlMedia } from '../lib/medias';

const TITRE_BLOC = 'font-size:12px;font-weight:700;color:#5B5750;text-transform:uppercase;letter-spacing:.06em';

export function CommandeDetail() {
  const { id = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const { session, atelier, estPatron, engine } = useSession();
  const sync = useSync();
  const aujourdhui = useAujourdhui();
  const nav = useNavigate();
  const c = useLiveQuery(async () => (await db.commande.get(id)) ?? null, [id]);
  const client = useLiveQuery(() => (c ? db.client.get(c.client_id) : undefined), [c?.client_id]);
  const paiementsQ = useLiveQuery(async () => (await db.paiement.where('commande_id').equals(id).toArray()).filter((p) => !p.deleted_at).sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at)), [id]);
  const paiements = useMemo(() => paiementsQ ?? [], [paiementsQ]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [tissu, setTissu] = useState<string | null>(null);
  const [modifier, setModifier] = useState(false);
  const lien = useLiveQuery(async () => lienValide(await db.lien_paiement.where('commande_id').equals(id).toArray(), id, nowISO()), [id]);
  const nbClients = useLiveQuery(async () => (await db.client.toArray()).filter((x) => !x.deleted_at).length, []) ?? 0;

  const [waType, setWaType] = useState<TypeMessage | null>(() => (sp.get('wa') as TypeMessage | null) ?? null);
  const [waMsg, setWaMsg] = useState('');
  const [encaisser, setEncaisser] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [lienEnCours, setLienEnCours] = useState(false);

  useEffect(() => {
    let vivant = true;
    void urlMedia(c?.photo_modele_url).then((u) => vivant && setPhoto(u));
    void urlMedia(c?.photo_tissu_url).then((u) => vivant && setTissu(u));
    return () => {
      vivant = false;
    };
  }, [c?.photo_modele_url, c?.photo_tissu_url]);

  useEffect(() => {
    if (sp.get('wa')) setSp({}, { replace: true });
  }, [sp, setSp]);

  useEffect(() => {
    let vivant = true;
    if (!c || !waType) return;
    void messageCommande(waType, c, client, atelier, paiements, lien?.url).then((m) => vivant && setWaMsg(m));
    return () => {
      vivant = false;
    };
  }, [waType, c, client, atelier, paiements, lien?.url]);

  if (c === undefined) return <div style={css(ECRAN)} />;
  if (!c || c.deleted_at) {
    return (
      <div style={css(ECRAN)}>
        <div style={css('padding:50px 16px;font-size:15px')}>Commande introuvable.</div>
        <BottomNav onglet="commandes" />
      </div>
    );
  }
  const cmd: Commande = c;
  const s = cmd.statut_index;
  const last = s >= cmd.etapes.length - 1;
  const etapeNom = cmd.etapes[s]?.libelle ?? '';
  const resteAPayer = reste(cmd.prix_total, paiements);
  const feminin = client?.genre !== 'H';
  const blocage = blocageDoux(palierEffectif(atelier, aujourdhui), nbClients);

  async function suivant() {
    const r = avancerEtape(cmd, nowISO());
    if (!r) return;
    const estLivree = r.statut_index === cmd.etapes.length - 1;
    await write('commande', { ...cmd, ...r, livree_le: estLivree ? toISODate(horloge.now()) : cmd.livree_le });
    if (estLivree) await annulerRappels(cmd.id);
    setWaType(typePourEtape(r.etapes[r.statut_index]!.libelle, estLivree));
  }

  async function choisir(i: number) {
    if (i >= s) return;
    const nom = cmd.etapes[i]!.libelle;
    if (!window.confirm(`Revenir à l’étape « ${nom} » ?`)) return;
    const r = revenirEtape(cmd, i);
    if (!r) return;
    await write('commande', { ...cmd, ...r, livree_le: null });
    setWaType(null);
  }

  async function lienPaiement() {
    setInfo(null);
    if (!blocage.lienPaiement) {
      setInfo('Le lien de paiement est suspendu : limite de 20 clients du palier Gratuit atteinte.');
      return;
    }
    if (!sync.enLigne) {
      setInfo('Pas de réseau : le lien de paiement sera disponible une fois en ligne.');
      return;
    }
    if (!session) return;
    setLienEnCours(true);
    try {
      await engine.synchroniser();
      // Relu au moment du clic : le lien affiché a pu expirer entre-temps.
      if (!lienValide(await db.lien_paiement.where('commande_id').equals(cmd.id).toArray(), cmd.id, nowISO())) {
        const r = await creerLienPaiement(session.atelier_id, cmd.id);
        await engine.synchroniser();
        const deja = await db.lien_paiement.get(r.id);
        if (!deja) {
          await db.lien_paiement.put({
            ...nouvelle(session.atelier_id, {
              commande_id: cmd.id,
              token: r.token,
              montant: r.montant,
              statut: 'actif' as const,
              expire_le: new Date(horloge.now().getTime() + 7 * 864e5).toISOString(),
              adapter: 'mock',
              ref_externe: null,
              url: r.url,
            }),
            id: r.id,
          });
        }
      }
      setWaType(etapeNom === 'Prête' ? 'pret' : 'relance_solde');
    } catch (e) {
      setInfo(erreurPaiement(e));
    } finally {
      setLienEnCours(false);
    }
  }

  async function resoudre(champ: string, valeur: unknown) {
    await write('commande', resoudreConflit(cmd as unknown as Record<string, unknown> & typeof cmd, champ, valeur, nowISO()) as Commande);
  }

  return (
    <div style={css(ECRAN)}>
      <div style={css('padding:50px 16px 12px;background:#fff;border-bottom:1px solid #E6E1D6;display:flex;align-items:center;gap:10px')}>
        <Link to="/" aria-label="Retour" style={css('width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#1A1A1A')}>
          <IconRetour />
        </Link>
        <div style={css('flex:1;display:flex;flex-direction:column;gap:1px;min-width:0')}>
          <h1 style={css('margin:0;font-size:17px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>
            {cmd.titre} — {client?.nom ?? ''}
          </h1>
          <div style={css('font-size:12px;color:#5B5750')}>
            N° {cmd.numero} · {libelleRemise(cmd.date_remise, aujourdhui)}
          </div>
        </div>
        <Link to={`/clients/${cmd.client_id}${cmd.jeu_mesures_id ? `?jeu=${cmd.jeu_mesures_id}` : ''}`} aria-label="Voir les mesures" style={css('width:40px;height:40px;border-radius:12px;background:#F5F2EC;display:flex;align-items:center;justify-content:center;color:#155E4A')}>
          <IconRegle />
        </Link>
      </div>

      <div className="scroll" style={css('flex:1;overflow:auto;padding:12px 16px 12px;display:flex;flex-direction:column;gap:12px')}>
        {(cmd.conflits ?? []).map((k) => (
          <div key={k.champ} role="alert" style={css('background:#FDECEA;border:1px solid #FBE3D6;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;flex-shrink:0')}>
            <div style={css('font-size:13px;font-weight:700;color:#9A1F12')}>Modification en conflit · {k.champ === 'prix_total' ? 'prix' : k.champ}</div>
            <div style={css('display:flex;gap:8px')}>
              <button onClick={() => void resoudre(k.champ, k.local)} style={css('flex:1;height:40px;border-radius:10px;border:1.5px solid #D9D3C7;background:#fff;font:600 13px Inter,sans-serif;cursor:pointer;color:#1A1A1A')}>
                Garder {typeof k.local === 'number' ? fmtF(k.local) : String(k.local)}
              </button>
              <button onClick={() => void resoudre(k.champ, k.distant)} style={css('flex:1;height:40px;border-radius:10px;border:1.5px solid #D9D3C7;background:#fff;font:600 13px Inter,sans-serif;cursor:pointer;color:#1A1A1A')}>
                Garder {typeof k.distant === 'number' ? fmtF(k.distant) : String(k.distant)}
              </button>
            </div>
          </div>
        ))}

        <div style={css('background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:12px 12px 10px;display:flex;flex-direction:column;gap:10px;flex-shrink:0')}>
          <div style={css('display:flex;justify-content:space-between;align-items:center')}>
            <span style={css(TITRE_BLOC)}>Avancement</span>
            <span style={css('font-size:12px;font-weight:700;color:#1B4F8F;background:#E6EEF8;border-radius:999px;padding:3px 9px')}>{etapeNom}</span>
          </div>
          <div style={css('display:flex;align-items:flex-start;justify-content:space-between')}>
            {cmd.etapes.map((e, i) => {
              const done = i < s;
              const cur = i === s;
              const bg = done ? '#155E4A' : cur ? '#fff' : '#F5F2EC';
              const border = done || cur ? '#155E4A' : '#D9D3C7';
              const fg = done ? '#fff' : cur ? '#155E4A' : '#8A857B';
              const txt = cur ? '#155E4A' : done ? '#1A1A1A' : '#8A857B';
              return (
                <button key={i} onClick={() => void choisir(i)} aria-label={e.libelle} aria-current={cur ? 'step' : undefined} style={css('display:flex;flex-direction:column;align-items:center;gap:4px;border:0;background:transparent;padding:0;cursor:pointer;width:48px')}>
                  <span style={css(`width:26px;height:26px;border-radius:50%;background:${bg};border:2px solid ${border};display:flex;align-items:center;justify-content:center;color:${fg};font:700 11px Inter,sans-serif`)}>{done ? '✓' : String(i + 1)}</span>
                  <span style={css(`font-size:9px;font-weight:600;color:${txt};text-align:center;line-height:1.1`)}>{e.libelle}</span>
                </button>
              );
            })}
          </div>
          <button onClick={() => void suivant()} disabled={last || (!estPatron && s + 1 === cmd.etapes.length - 1)} style={css('height:46px;border-radius:12px;border:0;background:#155E4A;color:#fff;font:700 14px Inter,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px')}>
            {last ? 'Commande livrée' : `Passer à « ${cmd.etapes[s + 1]!.libelle} »`}
            <IconFleche />
          </button>
        </div>

        {waType && (
          <div style={css('background:#E3F5EB;border:1px solid #BFE3CC;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:8px;flex-shrink:0')}>
            <div style={css('font-size:12px;font-weight:700;color:#0B6B3F')}>{feminin ? 'Prévenir la cliente' : 'Prévenir le client'} · message pré-rempli</div>
            <div style={css('background:#fff;border-radius:10px;padding:10px 12px;font-size:13px;line-height:1.4;color:#1A1A1A')}>{waMsg}</div>
            <a href={waLink(client?.telephone, texteAEnvoyer(waMsg))} target="_blank" rel="noreferrer" style={css('height:44px;border-radius:12px;background:#25D366;color:#073B1E;font:700 14px Inter,sans-serif;display:flex;align-items:center;justify-content:center;gap:8px')}>
              <IconWhatsApp />
              Envoyer via WhatsApp
            </a>
          </div>
        )}

        {estPatron && (
          <div style={css('background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:10px;flex-shrink:0')}>
            <div style={css('display:flex;justify-content:space-between;align-items:center')}>
              <span style={css(TITRE_BLOC)}>Paiement</span>
              <span style={css('font-size:12px;color:#5B5750')}>
                Total <b style={css('color:#1A1A1A')}>{fmtF(cmd.prix_total)}</b>
              </span>
            </div>
            <div style={css('display:flex;flex-direction:column;gap:6px;font-size:13px')}>
              {paiements
                .filter((p) => p.statut === 'recu')
                .map((p) => (
                  <div key={p.id} style={css('display:flex;justify-content:space-between')}>
                    <span style={css('color:#5B5750')}>{libellePaiement(p)}</span>
                    <span style={css('font-weight:600')}>{fmtF(p.montant)}</span>
                  </div>
                ))}
              <div style={css('height:1px;background:#E6E1D6')} />
              <div style={css('display:flex;justify-content:space-between;align-items:center')}>
                <span style={css('font-weight:700')}>Reste à payer</span>
                <span style={css('font-size:20px;font-weight:700;color:#B4551F')}>{fmtF(resteAPayer)}</span>
              </div>
            </div>
            <div style={css('display:flex;gap:8px')}>
              <button onClick={() => setEncaisser(true)} disabled={resteAPayer === 0} style={css('flex:1;height:46px;border-radius:12px;border:1.5px solid #D9D3C7;background:#fff;color:#1A1A1A;font:600 13px Inter,sans-serif;cursor:pointer')}>
                Encaisser
              </button>
              <button onClick={() => void lienPaiement()} disabled={resteAPayer === 0 || lienEnCours} style={css('flex:1.5;height:46px;border-radius:12px;border:0;background:#D9822B;color:#fff;font:700 13px Inter,sans-serif;display:flex;align-items:center;justify-content:center;gap:6px;cursor:pointer')}>
                <IconLien />
                Lien de paiement
              </button>
            </div>
            {info && (
              <div role="status" style={css('font-size:12px;color:#9A1F12')}>
                {info}
              </div>
            )}
          </div>
        )}

        <div style={css('display:flex;gap:8px;flex-shrink:0')}>
          <div style={css('flex:1;background:#fff;border:1px solid #E6E1D6;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px')}>
            <span style={css('font-size:11px;color:#5B5750;font-weight:600;display:flex;justify-content:space-between')}>
              Modèle
              {estPatron && (
                <button type="button" onClick={() => setModifier(true)} aria-label="Modifier la commande" style={css('border:0;background:transparent;padding:10px 12px;margin:-10px -12px;color:#155E4A;font:700 11px Inter,sans-serif;cursor:pointer')}>
                  Modifier
                </button>
              )}
            </span>
            <span style={css('font-size:13px;font-weight:600')}>{detailModele(cmd.description)}</span>
          </div>
          {photo ? (
            <img src={photo} alt="Photo du modèle" style={css('width:64px;height:64px;border-radius:12px;object-fit:cover')} />
          ) : (
            <div style={css('width:64px;height:64px;border-radius:12px;background:#D7E3F2;display:flex;align-items:center;justify-content:center;color:#1B4F8F;font-size:10px;font-weight:700;text-align:center')}>photo</div>
          )}
          {tissu && <img src={tissu} alt="Photo du tissu" style={css('width:64px;height:64px;border-radius:12px;object-fit:cover')} />}
        </div>
      </div>

      <BottomNav onglet="commandes" />
      {modifier && (
        <FeuilleCommande
          commande={cmd}
          paiements={paiements}
          nomClient={client?.nom ?? ''}
          rappels={blocage.rappels}
          aujourdhui={aujourdhui}
          onFermer={() => setModifier(false)}
          onSupprime={() => nav('/', { replace: true })}
        />
      )}
      {encaisser && session && (
        <FeuilleEncaisser
          atelierId={session.atelier_id}
          commande={cmd}
          paiements={paiements}
          onFermer={() => setEncaisser(false)}
          onFait={(soldee) => {
            setEncaisser(false);
            if (soldee && etapeNom === 'Prête') setWaType('pret');
          }}
        />
      )}
    </div>
  );
}

const MOYENS: MoyenPaiement[] = ['especes', 'om', 'momo'];

function FeuilleEncaisser({ atelierId, commande, paiements, onFermer, onFait }: { atelierId: string; commande: Commande; paiements: Paiement[]; onFermer: () => void; onFait: (soldee: boolean) => void }) {
  const dejaPaye = totalRecu(paiements);
  const du = Math.max(0, commande.prix_total - dejaPaye);
  const [montant, setMontant] = useState(String(du));
  const [moyen, setMoyen] = useState<MoyenPaiement>('especes');
  const m = parseMontant(montant);
  const trop = m > du;
  const verrou = useVerrou();

  async function valider() {
    if (m <= 0 || trop) return;
    const p: Paiement = nouvelle(atelierId, {
      commande_id: commande.id,
      type: typeEncaissement(dejaPaye, commande.prix_total, m),
      montant: m,
      moyen,
      statut: 'recu' as const,
      ref_transaction: null,
      date: toISODate(horloge.now()),
      a_distance: false,
    });
    await write('paiement', p);
    onFait(dejaPaye + m >= commande.prix_total);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Encaisser" style={css('position:absolute;inset:0;background:rgba(26,26,26,.35);display:flex;align-items:flex-end;z-index:20')} onClick={onFermer}>
      <div onClick={(e) => e.stopPropagation()} style={css('width:100%;background:#fff;border-radius:18px 18px 0 0;padding:16px 16px 28px;display:flex;flex-direction:column;gap:12px;box-sizing:border-box')}>
        <div style={css('display:flex;justify-content:space-between;align-items:center')}>
          <span style={css('font-size:16px;font-weight:700')}>Encaisser</span>
          <button onClick={onFermer} aria-label="Fermer" style={css('width:40px;height:40px;border:0;background:transparent;cursor:pointer;color:#1A1A1A')}>
            <IconFermer />
          </button>
        </div>
        <label style={css('display:flex;flex-direction:column;gap:4px;background:#F5F2EC;border-radius:12px;padding:10px 12px')}>
          <span style={css('font-size:11px;color:#5B5750;font-weight:600')}>Montant reçu (F)</span>
          <input autoFocus value={m ? fmtMontant(m) : montant} onChange={(e) => setMontant(e.target.value.replace(/\D/g, ''))} inputMode="numeric" style={css('border:0;background:transparent;font:700 22px Inter,sans-serif;color:#1A1A1A;outline:none;width:100%;padding:0')} />
        </label>
        {trop && (
          <div role="alert" style={css('font-size:12px;color:#9A1F12;font-weight:600')}>
            Le montant dépasse le reste à payer ({fmtF(du)}).
          </div>
        )}
        <div role="radiogroup" aria-label="Moyen" style={css('display:flex;gap:8px')}>
          {MOYENS.map((x) => (
            <button key={x} role="radio" aria-checked={moyen === x} onClick={() => setMoyen(x)} style={css(`flex:1;height:44px;border-radius:12px;border:1.5px solid ${moyen === x ? '#155E4A' : '#D9D3C7'};background:${moyen === x ? '#E3F0EA' : '#fff'};color:#1A1A1A;font:600 13px Inter,sans-serif;cursor:pointer`)}>
              {MOYEN_LIBELLE[x].charAt(0).toUpperCase() + MOYEN_LIBELLE[x].slice(1)}
            </button>
          ))}
        </div>
        <button onClick={() => void verrou(valider)} disabled={m <= 0 || trop} style={css('height:50px;border-radius:12px;border:0;background:#155E4A;color:#fff;font:700 15px Inter,sans-serif;cursor:pointer')}>
          Enregistrer {m > 0 ? fmtF(m) : ''}
        </button>
      </div>
    </div>
  );
}
