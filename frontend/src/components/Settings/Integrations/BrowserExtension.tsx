import React from 'react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.tsx';
import { IconPuzzle } from '@tabler/icons-react';
import { Badge } from '@/components/ui/badge.tsx';

export const BrowserExtension = () => {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start gap-4 space-y-0">
        <div className="bg-muted mt-1 flex h-10 w-10 items-center justify-center rounded-lg">
          <IconPuzzle className="text-muted-foreground h-6 w-6" />
        </div>
        <div className="flex flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-lg">Browser Extension</CardTitle>
            <Badge variant="secondary" className="font-normal">
              Chrome
            </Badge>
          </div>
          <CardDescription>
            Load <code>extension/dist</code> as an unpacked extension in Chrome. Set the Favolink address in its options to{' '}
            <code className="break-all">{window.location.origin}</code> and sign in here using the same browser profile.
          </CardDescription>
        </div>
      </CardHeader>
    </Card>
  );
};
