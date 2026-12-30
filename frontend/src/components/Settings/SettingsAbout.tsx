import { Logo } from '@/components/Logo';
import { version } from '../../../../package.json';

export const SettingsAbout = () => {
  return (
    <div className="flex flex-col gap-6 pt-6 md:pt-12">
      <div className="flex flex-col items-center gap-2 text-center">
        <Logo large />
        <div className="text-muted-foreground text-sm">
          Version {version} · By{' '}
          <a href="https://github.com/nekomaido" target="_blank" rel="noreferrer" className="hover:underline">
            nekomaido
          </a>
        </div>
      </div>
      <p className="text-muted-foreground text-center text-xs">MIT License · Original software © 2025 Denis Dvali</p>
    </div>
  );
};
