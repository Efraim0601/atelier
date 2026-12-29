// Nouvelle commande. Source : design/prototype/NouvelleCommande.dc.html
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, blocageDoux, fmtDateLongue, fmtMontant, initiales, palierEffectif, parseMontant, resteEtPct } from '@atelier/core';
import { db } from '../db/db';
import { uuid } from '../db/repo';
import { css } from '../ui/css';
import { ECRAN } from '../ui/BottomNav';
import { IconCoche, IconFermer, IconPhoto } from '../ui/icons';
import { useAujourdhui, useSession } from '../lib/session';
import { creerCommande } from '../lib/commandes';
import { planifierRappels, demanderPermission } from '../lib/rappels';
import { compresserImage, stockerMedia } from '../lib/medias';
import { useVerrou } from './Feuilles';

interface Saisie {
  description: string;
  prix: string;
  acompte: string;
  d: number;
  dateChoisie: string | null;
  photos: { modele?: Blob; tissu?: Blob };
}
// Saisie gardée le temps de choisir ou changer de client, puis reprise une seule fois.
let enPause: Saisie | null = null;

export function NouvelleCommande() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const aujourdhui = useAujourdhui();
  const { session, atelier, estPatron } = useSession();
  const [reprise] = useState(() => enPause);
  useEffect(() => {
    enPause = null;
  }, []);
  const verrou = useVerrou();
  const clientId = sp.get('client');
  const client = useLiveQuery(() => (clientId ? db.client.get(clientId) : undefined), [clientId]);
  const jeux = useLiveQuery(async () => (clientId ? (await db.jeu_mesures.where('client_id').equals(clientId).toArray()).filter((j) => !j.deleted_at).sort((a, b) => b.date.localeCompare(a.date)) : []), [clientId]);
  const nbClients = useLiveQuery(async () => (await db.client.toArray()).filter((c) => !c.deleted_at).length, []) ?? 0;
  const jeu = jeux?.find((j) => j.id === sp.get('jeu')) ?? jeux?.[0];

  const [description, setDescription] = useState(reprise?.description ?? '');
  const [prix, setPrix] = useState(reprise?.prix ?? '');
  const [acompte, setAcompte] = useState(reprise?.acompte ?? '');
  const [d, setD] = useState(reprise?.d ?? 7);
  const [dateChoisie, setDateChoisie] = useState<string | null>(reprise?.dateChoisie ?? null);
  const [photos, setPhotos] = useState<Saisie['photos']>(reprise?.photos ?? {});
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);
  const brouillonId = useRef(uuid());

  const p = parseMontant(prix);
  // La caisse est réservée au patron : un membre crée la commande sans acompte.
  const a = estPatron ? parseMontant(acompte) : 0;
  const { reste, pct } = resteEtPct(p, a);
  const dateRemise = d ? addDays(aujourdhui, d) : dateChoisie;

  async function creer() {
    if (!session) return;
    if (!client) return setErreur('Choisissez d’abord un client.');
    if (!description.trim()) return setErreur('Décrivez le modèle.');
    if (!dateRemise) return setErreur('Choisissez la date de remise.');
    if (dateRemise < aujourdhui) return setErreur('La date de remise est déjà passée.');
    if (p <= 0) return setErreur('Indiquez le prix total.');
    if (a > p) return setErreur('L’acompte dépasse le prix total.');
    setEnvoi(true);
    const ref = async (b?: Blob, champ = 'photo_modele_url') => (b ? stockerMedia(session.atelier_id, 'commande', brouillonId.current, champ, b) : null);
    const c = await creerCommande({
      atelierId: session.atelier_id,
      clientId: client.id,
      jeuId: jeu?.id ?? null,
      description,
      dateRemise,
      prix: p,
      acompte: a,
      photoModele: await ref(photos.modele),
      photoTissu: await ref(photos.tissu, 'photo_tissu_url'),
    });
    if (blocageDoux(palierEffectif(atelier, aujourdhui), nbClients).rappels) {
      void demanderPermission();
      await planifierRappels(c, client.nom);
    }
    nav(`/commandes/${c.id}?wa=confirmation`, { replace: true });
  }

  const dates: [number, string][] = [
    [3, '+3 j'],
    [7, '+7 j'],
    [14, '+14 j'],
    [0, 'Choisir…'],
  ];

  return (
    <div style={css(ECRAN)}>
      <div style={css('padding:50px 16px 12px;background:#fff;border-bottom:1px solid #E6E1D6;display:flex;align-items:center;gap:10px')}>
        <Link to="/" aria-label="Annuler" style={css('width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#1A1A1A')}>
          <IconFermer />
        </Link>
        <h1 style={css('margin:0;font-size:18px;font-weight:700;flex:1')}>Nouvelle commande</h1>
        <span style={css('font-size:11px;font-weight:600;color:#5B5750')}>Étape 1/1</span>
      </div>

      <div className="scroll" style={css('flex:1;overflow:hidden;padding:14px 16px 0;display:flex;flex-direction:column;gap:12px;overflow-y:auto')}>
        <div style={css('display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #E6E1D6;border-radius:14px;padding:10px 12px')}>
          <div style={css(`width:36px;height:36px;border-radius:50%;background:${client?.couleur_avatar ?? '#D9D3C7'};color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px;flex-shrink:0`)}>{client ? initiales(client.nom) : '?'}</div>
          <div style={css('flex:1;display:flex;flex-direction:column;gap:1px;min-width:0')}>
            <div style={css('font-size:14px;font-weight:700')}>{client?.nom ?? 'Aucun client'}</div>
            <div style={css('font-size:12px;color:#5B5750;position:relative')}>
              {client ? (jeu ? `Mesures liées : jeu « ${jeu.titre} »` : 'Aucun jeu de mesures') : 'Choisissez le client de la commande'}
              {client && (jeux?.length ?? 0) > 1 && (
                // Choix du jeu : select natif invisible posé sur la ligne (aucun élément ajouté au prototype).
                <select
                  aria-label="Jeu de mesures"
                  value={jeu?.id}
                  onChange={(e) => nav(`/commandes/nouvelle?client=${client.id}&jeu=${e.target.value}`, { replace: true })}
                  style={css('position:absolute;inset:0;opacity:0;width:100%;cursor:pointer')}
                >
                  {jeux!.map((j) => (
                    <option key={j.id} value={j.id}>
                      « {j.titre} » · {fmtDateLongue(j.date)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
          <Link to="/clients?pour=commande" onClick={() => (enPause = { description, prix, acompte, d, dateChoisie, photos })} style={css('font-size:12px;font-weight:700;color:#155E4A;padding:8px')}>
            {client ? 'Changer' : 'Choisir'}
          </Link>
        </div>

        <label style={css('display:flex;flex-direction:column;gap:4px')}>
          <span style={css('font-size:12px;font-weight:600;color:#5B5750')}>Modèle / description</span>
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex. robe kaba, pagne wax bleu, manches ballon" style={css('border:1px solid #D9D3C7;border-radius:12px;padding:10px 12px;font:500 15px Inter,sans-serif;color:#1A1A1A;background:#fff;resize:none;outline:none')} />
        </label>

        <div style={css('display:flex;gap:8px')}>
          <BoutonPhoto libelle="Photo modèle" blob={photos.modele} onChoix={(b) => setPhotos({ ...photos, modele: b })} />
          <BoutonPhoto libelle="Photo tissu" blob={photos.tissu} onChoix={(b) => setPhotos({ ...photos, tissu: b })} />
        </div>

        <div style={css('display:flex;flex-direction:column;gap:6px')}>
          <span style={css('font-size:12px;font-weight:600;color:#5B5750')} id="date-l">
            Date de remise
          </span>
          <div role="group" aria-labelledby="date-l" style={css('display:flex;gap:6px')}>
            {dates.map(([n, label]) => {
              const on = d === n;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setD(n);
                    if (n === 0) {
                      const el = dateInput.current;
                      if (el && 'showPicker' in el) {
                        try {
                          el.showPicker();
                        } catch {
                          el.focus();
                        }
                      }
                    }
                  }}
                  style={css(`flex:1;height:42px;border-radius:10px;border:1px solid ${on ? '#155E4A' : '#D9D3C7'};background:${on ? '#155E4A' : '#fff'};color:${on ? '#fff' : '#1A1A1A'};font:600 12px Inter,sans-serif;cursor:pointer;padding:0 4px`)}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <input ref={dateInput} type="date" aria-label="Choisir la date de remise" min={aujourdhui} value={dateChoisie ?? ''} onChange={(e) => setDateChoisie(e.target.value || null)} style={css('position:absolute;width:1px;height:1px;opacity:0;pointer-events:none')} tabIndex={d === 0 ? 0 : -1} />
          <div style={css('font-size:12px;color:#5B5750')}>
            Remise prévue le <b style={css('color:#1A1A1A')}>{dateRemise ? fmtDateLongue(dateRemise) : 'à choisir'}</b> · rappel J-2, J-1, jour J (même hors ligne)
          </div>
        </div>

        <div style={css('display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:8px')}>
          <label style={css('display:flex;flex-direction:column;gap:3px;background:#fff;border:1px solid #D9D3C7;border-radius:12px;padding:8px 12px')}>
            <span style={css('font-size:11px;color:#5B5750;font-weight:600')}>Prix total (FCFA)</span>
            <input value={p ? fmtMontant(p) : prix} onChange={(e) => setPrix(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="0" style={css('border:0;background:transparent;font:700 22px Inter,sans-serif;color:#1A1A1A;outline:none;width:100%;padding:0')} />
          </label>
          <label style={css('display:flex;flex-direction:column;gap:3px;background:#fff;border:1px solid #D9D3C7;border-radius:12px;padding:8px 12px')}>
            <span style={css('font-size:11px;color:#5B5750;font-weight:600')}>Acompte reçu (FCFA)</span>
            <input disabled={!estPatron} value={a ? fmtMontant(a) : acompte} onChange={(e) => setAcompte(e.target.value.replace(/\D/g, ''))} inputMode="numeric" placeholder="0" style={css('border:0;background:transparent;font:700 22px Inter,sans-serif;color:#1A1A1A;outline:none;width:100%;padding:0')} />
          </label>
        </div>

        <div role="status" aria-live="polite" style={css('display:flex;align-items:center;justify-content:space-between;background:#155E4A;color:#fff;border-radius:14px;padding:14px 16px')}>
          <div style={css('display:flex;flex-direction:column;gap:2px')}>
            <div style={css('font-size:12px;opacity:.85')}>Reste à payer</div>
            <div style={css('font-size:26px;font-weight:700')}>{fmtMontant(reste)} F</div>
          </div>
          <div style={css('display:flex;flex-direction:column;align-items:flex-end;gap:2px;font-size:12px')}>
            <span style={css('opacity:.85')}>Acompte</span>
            <span style={css('font-weight:700')}>{pct} % du total</span>
          </div>
        </div>
        {erreur && (
          <div role="alert" style={css('background:#FDECEA;border-radius:12px;padding:10px 12px;font-size:12px;color:#9A1F12;font-weight:600')}>
            {erreur}
          </div>
        )}
        <div style={{ height: 8, flexShrink: 0 }} />
      </div>

      <div style={css('padding:12px 16px 28px;background:#fff;border-top:1px solid #E6E1D6;display:flex;flex-direction:column;gap:8px')}>
        <button type="button" disabled={envoi} onClick={() => void verrou(creer)} style={css('height:54px;border-radius:14px;border:0;background:#D9822B;color:#fff;font:700 16px Inter,sans-serif;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer')}>
          Créer la commande
          <IconCoche />
        </button>
        <div style={css('font-size:11px;color:#5B5750;text-align:center')}>Puis : confirmation WhatsApp pré-remplie en 1 tap</div>
      </div>
    </div>
  );
}

/** Photo (caméra ou galerie), compressée ≤ 1280 px / JPEG q 0,75. */
function BoutonPhoto({ libelle, blob, onChoix }: { libelle: string; blob?: Blob; onChoix: (b: Blob) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    setApercu(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return (
    <>
      <button type="button" onClick={() => input.current?.click()} style={css('flex:1;display:flex;align-items:center;justify-content:center;gap:8px;height:48px;border:1.5px dashed #B9B2A4;border-radius:12px;background:transparent;color:#155E4A;font:600 13px Inter,sans-serif;cursor:pointer')}>
        {apercu ? <img src={apercu} alt="" style={css('width:26px;height:26px;border-radius:6px;object-fit:cover')} /> : <IconPhoto />}
        {libelle}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        aria-label={libelle}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) onChoix(await compresserImage(f).catch(() => f));
        }}
      />
    </>
  );
}

