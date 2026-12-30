import { ScrollArea } from '@/components/ui/scroll-area';
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from '@/components/ui/item';
import { ChevronRightIcon, ChevronsDownUp, ChevronsUpDown, Image as ImageIcon } from 'lucide-react';
import React, { startTransition, useEffect, useMemo } from 'react';
import { api } from '../../../../src/api';
import type { Item as BookmarkRecord } from '../../../../shared';
import { cn, safeDecodeURI } from '@/lib/utils.ts';
import { UrlSchema } from '@/lib/types.ts';
import { PreviewImage } from '@/components/Table/Fields/PreviewImage.tsx';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button.tsx';
import { useLocation, useNavigate } from 'react-router-dom';
import { observer } from 'mobx-react-lite';
import { Card, CardContent } from '@/components/ui/card.tsx';
import { useUrlState } from '@/hooks/useUrlState.ts';

const normalizeUrl = (u: string) => {
  try {
    const { host, pathname, search, hash } = new URL(u);
    return host.replace(/^www\./, '') + pathname.replace(/\/$/, '') + search + hash;
  } catch {
    return u;
  }
};

const extractDomain = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return u;
  }
};

export const DuplicatesList = observer(({ url }: { url: string }) => {
  const navigate = useNavigate();
  const { searchParams } = useUrlState();
  const { hash } = useLocation();
  const isExpandedParam = useMemo(() => Boolean(searchParams.get('expand-duplicates')), [searchParams]);

  let validUrl = null;
  try {
    validUrl = UrlSchema.parse(url);
  } catch {
    /* empty */
  }

  const [related, setRelated] = React.useState<BookmarkRecord[]>([]);
  useEffect(() => {
    let active = true;
    setRelated([]);
    if (!validUrl) return;
    const t = setTimeout(
      () =>
        api<BookmarkRecord[]>('related', { url: validUrl })
          .then((rows) => {
            if (active) setRelated(rows);
          })
          .catch(() => {}),
      300
    );
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [validUrl]);
  const items = useMemo(() => {
    return related.map((item) => ({
      ...item,
      updated_at: item.updated,
      normalizedUrl: normalizeUrl(item.url),
      domain: extractDomain(item.url),
    }));
  }, [related]);

  const exactMatches = useMemo(() => {
    if (!validUrl) {
      return [];
    }
    const normalizedUrl = normalizeUrl(validUrl);
    if (normalizedUrl === '') {
      return [];
    }
    return items.filter((item) => item.normalizedUrl === normalizedUrl);
  }, [items, validUrl]);

  const domainMatches = useMemo(() => {
    if (!validUrl) {
      return [];
    }
    const urlDomain = extractDomain(validUrl);
    if (urlDomain === '') {
      return [];
    }
    return items.filter((item) => item.domain === urlDomain && !exactMatches.includes(item));
  }, [items, validUrl, exactMatches]);

  const openItem = (itemID: number) => {
    navigate(`/edit-item/${itemID}?show-back=1`);
  };

  const onOpenChange = (isOpen: boolean) => {
    startTransition(() => {
      const next = new URLSearchParams(searchParams);
      if (isOpen) next.set('expand-duplicates', '1');
      else next.delete('expand-duplicates');
      navigate({ search: next.toString(), hash }, { replace: true });
    });
  };

  const exactMatchesCount = exactMatches.length;
  const domainMatchesCount = domainMatches.length;
  const totalMatchesCount = exactMatchesCount + domainMatchesCount;
  if (totalMatchesCount === 0) {
    return null;
  }

  const ItemCard = (item, highlightedText) => {
    const decodedHightlightedText = safeDecodeURI(highlightedText);
    const [before, after] = item.url.split(decodedHightlightedText);

    return (
      <Item variant="outline" size="sm" className="bookmark_item flex-nowrap" asChild key={item.id}>
        <a
          href="#"
          onClick={(e) => {
            e.preventDefault();
            openItem(item.id);
          }}
        >
          <ItemMedia>
            {item.image === '' ? (
              <div
                className="text-muted-foreground bg-muted flex size-16 items-center justify-center rounded-md"
                title="No image"
              >
                <ImageIcon />
              </div>
            ) : (
              <PreviewImage
                inline
                imageUrl={item.image}
                item={item}
                className="max-h-[64px] w-auto rounded-md object-contain shadow-sm"
              />
            )}
          </ItemMedia>
          <ItemContent>
            <ItemTitle className="line-clamp-1 wrap-anywhere">{item.title}</ItemTitle>
            <ItemDescription className="line-clamp-1 wrap-anywhere">
              {before}
              <span className="bg-destructive/10 text-destructive">{decodedHightlightedText}</span>
              {after}
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <ChevronRightIcon className="size-4" />
          </ItemActions>
        </a>
      </Item>
    );
  };

  return (
    <Card className="p-0">
      <CardContent className="p-0">
        <Collapsible className="m-0" defaultOpen={isExpandedParam} onOpenChange={onOpenChange}>
          <CollapsibleTrigger asChild>
            <Button variant="link" className="group w-full px-4! py-6">
              Possible duplicate –{' '}
              {exactMatchesCount > 0 && `${exactMatchesCount} exact ${exactMatchesCount === 1 ? 'match' : 'matches'}`}
              {domainMatchesCount > 0 && exactMatchesCount > 0 && ' and '}
              {domainMatchesCount > 0 &&
                `${domainMatchesCount} domain ${domainMatchesCount === 1 ? 'match' : 'matches'}`}
              <ChevronsDownUp className="ml-auto hidden group-data-[state=open]:block" />
              <ChevronsUpDown className="ml-auto group-data-[state=open]:hidden" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="p-0">
            <ScrollArea className={cn('w-full', totalMatchesCount > 3 ? 'h-73' : '')}>
              <div className="flex w-full flex-col gap-2 px-3 pb-3">
                {exactMatches.map((item) => ItemCard(item, item.normalizedUrl))}
                {domainMatches.map((item) => ItemCard(item, item.domain))}
              </div>
            </ScrollArea>
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
});
