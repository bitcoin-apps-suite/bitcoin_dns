'use client';

import React, { useState, useEffect } from 'react';
import DevSidebar from './DevSidebar';
import Taskbar from './Taskbar';
import { useBitcoinOS } from '@/lib/utils/useBitcoinOS';

interface DevLayoutProps {
  children: React.ReactNode;
}

const DevLayout: React.FC<DevLayoutProps> = ({ children }) => {
  // Only mounted on the client (see mobile/AppShell.tsx), so localStorage is safe here.
  const [isCollapsed, setIsCollapsed] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem('devSidebarCollapsed') === 'true'
  );
  const { isInOS, setTitle } = useBitcoinOS();

  useEffect(() => {
    // Set app title when running in Bitcoin OS
    if (isInOS) {
      setTitle('Bitcoin DNS');
    }
  }, [isInOS, setTitle]);

  const handleCollapsedChange = (collapsed: boolean) => {
    setIsCollapsed(collapsed);
  };

  return (
    <>
      {!isInOS && <Taskbar />}
      {!isInOS && <DevSidebar onCollapsedChange={handleCollapsedChange} />}
      <div className={`app-container ${isInOS ? '' : (isCollapsed ? 'with-dev-sidebar-collapsed' : 'with-dev-sidebar')}`}>
        {children}
      </div>
    </>
  );
};

export default DevLayout;