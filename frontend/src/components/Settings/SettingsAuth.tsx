import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { LogOut, UserRound } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import * as React from 'react';
import { StoreContext } from '@/store/storeContext.ts';
import { UserCreate } from '@/components/Settings/Auth/UserCreate.tsx';
import { UserUsernameEdit } from '@/components/Settings/Auth/UserUsernameEdit.tsx';
import { UserPasswordEdit } from '@/components/Settings/Auth/UserPasswordEdit.tsx';

export const SettingsAuth = observer(() => {
  const store = React.useContext(StoreContext);
  React.useEffect(() => {
    store.getUser();
  }, [store]);

  if (!store.user) {
    return <UserCreate />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="bg-muted/40 flex items-center gap-3 rounded-xl border p-3">
        <div className="bg-background flex size-10 shrink-0 items-center justify-center rounded-full border">
          <UserRound className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-muted-foreground text-xs">Signed in as</p>
          <p className="truncate text-sm font-semibold" title={store.user.username}>
            {store.user.username}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={store.logOut}>
          <LogOut />
          Log out
        </Button>
      </div>
      <UserUsernameEdit />
      <Separator />
      <UserPasswordEdit />
    </div>
  );
});
