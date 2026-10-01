/**
 * bDNS mobile data: a local name registry kept in localStorage.
 *
 * The desktop page's search and register buttons are stubs (no backend, no
 * on-chain registry yet), so the phone app keeps a real local registry: you can
 * search a name, see whether it is free, register it, list it for sale, buy a
 * listed name and transfer a name to another public key. Nothing here touches
 * the chain or moves money. Prices are shown in $bDNS for illustration only.
 */

export const TLD = '.bdns';
const STORAGE_KEY = 'bdns_mobile_registry_v1';

export interface DnsName {
  name: string;          // full name, e.g. "alice.bdns"
  owner: string;         // owner's public key (or a local guest id)
  registeredAt: number;
  expiresAt: number;
  forSale?: number;      // asking price in $bDNS, when listed
  records: { type: 'A' | 'TXT' | 'PAYMAIL'; value: string }[];
}

export type Availability =
  | { status: 'invalid'; reason: string }
  | { status: 'available'; name: string; price: number }
  | { status: 'taken'; name: string; entry: DnsName; mine: boolean };

const YEAR = 365 * 24 * 3600 * 1000;
/** Owner id used for the seeded names (not anyone's real key). */
export const SEED_OWNER = 'seed-registry';

function seed(): DnsName[] {
  const now = Date.now();
  const mk = (label: string, forSale?: number): DnsName => ({
    name: label + TLD, owner: SEED_OWNER, registeredAt: now - YEAR / 2, expiresAt: now + YEAR / 2,
    forSale, records: [],
  });
  return [mk('bitcoin', 250000), mk('satoshi', 120000), mk('coca-cola'), mk('news', 18000), mk('shop', 9500), mk('music')];
}

function load(): DnsName[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DnsName[];
  } catch { /* fall through to seed */ }
  const s = seed();
  save(s);
  return s;
}

function save(all: DnsName[]): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(all)); } catch { /* storage full or blocked */ }
}

/** Lower-case, strip spaces and an optional ".bdns" suffix. */
export function normalise(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, '').replace(/\.bdns$/, '');
}

export function validate(label: string): string | null {
  if (!label) return 'Type a name';
  if (label.length < 2) return 'At least 2 characters';
  if (label.length > 63) return 'At most 63 characters';
  if (!/^[a-z0-9-]+$/.test(label)) return 'Letters, numbers and hyphens only';
  if (label.startsWith('-') || label.endsWith('-')) return 'Cannot start or end with a hyphen';
  return null;
}

/** Shorter names cost more, like most name registries. */
export function priceFor(label: string): number {
  if (label.length <= 3) return 50000;
  if (label.length <= 5) return 5000;
  return 1000;
}

export function lookup(input: string, me: string | null): Availability {
  const label = normalise(input);
  const err = validate(label);
  if (err) return { status: 'invalid', reason: err };
  const name = label + TLD;
  const entry = load().find(n => n.name === name);
  if (!entry) return { status: 'available', name, price: priceFor(label) };
  return { status: 'taken', name, entry, mine: !!me && entry.owner === me };
}

/** Exact match plus a few free alternatives, so search always gives options. */
export function suggestions(input: string, me: string | null): Availability[] {
  const label = normalise(input);
  if (validate(label)) return [];
  const alts = [label, `${label}-app`, `my${label}`, `${label}hq`, `get${label}`];
  return alts.filter(a => !validate(a)).map(a => lookup(a, me));
}

export function myNames(me: string): DnsName[] {
  return load().filter(n => n.owner === me).sort((a, b) => a.name.localeCompare(b.name));
}

export function market(): DnsName[] {
  return load().filter(n => n.forSale !== undefined).sort((a, b) => (a.forSale ?? 0) - (b.forSale ?? 0));
}

export function get(name: string): DnsName | null {
  return load().find(n => n.name === name) ?? null;
}

function update(name: string, fn: (n: DnsName) => DnsName): DnsName {
  const all = load();
  const i = all.findIndex(n => n.name === name);
  if (i < 0) throw new Error('Name not found');
  all[i] = fn(all[i]);
  save(all);
  return all[i];
}

export function register(input: string, owner: string): DnsName {
  const a = lookup(input, owner);
  if (a.status !== 'available') throw new Error(a.status === 'invalid' ? a.reason : 'Already registered');
  const now = Date.now();
  const entry: DnsName = { name: a.name, owner, registeredAt: now, expiresAt: now + YEAR, records: [] };
  save([...load(), entry]);
  return entry;
}

export function listForSale(name: string, owner: string, price: number): DnsName {
  if (!(price > 0)) throw new Error('Enter a price above 0');
  return update(name, n => {
    if (n.owner !== owner) throw new Error('Not your name');
    return { ...n, forSale: Math.round(price) };
  });
}

export function unlist(name: string, owner: string): DnsName {
  return update(name, n => {
    if (n.owner !== owner) throw new Error('Not your name');
    const rest = { ...n };
    delete rest.forSale;
    return rest;
  });
}

export function buy(name: string, buyer: string): DnsName {
  return update(name, n => {
    if (n.forSale === undefined) throw new Error('Not for sale');
    if (n.owner === buyer) throw new Error('You already own this name');
    const rest = { ...n, owner: buyer };
    delete rest.forSale;
    return rest;
  });
}

export function transfer(name: string, owner: string, to: string): DnsName {
  const dest = to.trim();
  if (!/^0[23][0-9a-fA-F]{64}$/.test(dest)) throw new Error('Enter a compressed public key (66 hex characters)');
  return update(name, n => {
    if (n.owner !== owner) throw new Error('Not your name');
    if (dest === owner) throw new Error('That is already the owner');
    const rest = { ...n, owner: dest };
    delete rest.forSale;
    return rest;
  });
}

export function renew(name: string, owner: string): DnsName {
  return update(name, n => {
    if (n.owner !== owner) throw new Error('Not your name');
    return { ...n, expiresAt: Math.max(n.expiresAt, Date.now()) + YEAR };
  });
}

export function setRecord(name: string, owner: string, type: DnsName['records'][number]['type'], value: string): DnsName {
  return update(name, n => {
    if (n.owner !== owner) throw new Error('Not your name');
    const records = n.records.filter(r => r.type !== type);
    if (value.trim()) records.push({ type, value: value.trim() });
    return { ...n, records };
  });
}

export function shortKey(k: string): string {
  if (k === SEED_OWNER) return 'registry';
  return k.length > 14 ? `${k.slice(0, 6)}…${k.slice(-4)}` : k;
}

export function formatPrice(n: number): string {
  return `${n.toLocaleString('en-GB')} $bDNS`;
}
