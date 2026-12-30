'use client';

import * as React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button.tsx';
import { StoreContext } from '@/store/storeContext.ts';
import { observer } from 'mobx-react-lite';
import { useSidebar } from '@/components/ui/sidebar.tsx';

export const SettingsButton = observer(() => {
  const store = React.useContext(StoreContext);
  const { isMobile, toggleSidebar } = useSidebar();

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => {
        store.setPreSelectedItemSettingsModal(null);
        store.setIsSettingsModalOpen(true);
        if (isMobile) {
          toggleSidebar();
        }
      }}
    >
      <span className="sr-only">Settings</span>
      <SlidersHorizontal />
    </Button>
  );
});
