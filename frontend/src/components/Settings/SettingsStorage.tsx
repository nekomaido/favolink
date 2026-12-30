import { useEffect, useState } from 'react';
import { api } from '../../../../src/api';
import { Button } from '../ui/button';
import { Card, CardContent, CardTitle, CardHeader, CardDescription } from '../ui/card';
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
    if (!confirm('Clear cached previews? Original image URLs will be kept.')) return;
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
    <Card>
      <CardHeader>
        <CardTitle>Image cache</CardTitle>
        <CardDescription>Previews are cached when you open bookmarks.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {data && (
          <>
            <p>
              {data.count} images · {(data.bytes / 1e6).toFixed(2)} MB of {data.budget / 1e9} GB
            </p>
            <progress className="w-full" value={data.bytes} max={data.budget} />
            <Button variant="outline" onClick={clear} disabled={busy || !data.count}>
              Clear cache
            </Button>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </CardContent>
    </Card>
  );
}
