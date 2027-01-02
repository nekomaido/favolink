'use client';

import { Table } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button.tsx';
import { useSidebar } from '@/components/ui/sidebar.tsx';

export const OverviewButton = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { isMobile, toggleSidebar } = useSidebar();
  const active = location.pathname === '/overview';

  return (
    <Button
      variant={active ? 'secondary' : 'ghost'}
      size="icon"
      title={active ? 'Back to library' : 'Overview bookmark manager'}
      aria-label="Overview"
      aria-current={active ? 'page' : undefined}
      onClick={() => {
        navigate((active ? '/' : '/overview') + location.search);
        if (isMobile) toggleSidebar();
      }}
    >
      <Table />
    </Button>
  );
};
