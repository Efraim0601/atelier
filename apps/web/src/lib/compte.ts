// Création / connexion de compte.
// - mock / off : atelier créé localement puis synchronisé (serveur mock) — aucun secret requis.
// - supabase : OTP e-mail (Supabase Auth), puis RPC creer_atelier / rejoindre_atelier.
import { initiales, normaliser, toE164, type Atelier, type EtapesAtelier, type Utilisateur } from '@atelier/core';
import { ETAPES_DEFAUT } from '@atelier/core';
import { db, setMeta } from '../db/db';
import { nouvelle, uuid, write } from '../db/repo';
import { config } from './config';
import type { Session } from './session';
import type { SyncEngine } from '../sync/engine';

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
    await viderAppareil();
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
  // Atelier tout juste créé (slug renvoyé) : la RPC ne connaît pas le téléphone, on l'ajoute ici.
  const telephone = 'creer' in cible && (r.data as { slug_public?: string }).slug_public ? toE164(cible.creer.telephone) : null;
  if (telephone) await sb.from('atelier').update({ telephone }).eq('id', atelierId);
  const s: Session = { atelier_id: atelierId, utilisateur_id: (u.data as { id: string }).id };
  await viderAppareil();
  await setMeta('session', s);
  return s;
}

/** Vide la base de l'appareil (données, file de synchro, médias, session). */
async function viderAppareil() {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
}

/** Éléments qui n'existent encore que sur cet appareil. */
async function nonSauvegardes(): Promise<number> {
  return (await db.outbox.count()) + (await db.blobs.where('uploaded').equals(0).count());
}

/**
 * Déconnexion (ou sortie de la démonstration) après confirmation : synchronise d'abord, prévient s'il reste
 * des éléments non sauvegardés, puis efface l'appareil. Renvoie false si l'utilisateur renonce.
 */
export async function demanderDeconnexion(session: Session, engine: SyncEngine, suite = '/compte'): Promise<boolean> {
  if (session.demo) {
    if (!window.confirm('Quitter la démonstration ? Les données d’exemple seront effacées de ce téléphone.')) return false;
  } else if (config.syncMode === 'supabase') {
    await engine.synchroniser();
    const n = await nonSauvegardes();
    const question = n
      ? `Attention : ${n} élément${n > 1 ? 's ne sont pas sauvegardés' : ' n’est pas sauvegardé'} et ${n > 1 ? 'seront perdus' : 'sera perdu'}. Se déconnecter quand même ?`
      : 'Se déconnecter ? Vos données sont sauvegardées : vous les retrouverez avec votre e-mail.';
    if (!window.confirm(question)) return false;
  } else if (!window.confirm('Cet atelier n’existe que sur ce téléphone : ses données seront définitivement effacées. Continuer ?')) {
    return false;
  }
  engine.arreter();
  if (config.syncMode === 'supabase' && !session.demo) {
    const { getSupabase } = await import('./supabase');
    // « local » : les autres appareils restent connectés.
    await (await getSupabase()).auth.signOut({ scope: 'local' }).catch(() => undefined);
  }
  await viderAppareil();
  location.assign(suite);
  return true;
}

/** Erreur de connexion en français. */
export function messageErreur(e: unknown): string {
  const m = e instanceof Error ? e.message : ((e as { message?: string } | null)?.message ?? '');
  if (/failed to fetch|networkerror|load failed|fetch/i.test(m)) return 'Serveur injoignable. Vérifiez votre connexion, puis réessayez.';
  if (/rate limit|security purposes|too many/i.test(m)) return 'Trop de demandes. Patientez quelques minutes, puis réessayez.';
  if (/expired|invalid.*(token|otp)|otp/i.test(m)) return 'Code incorrect ou expiré. Demandez un nouveau code.';
  if (/email.*invalid|invalid.*email|validate email/i.test(m)) return 'Adresse e-mail invalide.';
  if (/invitation invalide/i.test(m)) return 'Cette invitation n’est plus valable. Demandez-en une nouvelle au patron.';
  return /aucun atelier/i.test(m) ? m : 'Une erreur est survenue. Réessayez dans un moment.';
}
