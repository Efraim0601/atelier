// Alertes d'échéance J-2 / J-1 / jour J, y compris hors ligne.
// - APK (Capacitor) : notifications locales natives planifiées à l'avance (alarmes Android).
// - PWA : planning stocké dans IndexedDB ; vérifié au démarrage, chaque minute app ouverte,
//   et par le Service Worker (periodicsync) ; affiché via registration.showNotification.
import { rappelsEcheance, type Commande } from '@atelier/core';
import { getMeta, setMeta } from '../db/db';
import { horloge } from '../db/repo';

export interface Rappel {
  id: string;
  commande_id: string;
  quand: string;
  libelle: 'J-2' | 'J-1' | 'J';
  titre: string;
  corps: string;
  fait: boolean;
}

function texte(libelle: Rappel['libelle'], c: Pick<Commande, 'titre' | 'numero'>, client: string) {
  const quand = libelle === 'J' ? 'aujourd’hui' : libelle === 'J-1' ? 'demain' : 'dans 2 jours';
  return { titre: `Remise ${quand} · ${c.titre}`, corps: `${client} — commande n° ${c.numero}` };
}

/** Planifie (ou replanifie) les 3 rappels d'une commande. */
export async function planifierRappels(c: Pick<Commande, 'id' | 'titre' | 'numero' | 'date_remise'>, client: string) {
  const tous = (await getMeta<Rappel[]>('rappels', [])).filter((r) => r.commande_id !== c.id);
  const nouveaux: Rappel[] = rappelsEcheance(c.date_remise, horloge.now()).map(({ quand, libelle }) => ({
    id: `${c.id}:${libelle}`,
    commande_id: c.id,
    quand: quand.toISOString(),
    libelle,
    ...texte(libelle, c, client),
    fait: false,
  }));
  await setMeta('rappels', [...tous, ...nouveaux]);
  await planifierNatif(nouveaux);
  return nouveaux;
}

export async function annulerRappels(commandeId: string) {
  await setMeta(
    'rappels',
    (await getMeta<Rappel[]>('rappels', [])).filter((r) => r.commande_id !== commandeId),
  );
}

export type Afficheur = (titre: string, corps: string, tag: string) => Promise<void> | void;

/** Déclenche une seule fois chaque rappel échu. Renvoie ceux affichés. */
export async function verifierRappels(afficher: Afficheur, maintenant = horloge.now(), actif = true): Promise<Rappel[]> {
  const tous = await getMeta<Rappel[]>('rappels', []);
  const dus = tous.filter((r) => !r.fait && new Date(r.quand) <= maintenant);
  if (!dus.length) return [];
  if (actif) for (const r of dus) await afficher(r.titre, r.corps, r.id);
  const ids = new Set(dus.map((r) => r.id));
  await setMeta(
    'rappels',
    tous.map((r) => (ids.has(r.id) ? { ...r, fait: true } : r)),
  );
  return actif ? dus : [];
}

/** Afficheur par défaut : Service Worker si disponible, sinon API Notification. */
export const afficherNotification: Afficheur = async (titre, corps, tag) => {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) await reg.showNotification(titre, { body: corps, tag, icon: '/icon-192.png', badge: '/icon-192.png' });
  else new Notification(titre, { body: corps, tag });
};

export async function demanderPermission() {
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission();
}

/** Dans l'APK, Capacitor injecte `window.Capacitor` : on n'importe le plugin que là (aucun chargement réseau sur le web). */
function estNatif(): boolean {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return !!cap?.isNativePlatform?.();
}

async function planifierNatif(rs: Rappel[]) {
  if (!estNatif()) return;
  const { LocalNotifications } = await import('@capacitor/local-notifications');
  await LocalNotifications.requestPermissions();
  await LocalNotifications.schedule({
    notifications: rs.map((r) => ({
      id: Math.abs(hash(r.id)),
      title: r.titre,
      body: r.corps,
      schedule: { at: new Date(r.quand), allowWhileIdle: true },
    })),
  });
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return h;
}
