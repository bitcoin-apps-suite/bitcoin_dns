'use client';
/**
 * Phone-first bDNS app. Rendered instead of the desktop page when the viewport
 * is <= 768px or the page is inside bWallet (see shell.ts, AppShell.tsx).
 *
 * Tabs (bottom bar): Search, My names, Market.
 * Tapping a name opens a full-screen detail view with register / list for
 * sale / buy / transfer / renew / records. Data lives in dnsStore.ts (local).
 */
import React, { useCallback, useEffect, useState } from 'react';
import './mobile-app.css';
import { hasCWI, signInWithCWI, CWIUser } from './cwi';
import * as store from './dnsStore';
import type { Availability, DnsName } from './dnsStore';

type Tab = 'search' | 'mine' | 'market';

export interface MobileAppProps {
  user: CWIUser | null;
  onLogin: (user: CWIUser) => void;
  /** Fallback sign-in for normal mobile browsers (no window.CWI). */
  onRequestLogin: () => void;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

export default function MobileApp({ user, onLogin, onRequestLogin }: MobileAppProps) {
  const [tab, setTab] = useState<Tab>('search');
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [, setVersion] = useState(0); // bump after every store write
  const [toast, setToast] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [priceDraft, setPriceDraft] = useState('');
  const [toDraft, setToDraft] = useState('');
  const [recordDraft, setRecordDraft] = useState('');
  const cwi = hasCWI();
  const me = user?.publicKey ?? null;

  // Silent BRC-100 sign-in inside bWallet: no chooser, no modal.
  useEffect(() => {
    if (user || !cwi) return;
    let cancelled = false;
    // Deferred so the "Signing in…" state is set from a callback, not the effect body.
    const t = window.setTimeout(() => { if (!cancelled) setSigningIn(true); }, 0);
    withTimeout(signInWithCWI(), 10000)
      .then(u => { if (!cancelled) onLogin(u); })
      .catch(err => console.warn('bWallet silent sign-in failed', err))
      .finally(() => { if (!cancelled) setSigningIn(false); });
    return () => { cancelled = true; window.clearTimeout(t); };
  }, [user, cwi, onLogin]);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 1800);
  }, []);

  // Store reads are cheap localStorage lookups; `version` re-renders after writes.
  const results: Availability[] = submitted ? store.suggestions(submitted, me) : [];
  const mine = me ? store.myNames(me) : [];
  const listings = store.market();
  const detail: Availability | null = open ? store.lookup(open, me) : null;

  const act = (fn: () => unknown, ok: string) => {
    try {
      fn();
      setVersion(v => v + 1);
      flash(ok);
      return true;
    } catch (e) {
      flash((e as Error).message);
      return false;
    }
  };

  const requireMe = (): string | null => {
    if (me) return me;
    if (!cwi) onRequestLogin();
    flash(cwi ? 'Waiting for bWallet…' : 'Sign in first');
    return null;
  };

  const openName = (name: string) => {
    setOpen(name);
    setPriceDraft('');
    setToDraft('');
    const entry = store.get(name);
    setRecordDraft(entry?.records.find(r => r.type === 'PAYMAIL')?.value ?? '');
  };

  const onSearch = (e?: React.FormEvent) => {
    e?.preventDefault();
    setSubmitted(query);
    setTab('search');
  };

  const share = async (name: string) => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    try {
      if (nav.share) { await nav.share({ title: name, text: `${name} on Bitcoin DNS` }); return; }
      await navigator.clipboard.writeText(name);
      flash('Copied');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') flash('Share unavailable');
    }
  };

  const title = open ?? (tab === 'search' ? 'bDNS' : tab === 'mine' ? 'My names' : 'Market');

  const row = (a: Availability) => {
    if (a.status === 'invalid') return null;
    const sub = a.status === 'available'
      ? store.formatPrice(a.price) + ' / year'
      : a.mine ? 'You own this' : a.entry.forSale !== undefined ? `For sale · ${store.formatPrice(a.entry.forSale)}` : `Owned by ${store.shortKey(a.entry.owner)}`;
    return (
      <li key={a.name} className="bdm-list-item">
        <button className="bdm-list-main" onClick={() => openName(a.name)}>
          <span className="bdm-list-icon">◎</span>
          <span className="bdm-list-text">
            <span className="bdm-list-title">{a.name}</span>
            <span className="bdm-list-sub">{sub}</span>
          </span>
          <span className={`bdm-badge ${a.status === 'available' ? 'free' : a.mine ? 'mine' : 'taken'}`}>
            {a.status === 'available' ? 'Available' : a.mine ? 'Yours' : 'Taken'}
          </span>
        </button>
      </li>
    );
  };

  const entryRow = (n: DnsName) => (
    <li key={n.name} className="bdm-list-item">
      <button className="bdm-list-main" onClick={() => openName(n.name)}>
        <span className="bdm-list-icon">◎</span>
        <span className="bdm-list-text">
          <span className="bdm-list-title">{n.name}</span>
          <span className="bdm-list-sub">
            {n.forSale !== undefined ? `Listed · ${store.formatPrice(n.forSale)}` : `Expires ${new Date(n.expiresAt).toLocaleDateString('en-GB')}`}
          </span>
        </span>
        {n.owner === me ? <span className="bdm-badge mine">Yours</span> : null}
      </button>
    </li>
  );

  const renderDetail = (d: Availability) => {
    if (d.status === 'invalid') return <p className="bdm-muted-text">{d.reason}</p>;
    if (d.status === 'available') {
      return (
        <>
          <div className="bdm-card">
            <span className="bdm-badge free">Available</span>
            <div className="bdm-big">{d.name}</div>
            <div className="bdm-muted-text">{store.formatPrice(d.price)} for 1 year</div>
          </div>
          <button className="bdm-primary" onClick={() => {
            const owner = requireMe();
            if (owner) act(() => store.register(d.name, owner), `Registered ${d.name}`);
          }}>Register {d.name}</button>
        </>
      );
    }
    const e = d.entry;
    return (
      <>
        <div className="bdm-card">
          <span className={`bdm-badge ${d.mine ? 'mine' : 'taken'}`}>{d.mine ? 'Yours' : 'Registered'}</span>
          <div className="bdm-big">{e.name}</div>
          <dl className="bdm-dl">
            <dt>Owner</dt><dd>{d.mine ? 'You' : store.shortKey(e.owner)}</dd>
            <dt>Expires</dt><dd>{new Date(e.expiresAt).toLocaleDateString('en-GB')}</dd>
            {e.forSale !== undefined && (<><dt>Price</dt><dd className="bdm-gold">{store.formatPrice(e.forSale)}</dd></>)}
            {e.records.map(r => (<React.Fragment key={r.type}><dt>{r.type}</dt><dd>{r.value}</dd></React.Fragment>))}
          </dl>
        </div>

        {!d.mine && e.forSale !== undefined && (
          <button className="bdm-primary" onClick={() => {
            const buyer = requireMe();
            if (buyer) act(() => store.buy(e.name, buyer), `You own ${e.name}`);
          }}>Buy for {store.formatPrice(e.forSale)}</button>
        )}
        {!d.mine && e.forSale === undefined && <p className="bdm-muted-text">This name is not for sale.</p>}

        {d.mine && me && (
          <>
            <section className="bdm-section">
              <h3>Sell</h3>
              {e.forSale !== undefined ? (
                <button className="bdm-secondary" onClick={() => act(() => store.unlist(e.name, me), 'Listing removed')}>Remove listing</button>
              ) : (
                <div className="bdm-row">
                  <input className="bdm-input" inputMode="numeric" placeholder="Price in $bDNS" value={priceDraft}
                    onChange={ev => setPriceDraft(ev.target.value.replace(/[^0-9]/g, ''))} />
                  <button className="bdm-pill" onClick={() => act(() => store.listForSale(e.name, me, Number(priceDraft)), 'Listed for sale')}>List</button>
                </div>
              )}
            </section>
            <section className="bdm-section">
              <h3>Paymail record</h3>
              <div className="bdm-row">
                <input className="bdm-input" placeholder="you@handcash.io" value={recordDraft} autoCapitalize="off"
                  onChange={ev => setRecordDraft(ev.target.value)} />
                <button className="bdm-pill" onClick={() => act(() => store.setRecord(e.name, me, 'PAYMAIL', recordDraft), 'Record saved')}>Save</button>
              </div>
            </section>
            <section className="bdm-section">
              <h3>Transfer</h3>
              <div className="bdm-row">
                <input className="bdm-input" placeholder="Recipient public key" value={toDraft} autoCapitalize="off" autoCorrect="off" spellCheck={false}
                  onChange={ev => setToDraft(ev.target.value)} />
                <button className="bdm-pill" onClick={() => {
                  if (window.confirm(`Transfer ${e.name}? This cannot be undone.`)) act(() => store.transfer(e.name, me, toDraft), 'Transferred');
                }}>Send</button>
              </div>
            </section>
            <button className="bdm-secondary" onClick={() => act(() => store.renew(e.name, me), 'Renewed for 1 year')}>Renew 1 year</button>
          </>
        )}
      </>
    );
  };

  return (
    <div className="bdm-root">
      <header className="bdm-topbar">
        {open ? (
          <button className="bdm-icon-btn" onClick={() => setOpen(null)} aria-label="Back">‹</button>
        ) : (
          <span className="bdm-logo" aria-hidden="true">◎</span>
        )}
        <div className="bdm-title">{title}</div>
        {user ? (
          <span className="bdm-user" title={user.publicKey} data-testid="user-chip">{user.handle}</span>
        ) : signingIn ? (
          <span className="bdm-user">Signing in…</span>
        ) : cwi ? null : (
          <button className="bdm-pill" onClick={onRequestLogin}>Sign in</button>
        )}
      </header>

      <main className="bdm-main">
        {open && detail ? (
          <div className="bdm-detail" data-testid="detail">{renderDetail(detail)}</div>
        ) : tab === 'search' ? (
          <>
            <form className="bdm-search" onSubmit={onSearch} role="search">
              <input className="bdm-input" type="search" enterKeyHint="search" placeholder="Search a name" value={query}
                autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label="Name"
                onChange={e => setQuery(e.target.value)} />
              <span className="bdm-tld">{store.TLD}</span>
              <button className="bdm-pill" type="submit">Search</button>
            </form>
            {submitted && store.validate(store.normalise(submitted)) ? (
              <p className="bdm-muted-text">{store.validate(store.normalise(submitted))}</p>
            ) : results.length ? (
              <ul className="bdm-list">{results.map(row)}</ul>
            ) : (
              <div className="bdm-empty">
                <div className="bdm-empty-icon">◎</div>
                <p>Find a name on Bitcoin DNS</p>
                <p className="bdm-small">Names live in a local registry on this device until the on-chain registry ships.</p>
              </div>
            )}
          </>
        ) : tab === 'mine' ? (
          !me ? (
            <div className="bdm-empty"><p>Sign in to see your names</p></div>
          ) : mine.length ? (
            <ul className="bdm-list">{mine.map(entryRow)}</ul>
          ) : (
            <div className="bdm-empty">
              <div className="bdm-empty-icon">◎</div>
              <p>No names yet</p>
              <button className="bdm-primary" onClick={() => setTab('search')}>Find a name</button>
            </div>
          )
        ) : (
          <ul className="bdm-list">{listings.map(entryRow)}</ul>
        )}
      </main>

      <nav className="bdm-actionbar">
        {open ? (
          <>
            <button className="bdm-action" onClick={() => setOpen(null)}><span className="bdm-action-icon">‹</span>Back</button>
            <button className="bdm-action" onClick={() => share(open)}><span className="bdm-action-icon">⇪</span>Share</button>
            <button className="bdm-action bdm-action-gold" onClick={() => { setOpen(null); setTab('search'); }}><span className="bdm-action-icon">⌕</span>Search</button>
          </>
        ) : (
          <>
            <button className={`bdm-action${tab === 'search' ? ' on' : ''}`} onClick={() => setTab('search')}><span className="bdm-action-icon">⌕</span>Search</button>
            <button className={`bdm-action${tab === 'mine' ? ' on' : ''}`} onClick={() => setTab('mine')}><span className="bdm-action-icon">◎</span>My names</button>
            <button className={`bdm-action${tab === 'market' ? ' on' : ''}`} onClick={() => setTab('market')}><span className="bdm-action-icon">⇄</span>Market</button>
          </>
        )}
      </nav>

      {toast && <div className="bdm-toast" role="status">{toast}</div>}
    </div>
  );
}
