// Création d'atelier / connexion. Écran absent du prototype (docs/DECISIONS.md) :
// formulaire minimal dans les styles existants (fond #F5F2EC, champs blancs, bouton vert).
import { useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { css } from '../ui/css';
import { ECRAN } from '../ui/BottomNav';
import { useSession } from '../lib/session';
import { config } from '../lib/config';
import { creerAtelierLocal, demanderDeconnexion, envoyerCode, messageErreur, verifierCode, type InfosAtelier } from '../lib/compte';
import { chargerDemo } from '../demo/seed';

const CHAMP = 'height:48px;border:1px solid #D9D3C7;border-radius:12px;padding:0 12px;font:500 15px Inter,sans-serif;color:#1A1A1A;background:#fff;outline:none;width:100%;box-sizing:border-box';
const BOUTON = 'height:50px;border-radius:12px;border:0;background:#155E4A;color:#fff;font:700 15px Inter,sans-serif;cursor:pointer;width:100%';
const LIEN = 'border:0;background:transparent;color:#155E4A;font:600 13px Inter,sans-serif;cursor:pointer;padding:8px';

function Champ({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label style={css('display:flex;flex-direction:column;gap:6px')}>
      <span style={css('font-size:12px;font-weight:600;color:#5B5750')}>{label}</span>
      {children}
    </label>
  );
}

export function Compte() {
  const { session, pret, engine, atelier } = useSession();
  const invitation = new URLSearchParams(location.search).get('invitation');
  const [mode, setMode] = useState<'creer' | 'rejoindre'>(invitation ? 'rejoindre' : 'creer');
  const [infos, setInfos] = useState<InfosAtelier>({ nom: '', ville: 'Yaoundé', telephone: '', patron: '' });
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeEnvoye, setCodeEnvoye] = useState(false);
  const [erreur, setErreur] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const distant = config.syncMode === 'supabase';

  // Le moteur de synchro est créé au démarrage avec la session : on recharge l'application.
  const entrer = () => location.assign('/');

  if (pret && session && !invitation) return <Navigate to="/" replace />;
  if (pret && session) {
    return (
      <div style={css(ECRAN)}>
        <div style={css('padding:64px 20px 24px;display:flex;flex-direction:column;gap:14px')}>
          <h1 style={css('margin:0;font-size:24px;font-weight:700')}>Rejoindre un atelier</h1>
          <div style={css('font-size:14px;line-height:1.5;color:#5B5750')}>
            Ce téléphone utilise déjà {session.demo ? 'l’atelier de démonstration' : `« ${atelier?.nom ?? 'un atelier'} »`}. Quittez-le pour accepter l’invitation.
          </div>
          <button onClick={() => void demanderDeconnexion(session, engine, `/compte?invitation=${encodeURIComponent(invitation!)}`)} style={css(BOUTON)}>
            {session.demo ? 'Quitter la démonstration et rejoindre' : 'Se déconnecter et rejoindre'}
          </button>
          <button onClick={entrer} style={css(LIEN)}>
            Rester dans cet atelier
          </button>
        </div>
      </div>
    );
  }

  async function agir(f: () => Promise<unknown>, apres?: () => void) {
    setErreur('');
    setEnvoi(true);
    try {
      await f();
      apres?.();
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setEnvoi(false);
    }
  }
  const infosOk = infos.nom.trim().length > 1 && infos.ville.trim().length > 1;

  return (
    <div style={css(ECRAN)}>
      <div className="scroll" style={css('flex:1;overflow:auto;padding:64px 20px 24px;display:flex;flex-direction:column;gap:14px')}>
        <div style={css('width:56px;height:56px;border-radius:16px;background:#155E4A;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:20px')}>A</div>
        <h1 style={css('margin:0;font-size:24px;font-weight:700')}>{mode === 'creer' ? 'Créer mon atelier' : invitation ? 'Rejoindre un atelier' : 'Se connecter'}</h1>

        {mode === 'creer' && (
          <>
            <Champ label="Nom de l’atelier">
              <input value={infos.nom} onChange={(e) => setInfos({ ...infos, nom: e.target.value })} placeholder="Atelier Ngono" style={css(CHAMP)} />
            </Champ>
            <Champ label="Votre nom">
              <input value={infos.patron} onChange={(e) => setInfos({ ...infos, patron: e.target.value })} style={css(CHAMP)} />
            </Champ>
            <Champ label="Ville">
              <input value={infos.ville} onChange={(e) => setInfos({ ...infos, ville: e.target.value })} style={css(CHAMP)} />
            </Champ>
            <Champ label="Téléphone (WhatsApp)">
              <input value={infos.telephone} onChange={(e) => setInfos({ ...infos, telephone: e.target.value })} inputMode="tel" placeholder="6 77 00 11 22" style={css(CHAMP)} />
            </Champ>
          </>
        )}

        {distant && (
          <>
            <Champ label="E-mail">
              <input value={email} onChange={(e) => setEmail(e.target.value.trim())} type="email" inputMode="email" autoComplete="email" style={css(CHAMP)} />
            </Champ>
            {codeEnvoye && (
              <Champ label="Code reçu par e-mail">
                <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} inputMode="numeric" autoComplete="one-time-code" maxLength={8} style={css(CHAMP)} />
              </Champ>
            )}
          </>
        )}

        {erreur && (
          <div role="alert" style={css('font-size:13px;color:#9A1F12')}>
            {erreur}
          </div>
        )}

        {!distant ? (
          <button disabled={!infosOk || envoi} onClick={() => void agir(() => creerAtelierLocal(infos), entrer)} style={css(BOUTON)}>
            Créer mon atelier
          </button>
        ) : !codeEnvoye ? (
          <button disabled={!email.includes('@') || (mode === 'creer' && !infosOk) || envoi} onClick={() => void agir(() => envoyerCode(email), () => setCodeEnvoye(true))} style={css(BOUTON)}>
            Recevoir un code
          </button>
        ) : (
          <button
            disabled={code.length < 6 || envoi}
            onClick={() => void agir(() => verifierCode(email, code, mode === 'creer' ? { creer: infos } : invitation ? { invitation } : { existant: true }), entrer)}
            style={css(BOUTON)}
          >
            Valider le code
          </button>
        )}

        <div style={css('display:flex;flex-direction:column;align-items:center;gap:2px')}>
          {distant && !invitation && (
            <button onClick={() => setMode(mode === 'creer' ? 'rejoindre' : 'creer')} style={css(LIEN)}>
              {mode === 'creer' ? 'J’ai déjà un compte' : 'Créer un nouvel atelier'}
            </button>
          )}
          <button onClick={() => void agir(() => chargerDemo({ enAttente: 0 }), entrer)} style={css(LIEN)}>
            Essayer avec l’atelier de démonstration
          </button>
        </div>
      </div>
    </div>
  );
}
