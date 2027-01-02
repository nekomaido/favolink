import * as React from 'react';
import { Globe } from 'lucide-react';
import { cn } from '@/lib/utils.ts';
import type { ItemType } from '@/lib/types.ts';

export const BookmarkFavicon = ({
  item,
  className,
  fallbackClassName,
}: {
  item: ItemType | null;
  className?: string;
  fallbackClassName?: string;
}) => {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const version = item?.updated ?? item?.updated_at;
  const src = item?.id
    ? '/api/v1/favicons/' + item.id + (version ? '?v=' + encodeURIComponent(version) : '')
    : '';

  if (!src || failedSrc === src) {
    return <Globe className={cn('text-muted-foreground size-4 shrink-0', fallbackClassName)} aria-hidden="true" />;
  }

  return (
    <img
      key={src}
      draggable={false}
      alt=""
      loading="lazy"
      src={src}
      className={cn('size-4 shrink-0 object-cover', className)}
      onError={() => setFailedSrc(src)}
    />
  );
};
