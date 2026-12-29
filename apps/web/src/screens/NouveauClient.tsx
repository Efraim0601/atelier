// Nouveau client — écran non prototypé, construit avec les composants de NouvelleCommande.dc.html.
// Formulaire minimal en un écran (nom, téléphone, genre, notes) puis ouverture directe de la fiche mesures.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { champsGabarit, toE164, toISODate, type Client, type Genre, type JeuMesures } from '@atelier/core';
import { db } from '../db/db';
import { horloge, nouvelle, write } from '../db/repo';
import { css } from '../ui/css';
import { ECRAN } from '../ui/BottomNav';
import { avatars } from '../ui/tokens';
import { IconCoche, IconFermer } from '../ui/icons';
import { useSession } from '../lib/session';
import { useVerrou } from './Feuilles';

const CIVILITE: Record<Genre, string | null> = { F: 'Mme', H: 'M.', E: null };
const TITRE: Record<Genre, string> = { F: 'Mesures', H: 'Mesures', E: 'Mesures' };

export function NouveauClient() {
  const { session } = useSession();
  const nav = useNavigate();
  const [nom, setNom] = useState('');
  const [tel, setTel] = useState('');
  const [genre, setGenre] = useState<Genre>('F');
  const [notes, setNotes] = useState('');
  const [parent, setParent] = useState('');
  const verrou = useVerrou();
  const [erreur, setErreur] = useState('');
  const clients = useLiveQuery(() => db.client.toArray(), []) ?? [];

  async function creer() {
    if (!session) return;
    if (!nom.trim()) return setErreur('Indiquez le nom du client.');
    const e164 = tel.trim() ? toE164(tel) : null;
    if (tel.trim() && !e164) return setErreur('Numéro invalide (9 chiffres, ex. 6 77 12 34 56).');
    const c: Client = nouvelle(session.atelier_id, {
      nom: nom.trim(),
      civilite: CIVILITE[genre],
      telephone: e164,
      genre,
      notes: notes.trim() || null,
      couleur_avatar: avatars[clients.length % avatars.length]!,
      parent_id: genre === 'E' && parent ? parent : null,
    });
    await write('client', c);
    const jeu: JeuMesures = nouvelle(session.atelier_id, {
      client_id: c.id,
      gabarit: genre,
      titre: TITRE[genre],
      champs: champsGabarit(genre),
      note_vocale_url: null,
      note_vocale_duree_s: null,
      note_vocale_legende: null,
      date: toISODate(horloge.now()),
    });
    await write('jeu_mesures', jeu);
    nav(`/clients/${c.id}`, { replace: true });
  }

  const champ = 'display:flex;flex-direction:column;gap:4px';
  const libelle = 'font-size:12px;font-weight:600;color:#5B5750';
  const input = 'height:48px;border:1px solid #D9D3C7;border-radius:12px;padding:0 12px;font:500 15px Inter,sans-serif;color:#1A1A1A;background:#fff;outline:none;box-sizing:border-box;width:100%';

  return (
    <div style={css(ECRAN)}>
      <div style={css('padding:50px 16px 12px;background:#fff;border-bottom:1px solid #E6E1D6;display:flex;align-items:center;gap:10px')}>
        <Link to="/clients" aria-label="Annuler" style={css('width:40px;height:40px;border-radius:12px;display:flex;align-items:center;justify-content:center;color:#1A1A1A')}>
          <IconFermer />
        </Link>
        <h1 style={css('margin:0;font-size:18px;font-weight:700;flex:1')}>Nouveau client</h1>
      </div>

      <form
        id="nouveau-client"
        className="scroll"
        onSubmit={(e) => {
          e.preventDefault();
          void verrou(creer);
        }}
        style={css('flex:1;overflow-y:auto;padding:14px 16px 0;display:flex;flex-direction:column;gap:12px')}
      >
        <label style={css(champ)}>
          <span style={css(libelle)}>Nom</span>
          <input autoFocus value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Abena Clarisse" autoComplete="off" style={css(input)} />
        </label>
        <label style={css(champ)}>
          <span style={css(libelle)}>Téléphone (WhatsApp)</span>
          <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" placeholder="6 77 12 34 56" style={css(input)} />
        </label>
        <div style={css(champ)}>
          <span style={css(libelle)} id="genre-l">Genre</span>
          <div role="group" aria-labelledby="genre-l" style={css('display:flex;gap:6px;background:#F5F2EC;border-radius:12px;padding:4px;border:1px solid #E6E1D6')}>
            {(
              [
                ['F', 'Femme'],
                ['H', 'Homme'],
                ['E', 'Enfant'],
              ] as [Genre, string][]
            ).map(([g, l]) => (
              <button
                key={g}
                type="button"
                aria-pressed={genre === g}
                onClick={() => setGenre(g)}
                style={css(`flex:1;border:0;border-radius:9px;background:${genre === g ? '#fff' : 'transparent'};color:${genre === g ? '#155E4A' : '#5B5750'};font:600 13px Inter,sans-serif;height:38px;cursor:pointer`)}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        {genre === 'E' && (
          <label style={css(champ)}>
            <span style={css(libelle)}>Rattaché à (parent)</span>
            <select value={parent} onChange={(e) => setParent(e.target.value)} style={css(input)}>
              <option value="">—</option>
              {clients
                .filter((c) => !c.deleted_at && c.genre !== 'E')
                .sort((a, b) => a.nom.localeCompare(b.nom))
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nom}
                  </option>
                ))}
            </select>
          </label>
        )}
        <label style={css(champ)}>
          <span style={css(libelle)}>Notes</span>
          <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex. préfère les manches longues" style={css('border:1px solid #D9D3C7;border-radius:12px;padding:10px 12px;font:500 15px Inter,sans-serif;color:#1A1A1A;background:#fff;resize:none;outline:none')} />
        </label>
        {erreur && (
          <div role="alert" style={css('background:#FDECEA;border-radius:12px;padding:10px 12px;font-size:12px;color:#9A1F12;font-weight:600')}>
            {erreur}
          </div>
        )}
      </form>

      <div style={css('padding:12px 16px 28px;background:#fff;border-top:1px solid #E6E1D6;display:flex;flex-direction:column;gap:8px')}>
        <button type="submit" form="nouveau-client" style={css('height:54px;border-radius:14px;border:0;background:#D9822B;color:#fff;font:700 16px Inter,sans-serif;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer')}>
          Créer et prendre les mesures
          <IconCoche />
        </button>
        <div style={css('font-size:11px;color:#5B5750;text-align:center')}>Enregistré sur le téléphone, même sans réseau</div>
      </div>
    </div>
  );
}
