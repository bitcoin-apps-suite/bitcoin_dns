// Unit tests for the local bDNS registry used by the phone app.
// Run: pnpm test  (node --test with TypeScript type stripping)
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: k => mem.delete(k),
};
const store = await import('../src/mobile/dnsStore.ts');

const ME = '02' + 'a'.repeat(64);
const YOU = '03' + 'b'.repeat(64);
beforeEach(() => mem.clear());

test('validates and normalises names', () => {
  assert.equal(store.normalise('  Alice.BDNS '), 'alice');
  assert.equal(store.lookup('a', ME).status, 'invalid');
  assert.equal(store.lookup('bad_name', ME).status, 'invalid');
  assert.equal(store.lookup('-x-', ME).status, 'invalid');
});

test('seeded names are taken, new names are available', () => {
  assert.equal(store.lookup('bitcoin', ME).status, 'taken');
  const a = store.lookup('charlie', ME);
  assert.equal(a.status, 'available');
  assert.equal(a.price, 1000);
  assert.equal(store.priceFor('abc'), 50000);
});

test('register, list, buy, transfer', () => {
  store.register('alice', ME);
  assert.throws(() => store.register('alice', YOU), /Already registered/);
  assert.deepEqual(store.myNames(ME).map(n => n.name), ['alice.bdns']);
  const l = store.lookup('alice', ME);
  assert.equal(l.status === 'taken' && l.mine, true);

  assert.throws(() => store.listForSale('alice.bdns', YOU, 10), /Not your name/);
  store.listForSale('alice.bdns', ME, 500);
  assert.ok(store.market().some(n => n.name === 'alice.bdns' && n.forSale === 500));

  store.buy('alice.bdns', YOU);
  assert.equal(store.get('alice.bdns').owner, YOU);
  assert.equal(store.get('alice.bdns').forSale, undefined);

  assert.throws(() => store.transfer('alice.bdns', YOU, 'nope'), /public key/);
  store.transfer('alice.bdns', YOU, ME);
  assert.equal(store.get('alice.bdns').owner, ME);
});

test('suggestions include free alternatives', () => {
  const s = store.suggestions('bitcoin', ME);
  assert.equal(s[0].status, 'taken');
  assert.ok(s.slice(1).every(x => x.status === 'available'));
});

test('records and renew', () => {
  store.register('bob', ME);
  const before = store.get('bob.bdns').expiresAt;
  store.renew('bob.bdns', ME);
  assert.ok(store.get('bob.bdns').expiresAt > before);
  store.setRecord('bob.bdns', ME, 'PAYMAIL', 'bob@handcash.io');
  assert.deepEqual(store.get('bob.bdns').records, [{ type: 'PAYMAIL', value: 'bob@handcash.io' }]);
});
