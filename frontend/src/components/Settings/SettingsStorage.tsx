import { useEffect, useState } from 'react';
import { api } from '../../../../src/api';
import { Button } from '../ui/button';
import { ConfirmDialog } from '@/components/ConfirmDialog';

type Usage = { count: number; bytes: number; budget: number };
export function SettingsStorage() {
  const [data, set] = useState<Usage>(),
    [error, report] = useState(''),
    [busy, wait] = useState(false);
  useEffect(() => {
    api<Usage>('storage')
      .then(set)
      .catch((e) => report(e.message));
  }, []);
  async function clear() {
    wait(true);
    try {
      let remaining = data.count;
      while (remaining > 0) {
        const next = await api<Usage>('storage', {}, 'DELETE');
        if (next.count >= remaining) break;
        remaining = next.count;
      }
      set(await api<Usage>('storage'));
    } catch (e) {
      report(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <section className="grid gap-4">
      <div className="space-y-1">
        <h3 className="font-semibold tracking-tight">Image cache</h3>
        <p className="text-muted-foreground text-sm">Favolink caches previews when you open bookmarks.</p>
      </div>
      {data && (
        <>
          <div className="bg-muted/40 grid gap-3 rounded-xl border p-4">
            <div className="flex flex-wrap justify-between gap-1 text-sm tabular-nums">
              <span>
                {data.count} {data.count === 1 ? 'image' : 'images'}
              </span>
              <span className="text-muted-foreground">
                {(data.bytes / 1e6).toFixed(2)} MB of {data.budget / 1e9} GB
              </span>
            </div>
            <progress
              aria-label="Image cache usage"
              className="bg-muted h-2 w-full appearance-none overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary"
              value={data.bytes}
              max={data.budget}
            />
          </div>
          <ConfirmDialog
            title="Clear image cache?"
            description="This removes cached previews. Your bookmarks and original image URLs will be kept."
            action="Clear cache"
            onConfirm={clear}
          >
            <Button variant="outline" className="justify-self-end" disabled={busy || !data.count}>
              Clear cache
            </Button>
          </ConfirmDialog>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
