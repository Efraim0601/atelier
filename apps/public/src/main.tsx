// Page publique de paiement du solde (ouverte depuis WhatsApp, sans compte).
// Source : design/prototype/PaiementClient.dc.html — URL : /p/:slug/:numero?t=<jeton>
import { StrictMode, useEffect, useState, type CSSProperties } from 'react';
import { createRoot } from 'react-dom/client';
import { descriptionCarte, fmtF, fmtTelephone, initiales, toE164 } from '@atelier/core';
import { chargerVue, payer, statut, type VuePublique } from './api';
import './global.css';

const cache = new Map<string, CSSProperties>();
/** Style inline du prototype → objet React (valeurs recopiées telles quelles). */
function css(s: string): CSSProperties {
  const hit = cache.get(s);
  if (hit) return hit;
  const o: Record<string, string> = {};
  for (const d of s.split(';')) {
    const i = d.indexOf(':');
    if (i > 0) o[d.slice(0, i).trim().replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = d.slice(i + 1).trim();
  }
  cache.set(s, o as CSSProperties);
  return o as CSSProperties;
}

type Moyen = 'om' | 'momo';
const MOYENS: [Moyen, string, string][] = [
  ['om', 'Orange Money', '#F28C1E'],
  ['momo', 'MTN MoMo', '#F5C400'],
];
const LIBELLE_MOYEN: Record<string, string> = { om: 'Orange Money', momo: 'MTN MoMo' };

function lireUrl() {
  const m = location.pathname.match(/^\/p\/([^/]+)\/([^/]+)\/?$/);
  return { slug: m ? decodeURIComponent(m[1]!) : '', numero: m ? decodeURIComponent(m[2]!) : '', t: new URLSearchParams(location.search).get('t') ?? '' };
}

/** « Votre robe vous attend » / « Vos chemises vous attendent ». */
function phraseAttente(titre: string, lieu: string) {
  const mot = (titre.split(/\s+/)[0] ?? '').toLowerCase();
  const pluriel = /[sx]$/.test(mot);
  return `${pluriel ? 'Vos' : 'Votre'} ${mot || 'commande'} vous ${pluriel ? 'attendent' : 'attend'} à ${lieu}.`;
}

function App() {
  const { slug, numero, t } = lireUrl();
  const [vue, setVue] = useState<VuePublique | null>(null);
  const [erreur, setErreur] = useState('');
  const [moyen, setMoyen] = useState<Moyen>('om');
  const [tel, setTel] = useState('');
  const [ref, setRef] = useState<string | null>(null);
  const [etat, setEtat] = useState<'saisie' | 'attente' | 'paye' | 'echec'>('saisie');
  const [paye, setPaye] = useState<{ montant: number; moyen: string; ref: string } | null>(null);

  useEffect(() => {
    chargerVue(slug, numero, t)
      .then((v) => {
        setVue(v);
        setTel(v.client.telephone ? fmtTelephone(v.client.telephone) : '');
        if (v.lien.statut === 'paye' && v.dernier_paiement) {
          setPaye(v.dernier_paiement);
          setEtat('paye');
        }
      })
      .catch(() => setErreur('Ce lien de paiement n’est pas valide. Demandez un nouveau lien à l’atelier.'));
  }, [slug, numero, t]);

  // Attente de la confirmation opérateur (webhook → réconciliation côté serveur).
  useEffect(() => {
    if (etat !== 'attente' || !ref) return;
    let n = 0;
    const id = setInterval(async () => {
      n++;
      const s = await statut(ref).catch(() => null);
      if (s?.status === 'recu') {
        clearInterval(id);
        const v = await chargerVue(slug, numero, t).catch(() => null);
        if (v) setVue(v);
        setPaye({ montant: vue?.commande.solde ?? 0, moyen, ref });
        setEtat('paye');
      } else if (s?.status === 'echoue' || n > 100) {
        clearInterval(id);
        setEtat('echec');
      }
    }, 1500);
    return () => clearInterval(id);
  }, [etat, ref, slug, numero, t, moyen, vue?.commande.solde]);

  async function lancer() {
    if (!vue) return;
    const e164 = toE164(tel);
    if (!e164 || e164.replace(/\D/g, '').length < 12) {
      setErreur('Numéro invalide : 9 chiffres, par ex. 6 77 12 34 56.');
      return;
    }
    setErreur('');
    try {
      const r = await payer({ slug, numero, t, telephone: e164, moyen });
      setRef(r.ref);
      setEtat('attente');
    } catch (e) {
      setErreur(e instanceof Error && /expir/.test(e.message) ? 'Ce lien a expiré. Demandez un nouveau lien à l’atelier.' : 'Le paiement n’a pas pu être lancé. Réessayez.');
    }
  }

  const a = vue?.atelier;
  const c = vue?.commande;
  const pret = c ? c.etapes[c.statut_index] === 'Prête' || c.statut_index >= c.etapes.length - 1 : false;
  const lieu = a ? a.quartier ?? a.ville : '';

  return (
    <div style={css('width:100%;min-height:100dvh;box-sizing:border-box;background:#fff;color:#1A1A1A;display:flex;flex-direction:column;overflow:hidden;max-width:480px;margin:0 auto')}>
      <div style={css('padding:14px 16px;background:#F5F2EC;border-bottom:1px solid #E6E1D6;display:flex;align-items:center;gap:10px;font-size:12px;color:#5B5750')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0B6B3F" strokeWidth="2" aria-hidden="true">
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
        <span style={css('flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis')}>{location.host + location.pathname}</span>
        <span style={css('font-size:11px;font-weight:600')}>ouvert depuis WhatsApp</span>
      </div>

      <main style={css('flex:1;overflow:hidden;padding:24px 20px 0;display:flex;flex-direction:column;gap:18px')}>
        {a && (
          <div style={css('display:flex;align-items:center;gap:12px')}>
            <div style={css('width:48px;height:48px;border-radius:14px;background:#155E4A;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:16px')}>{initiales(a.nom)}</div>
            <div style={css('display:flex;flex-direction:column;gap:2px')}>
              <h1 style={css('margin:0;font-size:17px;font-weight:700')}>{a.nom}</h1>
              <div style={css('font-size:12px;color:#5B5750')}>{[a.ville, a.quartier, a.telephone ? fmtTelephone(a.telephone) : null].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
        )}

        {!vue && erreur && (
          <div role="alert" style={css('background:#FDECEA;border-radius:16px;padding:16px;font-size:14px;color:#9A1F12;line-height:1.5')}>
            {erreur}
          </div>
        )}

        {c && etat !== 'paye' && (
          <div style={css('display:flex;flex-direction:column;gap:18px')}>
            <div style={css('background:#F5F2EC;border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:12px')}>
              <div style={css('display:flex;justify-content:space-between;align-items:flex-start')}>
                <div style={css('display:flex;flex-direction:column;gap:2px')}>
                  <div style={css('font-size:14px;font-weight:700')}>{descriptionCarte(c.description)}</div>
                  <div style={css('font-size:12px;color:#5B5750')}>
                    Commande n° {c.numero}
                    {vue.client.nom_court ? ` · ${vue.client.nom_court}` : ''}
                  </div>
                </div>
                <span style={css(`font-size:11px;font-weight:700;padding:4px 8px;border-radius:999px;background:${pret ? '#E3F5EB' : '#E6EEF8'};color:${pret ? '#0B6B3F' : '#1B4F8F'}`)}>{c.etapes[c.statut_index]}</span>
              </div>
              <div style={css('display:flex;gap:4px')} role="img" aria-label={`Étape ${c.statut_index + 1} sur ${c.etapes.length}`}>
                {c.etapes.map((e, i) => (
                  <div key={e + i} style={css(`flex:1;height:5px;border-radius:3px;background:${i <= c.statut_index ? '#155E4A' : '#D9D3C7'}`)} />
                ))}
              </div>
              <div style={css('display:flex;flex-direction:column;gap:5px;font-size:13px')}>
                <div style={css('display:flex;justify-content:space-between')}>
                  <span style={css('color:#5B5750')}>Prix total</span>
                  <span>{fmtF(c.prix_total)}</span>
                </div>
                <div style={css('display:flex;justify-content:space-between')}>
                  <span style={css('color:#5B5750')}>Déjà payé</span>
                  <span>{fmtF(c.deja_paye)}</span>
                </div>
                <div style={css('height:1px;background:#E6E1D6')} />
                <div style={css('display:flex;justify-content:space-between;align-items:center')}>
                  <span style={css('font-weight:700')}>Solde à régler</span>
                  <span style={css('font-size:24px;font-weight:700')}>{fmtF(c.solde)}</span>
                </div>
              </div>
            </div>

            {c.solde > 0 && vue.lien.statut === 'actif' ? (
              <>
                <div role="radiogroup" aria-labelledby="payer-avec" style={css('display:flex;flex-direction:column;gap:8px')}>
                  <span id="payer-avec" style={css('font-size:12px;font-weight:600;color:#5B5750')}>
                    Payer avec
                  </span>
                  <div style={css('display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:8px')}>
                    {MOYENS.map(([id, label, dot]) => (
                      <button key={id} role="radio" aria-checked={moyen === id} disabled={etat === 'attente'} onClick={() => setMoyen(id)} style={css(`height:58px;border-radius:14px;border:2px solid ${moyen === id ? '#155E4A' : '#E6E1D6'};background:${moyen === id ? '#E3F0EA' : '#fff'};display:flex;align-items:center;justify-content:center;gap:10px;font:700 14px Inter,sans-serif;color:#1A1A1A;cursor:pointer`)}>
                        <span style={css(`width:22px;height:22px;border-radius:6px;background:${dot}`)} />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <label style={css('display:flex;flex-direction:column;gap:4px')}>
                  <span style={css('font-size:12px;font-weight:600;color:#5B5750')}>Numéro {LIBELLE_MOYEN[moyen]}</span>
                  <input value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" autoComplete="tel" disabled={etat === 'attente'} style={css('height:52px;border:1px solid #D9D3C7;border-radius:12px;padding:0 14px;font:700 18px Inter,sans-serif;color:#1A1A1A;outline:none;background:#fff;box-sizing:border-box')} />
                </label>

                <button onClick={() => void lancer()} disabled={etat === 'attente'} style={css('height:56px;border-radius:14px;border:0;background:#D9822B;color:#fff;font:700 16px Inter,sans-serif;cursor:pointer')}>
                  {etat === 'attente' ? 'En attente de confirmation…' : `Payer ${fmtF(c.solde)}`}
                </button>
                <div role="status" aria-live="polite" style={css(`font-size:11px;color:${erreur || etat === 'echec' ? '#9A1F12' : '#5B5750'};text-align:center;line-height:1.5`)}>
                  {erreur || (etat === 'echec' ? 'Le paiement n’a pas abouti. Vous pouvez réessayer.' : etat === 'attente' ? 'Validez la demande reçue sur votre téléphone (code secret mobile money).' : 'Vous recevrez une demande de confirmation sur votre téléphone. Paiement sécurisé via l’agrégateur mobile money de l’atelier.')}
                </div>
              </>
            ) : (
              <div style={css('font-size:13px;color:#5B5750;line-height:1.5;text-align:center')}>{c.solde <= 0 ? 'Cette commande est déjà soldée. Merci !' : 'Ce lien a expiré. Demandez un nouveau lien à l’atelier.'}</div>
            )}
          </div>
        )}

        {c && etat === 'paye' && paye && (
          <div style={css('display:flex;flex-direction:column;align-items:center;gap:16px;padding-top:12px;text-align:center')}>
            <div style={css('width:84px;height:84px;border-radius:50%;background:#E3F5EB;display:flex;align-items:center;justify-content:center')}>
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#0B6B3F" strokeWidth="2.5" aria-hidden="true">
                <path d="m5 12 5 5L20 7" />
              </svg>
            </div>
            <div style={css('display:flex;flex-direction:column;gap:6px')}>
              <div role="status" style={css('font-size:22px;font-weight:700')}>
                Paiement reçu
              </div>
              <div style={css('font-size:14px;color:#5B5750')}>
                {fmtF(paye.montant)} via {LIBELLE_MOYEN[paye.moyen] ?? 'mobile money'} · réf. {paye.ref}
              </div>
            </div>
            <div style={css('width:100%;background:#F5F2EC;border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:6px;font-size:13px;text-align:left;box-sizing:border-box')}>
              <div style={css('display:flex;justify-content:space-between')}>
                <span style={css('color:#5B5750')}>Commande</span>
                <span>
                  {c.titre} · {c.numero}
                </span>
              </div>
              <div style={css('display:flex;justify-content:space-between')}>
                <span style={css('color:#5B5750')}>Total payé</span>
                <span style={css('font-weight:700')}>
                  {fmtF(c.deja_paye)} / {fmtF(c.prix_total)}
                </span>
              </div>
              <div style={css('display:flex;justify-content:space-between')}>
                <span style={css('color:#5B5750')}>Reste</span>
                <span style={css(`font-weight:700;color:${c.solde <= 0 ? '#0B6B3F' : '#B4551F'}`)}>{c.solde <= 0 ? '0 F — soldée' : fmtF(c.solde)}</span>
              </div>
            </div>
            <div style={css('font-size:13px;color:#5B5750;line-height:1.5')}>
              L’atelier a été notifié automatiquement.{pret && lieu ? ` ${phraseAttente(c.titre, lieu)}` : ''}
            </div>
            {a?.telephone && (
              <a href={`https://wa.me/${a.telephone.replace(/\D/g, '')}`} style={css('height:50px;width:100%;border-radius:14px;border:1.5px solid #D9D3C7;color:#1A1A1A;font:600 14px Inter,sans-serif;display:flex;align-items:center;justify-content:center;box-sizing:border-box')}>
                Écrire à l’atelier sur WhatsApp
              </a>
            )}
          </div>
        )}
      </main>

      <div style={css('padding:14px 20px 28px;font-size:11px;color:#8A857B;text-align:center')}>Lien sécurisé · aucun compte à créer · L’OS de l’atelier</div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
