'use client';
/**
 * Decides, on the client, between the desktop shell (PoC bar, taskbar, dev
 * sidebar, footer, dock) and the phone app. Until mounted nothing chrome-related
 * renders, so the server HTML never contains the dock or banner on a phone.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import PocBar from '@/components/PocBar';
import DevLayout from '@/components/DevLayout';
import Dock from '@/components/Dock';
import Footer from '@/components/Footer';
import { useMounted } from '@/lib/utils/useMounted';
import { useCompactShell } from './shell';
import { CWIUser, getStoredCWIUser } from './cwi';
import MobileApp from './MobileApp';

const GUEST_KEY = 'bdns_mobile_guest';

/** Normal phone browsers have no wallet: use a device-local guest id. */
function guestUser(): CWIUser {
  let id = localStorage.getItem(GUEST_KEY);
  if (!id) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    id = `guest-${Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')}`;
    localStorage.setItem(GUEST_KEY, id);
  }
  return { handle: id, paymail: '', publicKey: id, displayName: 'Guest' };
}

function MobileHome() {
  const [user, setUser] = useState<CWIUser | null>(() => {
    const cwi = getStoredCWIUser();
    if (cwi) return cwi;
    return localStorage.getItem(GUEST_KEY) ? guestUser() : null;
  });
  const onLogin = useCallback((u: CWIUser) => setUser(u), []);
  const onRequestLogin = useCallback(() => setUser(guestUser()), []);
  useEffect(() => {
    document.documentElement.classList.add('bw-mobile-app');
    return () => document.documentElement.classList.remove('bw-mobile-app');
  }, []);
  return <MobileApp user={user} onLogin={onLogin} onRequestLogin={onRequestLogin} />;
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const mounted = useMounted();
  const compact = useCompactShell();
  const pathname = usePathname();

  if (!mounted) return <div style={{ visibility: 'hidden' }}>{children}</div>;
  if (compact) return pathname === '/' ? <MobileHome /> : <>{children}</>;
  return (
    <>
      <PocBar />
      <DevLayout>
        {children}
        <Footer />
      </DevLayout>
      <Dock />
    </>
  );
}
