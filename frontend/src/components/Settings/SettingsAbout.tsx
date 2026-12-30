import { Logo } from '@/components/Logo';
import { StoreContext } from '@/store/storeContext';
import { useContext } from 'react';

export const SettingsAbout = () => {
  const store = useContext(StoreContext);
  return (
    <div className="flex flex-col gap-6 pt-6 md:pt-12">
      <div className="flex flex-col items-center gap-2 text-center">
        <Logo large />
        <div className="text-muted-foreground text-sm">
          Version {store.appInfo?.installed_version} · By{' '}
          <a href="https://github.com/nekomaido" target="_blank" rel="noreferrer" className="hover:underline">
            nekomaido
          </a>
        </div>
        <p className="text-sm">Your private bookmark library</p>
        <code className="bg-muted max-w-full select-all rounded px-2 py-1 text-xs break-all">
          {window.location.origin}
        </code>
      </div>
      <p className="text-muted-foreground text-center text-xs">MIT License · Original software © 2025 Denis Dvali</p>
    </div>
  );
};
