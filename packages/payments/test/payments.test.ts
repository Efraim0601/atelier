import { describe, expect, it, vi } from 'vitest';
import { createPaymentAdapter, MockAdapter, MonetbilAdapter, md5Hex, tokenOpaque, refLisible } from '../src/index';

describe('payments', () => {
  it('md5 conforme', async () => {
    expect(await md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(await md5Hex('The quick brown fox jumps over the lazy dog')).toBe('9e107d9d372bb6826bd81d3542a419d6');
  });
  it('jetons et références', () => {
    expect(tokenOpaque()).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(refLisible()).toMatch(/^MP-[0-9A-Z]{6}$/);
  });
  it('un seul point de choix', () => {
    expect(createPaymentAdapter('mock', { publicPayUrl: 'x' }).name).toBe('mock');
    expect(createPaymentAdapter(undefined, { publicPayUrl: 'x' }).name).toBe('mock');
    expect(createPaymentAdapter('monetbil', { publicPayUrl: 'x', monetbil: { serviceKey: 'k', serviceSecret: 's' } }).name).toBe('monetbil');
    expect(() => createPaymentAdapter('cinetpay', { publicPayUrl: 'x' })).toThrow();
    expect(() => new MonetbilAdapter({ publicPayUrl: 'x' })).toThrow();
  });
  it('mock : confirme automatiquement après 3 s', async () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    const a = new MockAdapter({ publicPayUrl: 'https://pay', webhookSecret: 's' }, onConfirm);
    const l = await a.createPaymentLink({ atelierId: 'a', commandeId: 'c', montant: 15000 });
    expect(l.url.startsWith('https://pay?t=')).toBe(true);
    await a.initiatePush({ ref: l.ref, telephone: '+237677123456', moyen: 'om' });
    expect(onConfirm).not.toHaveBeenCalled();
    vi.advanceTimersByTime(3000);
    expect(onConfirm).toHaveBeenCalledWith({ ref: l.ref, montant: 15000, moyen: 'om', telephone: '+237677123456' });
    const s = await a.chargeSubscription({ atelierId: 'a', palier: 'atelier', periode: 'mensuel', telephone: 't', moyen: 'momo', montant: 5000 });
    expect(s.ref).toMatch(/^AB-/);
    vi.useRealTimers();
    const ok = await a.verifyWebhook(new Request('http://x', { method: 'POST', headers: { 'x-mock-signature': 's' }, body: JSON.stringify({ ref: 'R', montant: 5 }) }));
    expect(ok).toMatchObject({ ref: 'R', status: 'recu', montant: 5 });
    expect(await a.verifyWebhook(new Request('http://x', { method: 'POST', headers: { 'x-mock-signature': 'faux' }, body: '{}' }))).toBeNull();
  });
  it('monetbil : vérifie la signature du webhook', async () => {
    const a = new MonetbilAdapter({ publicPayUrl: 'x', monetbil: { serviceKey: 'k', serviceSecret: 'secret' } });
    const params = { amount: '15000', payment_ref: 'MP-1', status: 'success' };
    const tri = Object.keys(params).sort().map((k) => params[k as keyof typeof params]).join('');
    const sign = await md5Hex('secret' + tri);
    const body = new URLSearchParams({ ...params, sign }).toString();
    expect(await a.verifyWebhook(new Request('http://x', { method: 'POST', body }))).toMatchObject({ ref: 'MP-1', status: 'recu', montant: 15000 });
    const faux = new URLSearchParams({ ...params, sign: 'x' }).toString();
    expect(await a.verifyWebhook(new Request('http://x', { method: 'POST', body: faux }))).toBeNull();
  });
  it('monetbil : appelle l’API (fetch injecté)', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ success: true, payment_url: 'https://monetbil/p' })));
    const a = new MonetbilAdapter({ publicPayUrl: 'x', monetbil: { serviceKey: 'k', serviceSecret: 's' }, fetch: f as unknown as typeof fetch });
    expect((await a.createPaymentLink({ atelierId: 'a', commandeId: 'c', montant: 1, telephone: '+237677123456' })).url).toBe('https://monetbil/p');
    expect((await a.initiatePush({ ref: 'r', telephone: '+237677123456', moyen: 'momo', montant: 1 })).status).toBe('pending');
    expect((await a.chargeSubscription({ atelierId: 'a', palier: 'pro', periode: 'annuel', telephone: '+237677123456', moyen: 'om' })).status).toBe('pending');
  });
});
