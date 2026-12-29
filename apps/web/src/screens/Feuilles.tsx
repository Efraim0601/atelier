// Feuilles de modification (client, commande, atelier) — non prototypées, construites avec les composants existants.
import { useRef, useState, type ReactNode } from 'react';
import { fmtF, fmtMontant, fmtTelephone, parseMontant, titreDepuisDescription, toE164, totalRecu, type Atelier, type Client, type Commande, type Genre, type Paiement } from '@atelier/core';
import { db } from '../db/db';
import { remove, write } from '../db/repo';
import { css } from '../ui/css';
import { IconFermer } from '../ui/icons';
import { libellePaiement } from '../lib/commandes';
import { annulerRappels, planifierRappels } from '../lib/rappels';

const CHAMP = 'height:46px;border:1px solid #D9D3C7;border-radius:12px;padding:0 12px;font:500 15px Inter,sans-serif;color:#1A1A1A;background:#fff;outline:none;width:100%;box-sizing:border-box';
const PRINCIPAL = 'height:50px;border-radius:12px;border:0;background:#155E4A;color:#fff;font:700 15px Inter,sans-serif;cursor:pointer;flex-shrink:0';
const DANGER = 'border:0;background:transparent;color:#9A1F12;font:600 13px Inter,sans-serif;cursor:pointer;padding:10px;flex-shrink:0';
const TEL_INVALIDE = 'Numéro invalide (9 chiffres, ex. 6 77 12 34 56).';

/** Ignore un second appui tant que le premier n'est pas terminé (pas de doublon). */
export function useVerrou() {
  const pris = useRef(false);
  return async (f: () => Promise<unknown>) => {
    if (pris.current) return;
    pris.current = true;
    try {
      await f();
    } finally {
      pris.current = false;
    }
  };
}

export function Feuille({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={titre} onClick={onFermer} style={css('position:absolute;inset:0;background:rgba(26,26,26,.35);display:flex;align-items:flex-end;z-index:20')}>
      <div className="scroll" onClick={(e) => e.stopPropagation()} style={css('width:100%;max-height:90%;background:#fff;border-radius:18px 18px 0 0;padding:16px 16px 28px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box')}>
        <div style={css('display:flex;justify-content:space-between;align-items:center;flex-shrink:0')}>
          <span style={css('font-size:16px;font-weight:700')}>{titre}</span>
          <button type="button" onClick={onFermer} aria-label="Fermer" style={css('width:40px;height:40px;border:0;background:transparent;cursor:pointer;color:#1A1A1A')}>
            <IconFermer />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Champ({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={css('display:flex;flex-direction:column;gap:4px;flex-shrink:0')}>
      <span style={css('font-size:12px;font-weight:600;color:#5B5750')}>{label}</span>
      {children}
    </label>
  );
}

function Erreur({ texte }: { texte: string }) {
  if (!texte) return null;
  return (
    <div role="alert" style={css('background:#FDECEA;border-radius:12px;padding:10px 12px;font-size:12px;color:#9A1F12;font-weight:600;flex-shrink:0')}>
      {texte}
    </div>
  );
}

const CIVILITE: Record<Genre, string | null> = { F: 'Mme', H: 'M.', E: null };

export function FeuilleClient({ client, peutSupprimer, onFermer, onSupprime }: { client: Client; peutSupprimer: boolean; onFermer: () => void; onSupprime: () => void }) {
  const [nom, setNom] = useState(client.nom);
  const [tel, setTel] = useState(client.telephone ? fmtTelephone(client.telephone) : '');
  const [genre, setGenre] = useState<Genre>(client.genre);
  const [notes, setNotes] = useState(client.notes ?? '');
  const [erreur, setErreur] = useState('');
  const verrou = useVerrou();

  async function enregistrer() {
    if (!nom.trim()) return setErreur('Indiquez le nom du client.');
    const e164 = tel.trim() ? toE164(tel) : null;
    if (tel.trim() && !e164) return setErreur(TEL_INVALIDE);
    await write('client', { ...client, nom: nom.trim(), telephone: e164, genre, civilite: genre === client.genre ? client.civilite : CIVILITE[genre], notes: notes.trim() || null });
    onFermer();
  }
  async function supprimer() {
    const n = (await db.commande.where('client_id').equals(client.id).toArray()).filter((c) => !c.deleted_at).length;
    if (n) return setErreur(`Ce client a ${n} commande${n > 1 ? 's' : ''} : supprimez-${n > 1 ? 'les' : 'la'} d’abord.`);
    if (!window.confirm(`Supprimer la fiche de ${client.nom} et ses mesures ?`)) return;
    for (const j of await db.jeu_mesures.where('client_id').equals(client.id).toArray()) if (!j.deleted_at) await remove('jeu_mesures', j.id);
    await remove('client', client.id);
    onSupprime();
  }
  return (
    <Feuille titre="Modifier le client" onFermer={onFermer}>
      <Champ label="Nom">
        <input value={nom} onChange={(e) => setNom(e.target.value)} style={css(CHAMP)} />
      </Champ>
      <Champ label="Téléphone (WhatsApp)">
        <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" style={css(CHAMP)} />
      </Champ>
      <Champ label="Genre">
        <select value={genre} onChange={(e) => setGenre(e.target.value as Genre)} style={css(CHAMP)}>
          <option value="F">Femme</option>
          <option value="H">Homme</option>
          <option value="E">Enfant</option>
        </select>
      </Champ>
      <Champ label="Notes">
        <input value={notes} onChange={(e) => setNotes(e.target.value)} style={css(CHAMP)} />
      </Champ>
      <Erreur texte={erreur} />
      <button type="button" onClick={() => void verrou(enregistrer)} style={css(PRINCIPAL)}>
        Enregistrer les modifications
      </button>
      {peutSupprimer && (
        <button type="button" onClick={() => void verrou(supprimer)} style={css(DANGER)}>
          Supprimer le client
        </button>
      )}
    </Feuille>
  );
}

/** Description, date, prix ; paiements saisis par erreur ; suppression (patron uniquement). */
export function FeuilleCommande({ commande, paiements, nomClient, rappels, aujourdhui, onFermer, onSupprime }: { commande: Commande; paiements: Paiement[]; nomClient: string; rappels: boolean; aujourdhui: string; onFermer: () => void; onSupprime: () => void }) {
  const [description, setDescription] = useState(commande.description);
  const [date, setDate] = useState(commande.date_remise);
  const [prix, setPrix] = useState(String(commande.prix_total));
  const [erreur, setErreur] = useState('');
  const verrou = useVerrou();
  const p = parseMontant(prix);
  const recus = paiements.filter((x) => x.statut === 'recu');
  const recu = totalRecu(paiements);

  async function enregistrer() {
    if (!description.trim()) return setErreur('Décrivez le modèle.');
    if (!date) return setErreur('Choisissez la date de remise.');
    if (date !== commande.date_remise && date < aujourdhui) return setErreur('La date de remise est déjà passée.');
    if (p <= 0) return setErreur('Indiquez le prix total.');
    if (p < recu) return setErreur(`Le prix ne peut pas être inférieur aux ${fmtF(recu)} déjà reçus.`);
    // Relit la commande : une synchro a pu la modifier pendant la saisie.
    const actuelle = (await db.commande.get(commande.id)) ?? commande;
    const maj = { ...actuelle, description: description.trim(), titre: description.trim() === commande.description ? commande.titre : titreDepuisDescription(description), date_remise: date, prix_total: p };
    await write('commande', maj);
    if (date !== commande.date_remise) {
      await annulerRappels(commande.id);
      if (rappels && commande.statut_index < commande.etapes.length - 1) await planifierRappels(maj, nomClient);
    }
    onFermer();
  }
  async function supprimerPaiement(x: Paiement) {
    if (!window.confirm(`Supprimer « ${libellePaiement(x)} » de ${fmtF(x.montant)} ? La caisse sera corrigée.`)) return;
    await remove('paiement', x.id);
  }
  async function supprimer() {
    if (recus.length) return setErreur('Des paiements sont enregistrés : supprimez-les d’abord.');
    if (!window.confirm(`Supprimer la commande n° ${commande.numero} ?`)) return;
    await annulerRappels(commande.id);
    await remove('commande', commande.id);
    onSupprime();
  }
  return (
    <Feuille titre="Modifier la commande" onFermer={onFermer}>
      <Champ label="Modèle / description">
        <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} style={css('border:1px solid #D9D3C7;border-radius:12px;padding:10px 12px;font:500 15px Inter,sans-serif;color:#1A1A1A;background:#fff;outline:none;resize:none;width:100%;box-sizing:border-box')} />
      </Champ>
      <Champ label="Date de remise">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={css(CHAMP)} />
      </Champ>
      <Champ label="Prix (F)">
        <input value={p ? fmtMontant(p) : prix} onChange={(e) => setPrix(e.target.value.replace(/\D/g, ''))} inputMode="numeric" style={css(CHAMP)} />
      </Champ>
      {recus.length > 0 && <span style={css('font-size:12px;font-weight:600;color:#5B5750')}>Paiements enregistrés</span>}
      {recus.map((x) => (
        <div key={x.id} style={css('display:flex;align-items:center;gap:8px;font-size:13px;flex-shrink:0')}>
          <span style={css('flex:1;color:#5B5750')}>{libellePaiement(x)}</span>
          <b>{fmtF(x.montant)}</b>
          {/* Un paiement mobile money confirmé par l'opérateur ne s'efface pas à la main. */}
          {!x.a_distance && (
            <button type="button" aria-label={`Supprimer le paiement de ${fmtF(x.montant)}`} onClick={() => void verrou(() => supprimerPaiement(x))} style={css('border:0;background:transparent;color:#9A1F12;font:600 12px Inter,sans-serif;cursor:pointer;padding:8px')}>
              Supprimer
            </button>
          )}
        </div>
      ))}
      <Erreur texte={erreur} />
      <button type="button" onClick={() => void verrou(enregistrer)} style={css(PRINCIPAL)}>
        Enregistrer les modifications
      </button>
      <button type="button" onClick={() => void verrou(supprimer)} style={css(DANGER)}>
        Supprimer la commande
      </button>
    </Feuille>
  );
}

export function FeuilleAtelier({ atelier, onFermer }: { atelier: Atelier; onFermer: () => void }) {
  const [nom, setNom] = useState(atelier.nom);
  const [ville, setVille] = useState(atelier.ville);
  const [quartier, setQuartier] = useState(atelier.quartier ?? '');
  const [tel, setTel] = useState(atelier.telephone ? fmtTelephone(atelier.telephone) : '');
  const [erreur, setErreur] = useState('');
  const verrou = useVerrou();
  async function enregistrer() {
    if (nom.trim().length < 2 || ville.trim().length < 2) return setErreur('Indiquez le nom et la ville de l’atelier.');
    const e164 = tel.trim() ? toE164(tel) : null;
    if (tel.trim() && !e164) return setErreur(TEL_INVALIDE);
    await write('atelier', { ...atelier, nom: nom.trim(), ville: ville.trim(), quartier: quartier.trim() || null, telephone: e164 });
    onFermer();
  }
  return (
    <Feuille titre="Modifier l’atelier" onFermer={onFermer}>
      <Champ label="Nom de l’atelier">
        <input value={nom} onChange={(e) => setNom(e.target.value)} style={css(CHAMP)} />
      </Champ>
      <Champ label="Ville">
        <input value={ville} onChange={(e) => setVille(e.target.value)} style={css(CHAMP)} />
      </Champ>
      <Champ label="Quartier">
        <input value={quartier} onChange={(e) => setQuartier(e.target.value)} style={css(CHAMP)} />
      </Champ>
      <Champ label="Téléphone (Mobile Money et WhatsApp)">
        <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" placeholder="6 77 00 11 22" style={css(CHAMP)} />
      </Champ>
      <Erreur texte={erreur} />
      <button type="button" onClick={() => void verrou(enregistrer)} style={css(PRINCIPAL)}>
        Enregistrer les modifications
      </button>
    </Feuille>
  );
}
