// Création / connexion de compte.
// - mock / off : atelier créé localement puis synchronisé (serveur mock) — aucun secret requis.
// - supabase : OTP e-mail (Supabase Auth), puis RPC creer_atelier / rejoindre_atelier.
import { initiales, normaliser, toE164, type Atelier, type EtapesAtelier, type Utilisateur } from '@atelier/core';
import { ETAPES_DEFAUT } from '@atelier/core';
import { db, setMeta } from '../db/db';
import { nouvelle, uuid, write } from '../db/repo';
import { config } from './config';
import type { Session } from './session';

export function slugDepuisNom(nom: string): string {
  const s = normaliser(nom).replace(/[^a-z0-9]+/g, '-').replace(/^atelier-/, '').replace(/^-+|-+$/g, '');
  return s || 'atelier';
}

export interface InfosAtelier {
  nom: string;
  ville: string;
  telephone: string;
  patron: string;
}

/** Mode local/mock : crée l'atelier, le patron et les étapes par défaut, puis ouvre la session. */
export async function creerAtelierLocal(i: InfosAtelier): Promise<Session> {
  const id = uuid();
  const atelier: Atelier = {
    ...nouvelle(id, {
      nom: i.nom.trim(),
      logo_url: null,
      ville: i.ville.trim(),
      quartier: null,
      telephone: toE164(i.telephone),
      devise: 'XAF' as const,
      palier: 'gratuit' as const,
      date_expiration: null,
      slug_public: `${slugDepuisNom(i.nom)}-${id.slice(0, 4)}`,
    }),
    id,
  };
  const patron: Utilisateur = nouvelle(id, {
    nom: i.patron.trim() || 'Patron',
    telephone: toE164(i.telephone),
    role: 'patron' as const,
    fonction: 'Patron',
    initiales: initiales(i.patron.trim() || 'Patron'),
    couleur_avatar: '#155E4A',
    auth_user_id: null,
  });
  const etapes: EtapesAtelier = nouvelle(id, { etapes: [...ETAPES_DEFAUT] });
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
  await write('atelier', atelier);
  await write('utilisateur', patron);
  await write('etapes_atelier', etapes);
  const s: Session = { atelier_id: id, utilisateur_id: patron.id };
  await setMeta('session', s);
  return s;
}

export async function envoyerCode(email: string) {
  const { getSupabase } = await import('./supabase');
  const sb = await getSupabase();
  const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}

/** Vérifie le code reçu par e-mail puis rattache le compte à un atelier (créé ou rejoint). */
export async function verifierCode(email: string, code: string, cible: { creer: InfosAtelier } | { invitation: string } | { existant: true }): Promise<Session> {
  const { getSupabase } = await import('./supabase');
  const sb = await getSupabase();
  const { data, error } = await sb.auth.verifyOtp({ email, token: code, type: 'email' });
  if (error || !data.user) throw error ?? new Error('code invalide');
  // Compte déjà rattaché (nouvel appareil) : on rouvre son atelier, sans invitation.
  if ('existant' in cible) {
    const u = await sb.from('utilisateur').select('id, atelier_id').eq('auth_user_id', data.user.id).is('deleted_at', null).maybeSingle();
    if (u.error) throw u.error;
    if (!u.data) throw new Error('Aucun atelier n’est lié à cet e-mail. Créez un atelier ou ouvrez votre lien d’invitation.');
    const s: Session = { atelier_id: u.data.atelier_id as string, utilisateur_id: u.data.id as string };
    await setMeta('session', s);
    return s;
  }
  const r =
    'creer' in cible
      ? await sb.rpc('creer_atelier', { p_nom: cible.creer.nom, p_ville: cible.creer.ville, p_nom_patron: cible.creer.patron })
      : await sb.rpc('rejoindre_atelier', { p_invitation: cible.invitation });
  if (r.error) throw r.error;
  const atelierId = (r.data as { atelier_id: string }).atelier_id;
  // Nouveau jeton : le hook y ajoute le claim atelier_id.
  await sb.auth.refreshSession();
  const u = await sb.from('utilisateur').select('id').eq('auth_user_id', data.user.id).single();
  if (u.error) throw u.error;
  const s: Session = { atelier_id: atelierId, utilisateur_id: (u.data as { id: string }).id };
  await setMeta('session', s);
  return s;
}

export async function deconnecter() {
  if (config.syncMode === 'supabase') {
    const { getSupabase } = await import('./supabase');
    await (await getSupabase()).auth.signOut().catch(() => undefined);
  }
  await setMeta('session', null);
}
