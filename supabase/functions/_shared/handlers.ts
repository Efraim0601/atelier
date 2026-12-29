// Logique serveur partagée entre les Edge Functions Supabase (Deno) et le serveur mock
// (tools/mock-server.ts, Node). Aucune API propre à Deno ou Node ici : seul `Store` change.
import { createPaymentAdapter, tokenOpaque, type MoyenMobile, type PaymentAdapter } from './payments/index.ts';

type Row = Record<string, unknown> & { id: string; atelier_id: string };

export interface Store {
  get(table: string, id: string): Promise<Row | null>;
  find(table: string, where: Record<string, unknown>): Promise<Row[]>;
  /** Écriture serveur (service role) : met à jour updated_at/version/synced_at. */
  put(table: string, row: Row): Promise<Row>;
}

export interface ServerConfig {
  adapter: string;
  publicPayUrl: string;
  webhookSecret?: string;
  notifyUrl?: string;
  monetbil?: { serviceKey: string; serviceSecret: string };
}

const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);

function uuid() {
  return crypto.randomUUID();
}

function base(atelierId: string) {
  const n = now();
  return { id: uuid(), atelier_id: atelierId, created_at: n, updated_at: n, deleted_at: null, version: 1, field_updated_at: {}, conflits: [] };
}

function nomCourt(nom: string, civ: unknown) {
  const p = String(nom).trim().split(/\s+/)[0] ?? '';
  return civ ? `${civ} ${p}` : p;
}

async function totalPaye(store: Store, commandeId: string) {
  const ps = await store.find('paiement', { commande_id: commandeId });
  return ps.filter((p) => p.statut === 'recu' && !p.deleted_at).reduce((s, p) => s + Number(p.montant), 0);
}

export const PAIEMENT_INACTIF = 'paiement en ligne non activé';

export class Serveur {
  private _adapter: PaymentAdapter | null = null;
  constructor(
    private store: Store,
    private cfg: ServerConfig,
  ) {}

  /** Créé à la demande : sans PAYMENT_ADAPTER, la page publique reste consultable mais rien ne s'encaisse. */
  get adapter(): PaymentAdapter {
    const { cfg } = this;
    if (!cfg.adapter) throw new Error(PAIEMENT_INACTIF);
    return (this._adapter ??= createPaymentAdapter(
      cfg.adapter,
      { publicPayUrl: cfg.publicPayUrl, webhookSecret: cfg.webhookSecret, notifyUrl: cfg.notifyUrl, monetbil: cfg.monetbil },
      // Mock : la confirmation automatique emprunte le même chemin que le webhook réel.
      async (e) => {
        await this.reconcilier({ ref: e.ref, status: 'recu', montant: e.montant, moyen: e.moyen });
      },
    ));
  }

  /** Résout une commande à partir de l'URL publique /p/:slug/:numero et du jeton. */
  private async resoudre(slug: string, numero: string, token: string) {
    const [atelier] = await this.store.find('atelier', { slug_public: slug });
    if (!atelier) return null;
    const [commande] = await this.store.find('commande', { atelier_id: atelier.id, numero });
    if (!commande || commande.deleted_at) return null;
    const liens = await this.store.find('lien_paiement', { commande_id: commande.id });
    const lien = liens.find((l) => l.token === token);
    if (!lien) return null;
    return { atelier, commande, lien };
  }

  /** Vue restreinte exposée à la page publique (jamais la table brute). */
  async vuePublique(slug: string, numero: string, token: string) {
    const r = await this.resoudre(slug, numero, token);
    if (!r) return null;
    const { atelier, commande, lien } = r;
    const client = await this.store.get('client', String(commande.client_id));
    const paye = await totalPaye(this.store, commande.id);
    const prix = Number(commande.prix_total);
    const etapes = (commande.etapes as { libelle: string }[]).map((e) => e.libelle);
    const paiements = await this.store.find('paiement', { commande_id: commande.id });
    const dernier = paiements.filter((p) => p.a_distance && p.statut === 'recu').sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    return {
      atelier: { nom: atelier.nom, ville: atelier.ville, quartier: atelier.quartier, telephone: atelier.telephone },
      commande: {
        numero: commande.numero,
        titre: commande.titre,
        description: commande.description,
        statut_index: commande.statut_index,
        etapes,
        prix_total: prix,
        deja_paye: paye,
        solde: Math.max(0, prix - paye),
      },
      client: { nom_court: client ? nomCourt(String(client.nom), client.civilite) : '', telephone: client?.telephone ?? null },
      lien: { statut: lien.statut, expire_le: lien.expire_le },
      dernier_paiement: dernier ? { montant: dernier.montant, moyen: dernier.moyen, ref: dernier.ref_transaction } : null,
    };
  }

  /** Crée (ou réutilise) le lien de paiement du solde d'une commande. */
  async creerLien(atelierId: string, commandeId: string) {
    const commande = await this.store.get('commande', commandeId);
    if (!commande || commande.atelier_id !== atelierId) throw new Error('commande introuvable');
    const atelier = (await this.store.get('atelier', atelierId))!;
    const solde = Math.max(0, Number(commande.prix_total) - (await totalPaye(this.store, commandeId)));
    const existants = await this.store.find('lien_paiement', { commande_id: commandeId });
    const actif = existants.find((l) => l.statut === 'actif' && String(l.expire_le) > now() && Number(l.montant) === solde);
    if (actif) return actif;
    const token = tokenOpaque(32);
    const client = await this.store.get('client', String(commande.client_id));
    const r = await this.adapter.createPaymentLink({ atelierId, commandeId, montant: solde, telephone: (client?.telephone as string) ?? undefined });
    const url = `${this.cfg.publicPayUrl.replace(/\/$/, '')}/p/${atelier.slug_public}/${commande.numero}?t=${token}`;
    return this.store.put('lien_paiement', {
      ...base(atelierId),
      commande_id: commandeId,
      token,
      montant: solde,
      statut: 'actif',
      expire_le: r.expiresAt,
      adapter: this.adapter.name,
      ref_externe: r.ref,
      url,
    });
  }

  /** Le client confirme le paiement depuis la page publique. */
  async payer(slug: string, numero: string, token: string, telephone: string, moyen: MoyenMobile) {
    const r = await this.resoudre(slug, numero, token);
    if (!r) throw new Error('lien invalide');
    const { lien, commande } = r;
    if (lien.statut !== 'actif' || String(lien.expire_le) < now()) throw new Error('lien expiré');
    const solde = Math.max(0, Number(commande.prix_total) - (await totalPaye(this.store, commande.id)));
    if (solde <= 0) throw new Error('déjà soldée');
    await this.store.put('lien_paiement', { ...lien, montant: solde, moyen_choisi: moyen, telephone_payeur: telephone });
    await this.adapter.initiatePush({ ref: String(lien.ref_externe), telephone, moyen, montant: solde });
    return { ref: lien.ref_externe, status: 'pending' as const };
  }

  async statut(ref: string) {
    const [lien] = await this.store.find('lien_paiement', { ref_externe: ref });
    if (lien) return { ref, status: lien.statut === 'paye' ? 'recu' : 'pending' };
    const [ab] = await this.store.find('abonnement', { ref_paiement: ref });
    if (ab) return { ref, status: ab.statut === 'actif' ? 'recu' : ab.statut === 'echoue' ? 'echoue' : 'pending' };
    return null;
  }

  /** Webhook agrégateur → réconciliation. */
  async webhook(req: Request) {
    const res = await this.adapter.verifyWebhook(req);
    if (!res) return { ok: false };
    await this.reconcilier({ ref: res.ref, status: res.status, montant: res.montant });
    return { ok: true };
  }

  /**
   * Réconciliation idempotente : paiement de solde (lien) ou abonnement.
   * Paiement reçu → ligne `paiement{type:'solde', a_distance:true, statut:'recu'}`
   * créée côté serveur, que l'app atelier reçoit à la synchro suivante.
   */
  async reconcilier(e: { ref: string; status: 'recu' | 'echoue'; montant: number; moyen?: MoyenMobile }) {
    const [lien] = await this.store.find('lien_paiement', { ref_externe: e.ref });
    if (lien) {
      const deja = await this.store.find('paiement', { ref_transaction: e.ref });
      if (deja.length) return deja[0];
      if (e.status !== 'recu') {
        await this.store.put('lien_paiement', { ...lien });
        return null;
      }
      const moyen = (e.moyen ?? lien.moyen_choisi ?? 'lien') as string;
      const p = await this.store.put('paiement', {
        ...base(lien.atelier_id),
        commande_id: lien.commande_id,
        type: 'solde',
        montant: e.montant || Number(lien.montant),
        moyen,
        statut: 'recu',
        ref_transaction: e.ref,
        date: today(),
        a_distance: true,
      });
      await this.store.put('lien_paiement', { ...lien, statut: 'paye' });
      return p;
    }
    const [ab] = await this.store.find('abonnement', { ref_paiement: e.ref });
    if (ab) {
      if (ab.statut === 'actif') return ab;
      // Montant reçu inférieur au tarif : le palier n'est pas accordé.
      if (e.status !== 'recu' || e.montant < Number(ab.montant)) return this.store.put('abonnement', { ...ab, statut: 'echoue' });
      const debut = today();
      const d = new Date(debut);
      if (ab.periode === 'annuel') d.setFullYear(d.getFullYear() + 1);
      else d.setMonth(d.getMonth() + 1);
      const fin = d.toISOString().slice(0, 10);
      const maj = await this.store.put('abonnement', { ...ab, statut: 'actif', debut, fin });
      const atelier = await this.store.get('atelier', ab.atelier_id);
      if (atelier) await this.store.put('atelier', { ...atelier, palier: ab.palier, date_expiration: fin });
      return maj;
    }
    return null;
  }

  /** Souscription d'un palier en mobile money. Le palier s'applique à la confirmation. */
  async souscrire(atelierId: string, input: { palier: 'atelier' | 'pro'; periode: 'mensuel' | 'annuel'; telephone: string; moyen: MoyenMobile; montant: number }) {
    const r = await this.adapter.chargeSubscription({ atelierId, ...input });
    await this.store.put('abonnement', {
      ...base(atelierId),
      palier: input.palier,
      montant: input.montant,
      periode: input.periode,
      statut: 'en_attente',
      ref_paiement: r.ref,
      debut: null,
      fin: null,
    });
    return r;
  }
}
