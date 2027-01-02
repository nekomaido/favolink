import { Logo } from '@/components/Logo';
import { version } from '../../../../package.json';

export const SettingsAbout = () => {
  return (
    <div className="flex flex-col gap-6 pt-6 md:pt-12">
      <div className="flex flex-col items-center gap-2 text-center">
        <Logo large defaultBrand />
        <div className="text-muted-foreground text-sm">
          Version {version} · By{' '}
          <a href="https://github.com/nekomaido" target="_blank" rel="noreferrer" className="hover:underline">
            nekomaido
          </a>
        </div>
        <a
          href="https://github.com/nekomaido/favolink"
          target="_blank"
          rel="noreferrer"
          className="text-muted-foreground hover:text-foreground text-sm hover:underline"
        >
          github.com/nekomaido/favolink
        </a>
      </div>
      <p className="text-muted-foreground text-center text-xs">MIT License</p>
    </div>
  );
};
