import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { toast } from 'sonner';
import { UrlSchema, type ItemDraft, type ItemType } from '@/lib/types';
import { safeDecodeURI } from '@/lib/utils';
import { StoreContext } from '@/store/storeContext';
import { api } from '../../../../src/api';
import type { Item } from '../../../../shared';

type Metadata = Pick<Item, 'title' | 'description' | 'image' | 'favicon'>;

function webUrl(value: string) {
  const parsed = UrlSchema.safeParse(value);
  return parsed.success && /^https?:\/\//.test(parsed.data) ? parsed.data : null;
}

function bookmarkOrigin(value: string) {
  const url = webUrl(value);
  return url ? new URL(url).origin : null;
}

function previewUrl(value: string | undefined) {
  const parsed = UrlSchema.safeParse(value);
  return parsed.success ? parsed.data : value;
}

export function useBookmarkMetadata(form: UseFormReturn<ItemDraft>, initial: ItemType) {
  const store = useContext(StoreContext);
  const rawUrl = form.watch('url');
  const url = webUrl(rawUrl);
  const imageUrl = previewUrl(form.watch('image'));
  const faviconSource = useRef(initial.url);
  const lastRequestedUrl = useRef<string | null>(null);
  const latestRequest = useRef(0);
  const [loadingUrl, setLoadingUrl] = useState<string | null>(null);
  const [refreshRequested, setRefreshRequested] = useState(false);

  const fetchMetadata = useCallback(async (target: string, overwrite: boolean) => {
    lastRequestedUrl.current = target;
    const request = ++latestRequest.current;
    setLoadingUrl(target);
    try {
      const data = overwrite
        ? (await store.fetchUrlMetadata(target))?.data
        : await api<Metadata>('metadata', { url: target });
      if (!data || request !== latestRequest.current || target !== webUrl(form.getValues('url'))) return;

      if (overwrite || (!form.getValues('title') && data.title))
        form.setValue('title', data.title || '', { shouldValidate: true });
      if (overwrite || (!form.getValues('description') && data.description))
        form.setValue('description', data.description || '');
      if (overwrite || (!form.getValues('image') && data.image)) {
        form.setValue('image', safeDecodeURI(data.image || ''));
        setRefreshRequested(true);
      }
      const sameSite = bookmarkOrigin(faviconSource.current) === bookmarkOrigin(target);
      if (overwrite || (data.favicon && (!form.getValues('favicon') || !sameSite))) {
        form.setValue('favicon', data.favicon || '');
        faviconSource.current = target;
      }
    } catch (error) {
      // Auto-fill is optional. A failed request still allows manual entry.
      if (overwrite && request === latestRequest.current)
        toast.error(error instanceof Error ? error.message : 'Could not fetch metadata');
    } finally {
      if (request === latestRequest.current) setLoadingUrl(null);
    }
  }, [form, store]);

  useEffect(() => {
    if (initial.id || !url || lastRequestedUrl.current === url) return;
    const { title, description, image, favicon } = form.getValues();
    if (title && description && image && favicon && bookmarkOrigin(url) === bookmarkOrigin(faviconSource.current)) return;

    const timer = setTimeout(() => {
      if (lastRequestedUrl.current !== url) void fetchMetadata(url, false);
    }, 400);
    return () => clearTimeout(timer);
  }, [fetchMetadata, form, initial.id, url]);

  useEffect(() => () => { latestRequest.current++; }, []);

  const refreshMetadata = async () => {
    const valid = await form.trigger('url');
    const target = webUrl(form.getValues('url'));
    if (!valid || !target) {
      toast.error('Please provide a valid URL starting with http or https.', { position: 'top-center' });
      return;
    }
    await fetchMetadata(target, true);
  };

  const faviconFor = (values: ItemDraft) => bookmarkOrigin(values.url) === bookmarkOrigin(faviconSource.current)
    ? values.favicon
    : '';

  return {
    url: rawUrl,
    imageUrl,
    isMetadataLoading: loadingUrl !== null && loadingUrl === url,
    forceImageRefetch: refreshRequested || imageUrl !== previewUrl(initial.image),
    refreshMetadata,
    faviconFor,
  };
}
