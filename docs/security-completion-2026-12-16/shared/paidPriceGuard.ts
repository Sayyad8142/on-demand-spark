/** Transport-independent guard around EXISTING server pricing; does not define prices. */
export type Quote = { base_price_inr: number; loyalty_surge_amount: number; surcharge_amount: number; price_inr: number };
const paise = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value * 100 - Math.round(value * 100)) > 0.000001) throw new Error('invalid_price');
  return Math.round(value * 100);
};
function valid(q: Quote) {
  const base = paise(q.base_price_inr), loyalty = paise(q.loyalty_surge_amount), slot = paise(q.surcharge_amount), total = paise(q.price_inr);
  if (base <= 0 || loyalty < 0 || total <= 0 || base + loyalty + slot !== total) throw new Error('invalid_price');
  return q;
}
export async function verifyServerPrice(input: {
  verifiedProfileId: string;
  submitted: Quote;
  /** Inject current Maid/Bathroom server calculators with server-derived profile, flat, tiers and slot. */
  resolveFresh: (profileId: string) => Promise<Quote>;
  /** Only persisted server checkout data; caller must already verify payment/order ownership. */
  committed?: { profileId: string; quote: Quote };
}): Promise<Quote> {
  if (!input.verifiedProfileId) throw new Error('verified_customer_required');
  if (input.committed) {
    if (input.committed.profileId !== input.verifiedProfileId) throw new Error('checkout_not_owned');
    return { ...valid(input.committed.quote) }; // Never reprice an existing order or transaction.
  }
  const expected = valid(await input.resolveFresh(input.verifiedProfileId));
  const submitted = valid(input.submitted);
  for (const key of ['base_price_inr','loyalty_surge_amount','surcharge_amount','price_inr'] as const) {
    if (paise(expected[key]) !== paise(submitted[key])) throw new Error('price_changed_refresh_checkout');
  }
  return { ...expected };
}
