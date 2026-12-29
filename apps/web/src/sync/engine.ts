import { mergeRow, SYNC_TABLES, type Row, type TableName } from '@atelier/core';
import { db, getMeta, setMeta, tableOf, type OutboxEntry } from '../db/db';
import { nowISO, onWrite } from '../db/repo';
import type { PushItem, SyncTransport } from './transport';

export const LOT = 50;

export interface EtatSync {
  enLigne: boolean;
  enCours: boolean;
  enAttente: number;
  derniereSynchro: string | null;
  erreur: string | null;
}

type Ecouteur = (e: EtatSync) => void;

/** Uploader de médias (Storage), appelé après la donnée. */
export type MediaUploader = () => Promise<void>;

/**
 * Moteur de synchro offline-first :
 * 1. pousse l'outbox par lots de 50 (upsert + fusion serveur) — purge uniquement après accusé ;
 * 2. tire les changements `synced_at > curseur` table par table ;
 * 3. fusionne au niveau champ ; les montants en conflit sont consignés, jamais écrasés.
 * Déclenché au démarrage, au retour du réseau, toutes les 60 s en ligne, et à la demande.
 */
export class SyncEngine {
  private ecouteurs = new Set<Ecouteur>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private enVol: Promise<void> | null = null;
  private relance = false;
  private desabonner: (() => void) | null = null;
  private finEcoute: (() => void) | null = null;
  private recus: Row[] = [];
  /** Appelé pour chaque paiement à distance nouvellement reçu (notification « Paiement reçu »). */
  surPaiementDistant: ((p: Row) => void) | null = null;
  etat: EtatSync = { enLigne: typeof navigator === 'undefined' ? true : navigator.onLine, enCours: false, enAttente: 0, derniereSynchro: null, erreur: null };

  constructor(
    private transport: SyncTransport | null,
    private uploadMedias: MediaUploader | null = null,
  ) {}

  setTransport(t: SyncTransport | null) {
    this.transport = t;
  }

  abonner(e: Ecouteur) {
    this.ecouteurs.add(e);
    e(this.etat);
    return () => this.ecouteurs.delete(e);
  }

  private maj(p: Partial<EtatSync>) {
    this.etat = { ...this.etat, ...p };
    this.ecouteurs.forEach((e) => e(this.etat));
  }

  async rafraichirCompteur() {
    this.maj({ enAttente: await db.outbox.count(), derniereSynchro: await getMeta<string | null>('derniere_synchro', null) });
  }

  demarrer() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.surEnLigne);
      window.addEventListener('offline', this.surHorsLigne);
    }
    this.desabonner = onWrite(() => {
      void this.rafraichirCompteur();
      if (this.etat.enLigne) void this.synchroniser();
    });
    this.finEcoute = this.transport?.ecouter?.(() => {
      if (this.etat.enLigne) void this.synchroniser();
    }) ?? null;
    this.timer = setInterval(() => {
      if (this.etat.enLigne) void this.synchroniser();
    }, 60_000);
    void this.rafraichirCompteur().then(() => (this.etat.enLigne ? this.synchroniser() : undefined));
  }

  arreter() {
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.surEnLigne);
      window.removeEventListener('offline', this.surHorsLigne);
    }
    this.desabonner?.();
    this.finEcoute?.();
    if (this.timer) clearInterval(this.timer);
  }

  private surEnLigne = () => {
    this.maj({ enLigne: true });
    void this.synchroniser();
  };
  private surHorsLigne = () => this.maj({ enLigne: false });

  /** Lance une synchro (coalescée si une est déjà en cours). */
  synchroniser(): Promise<void> {
    if (this.enVol) {
      this.relance = true;
      return this.enVol;
    }
    this.enVol = (async () => {
      try {
        do {
          this.relance = false;
          await this.cycle();
        } while (this.relance);
      } finally {
        this.enVol = null;
      }
    })();
    return this.enVol;
  }

  private async cycle() {
    if (!this.transport) return this.rafraichirCompteur();
    this.maj({ enCours: true, erreur: null });
    try {
      await this.pousser();
      await this.tirer();
      if (this.uploadMedias) {
        await this.uploadMedias().catch(() => undefined);
        await this.pousser(); // références des médias tout juste envoyés
      }
      await setMeta('derniere_synchro', nowISO());
      // A cycle started online can finish after the `offline` event: navigator decides.
      if (typeof navigator === 'undefined' || navigator.onLine !== false) this.maj({ enLigne: true });
    } catch (e) {
      this.maj({ erreur: e instanceof Error ? e.message : String(e) });
    } finally {
      this.maj({ enCours: false });
      await this.rafraichirCompteur();
    }
  }

  /** Pousse l'outbox par lots de 50 lignes distinctes. */
  async pousser() {
    const t = this.transport!;
    for (;;) {
      const entrees = await db.outbox.orderBy('seq').limit(LOT * 4).toArray();
      if (!entrees.length) return;
      const parCle = new Map<string, OutboxEntry>();
      for (const e of entrees) {
        parCle.set(`${e.table}|${e.id}`, e); // garde la plus récente
        if (parCle.size >= LOT) break;
      }
      const lot = [...parCle.values()];
      const items: PushItem[] = [];
      for (const e of lot) {
        const local = (await tableOf(e.table).get(e.id)) as (Row & { base_fua?: Record<string, string> | null }) | undefined;
        if (!local) continue;
        const { base_fua, ...row } = local;
        items.push({ table: e.table, row: row as Row, base_fua: base_fua ?? null });
      }
      const renvoyees = items.length ? await t.push(items) : [];
      const maxSeq = new Map(lot.map((e) => [`${e.table}|${e.id}`, e.seq!]));
      await db.transaction('rw', [db.outbox, ...SYNC_TABLES.map((n) => tableOf(n))], async () => {
        // purge uniquement ce qui a été accusé (les écritures arrivées entre-temps restent)
        for (const e of lot) {
          await db.outbox.where('[table+id]').equals([e.table, e.id]).and((x) => x.seq! <= maxSeq.get(`${e.table}|${e.id}`)!).delete();
        }
        for (let i = 0; i < renvoyees.length; i++) {
          const srv = renvoyees[i]!;
          const table = items.find((it) => it.row.id === srv.id)?.table;
          if (table) await this.appliquer(table, srv);
        }
      });
    }
  }

  /** Tire les changements serveur, table par table. */
  async tirer() {
    const t = this.transport!;
    const curseurs = await getMeta<Record<string, string | null>>('curseurs', {});
    for (const table of SYNC_TABLES) {
      for (;;) {
        const { rows, cursor } = await t.pull(table, curseurs[table] ?? null, 500);
        if (rows.length) {
          await db.transaction('rw', [db.outbox, tableOf(table)], async () => {
            for (const r of rows) await this.appliquer(table, r);
          });
        }
        curseurs[table] = cursor;
        if (rows.length < 500) break;
      }
    }
    await setMeta('curseurs', curseurs);
    const recus = this.recus.splice(0);
    for (const p of recus) this.surPaiementDistant?.(p);
  }

  /** Applique une ligne serveur : remplace si rien en attente, sinon fusion champ par champ. */
  private async appliquer(table: TableName, srv: Row) {
    const tb = tableOf(table);
    const local = (await tb.get(srv.id)) as (Row & { base_fua?: Record<string, string> | null }) | undefined;
    const enAttente = await db.outbox.where('[table+id]').equals([table, srv.id]).count();
    if (!local && table === 'paiement' && srv.a_distance && srv.statut === 'recu') this.recus.push(srv);
    if (!local || !enAttente) {
      await tb.put({ ...srv, base_fua: srv.field_updated_at ?? {} } as never);
      return;
    }
    const { base_fua, ...l } = local;
    const { row, nouveauxConflits } = mergeRow(table, l as Row, srv, base_fua ?? null);
    // Un champ protégé en conflit garde son ancienne base : au prochain push, le serveur
    // détectera lui aussi le conflit au lieu d'accepter la valeur locale.
    const nouvelleBase: Record<string, string> = { ...(srv.field_updated_at ?? {}) };
    for (const c of nouveauxConflits) {
      const ancienne = base_fua?.[c.champ];
      if (ancienne === undefined) delete nouvelleBase[c.champ];
      else nouvelleBase[c.champ] = ancienne;
    }
    await tb.put({ ...row, base_fua: nouvelleBase } as never);
  }
}
