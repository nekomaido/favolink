import { useContext } from 'react';
import { Button } from '@/components/ui/button';
import { StoreContext } from '@/store/storeContext';

export const SettingsExport = () => {
  const store = useContext(StoreContext);
  return (
    <section className="grid gap-3">
      <h3 className="font-semibold tracking-tight">Export bookmarks</h3>
      <p className="text-muted-foreground text-sm leading-relaxed">
        Save a JSON backup of your library or use HTML to open your bookmarks in another browser.
      </p>
      <div className="flex flex-wrap justify-end gap-2">
        {['JSON', 'HTML'].map((format) => (
          <Button key={format} variant="outline" onClick={() => store.exportBookmarks(format)}>
            Export {format}
          </Button>
        ))}
      </div>
    </section>
  );
};
