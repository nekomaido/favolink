import { type ReactNode, useContext, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { Plus, X } from 'lucide-react';
import { StoreContext } from '@/store/storeContext';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';
import { TagSelect } from '@/components/EditItem/TagSelect';
import type { TagChoice } from '@/lib/types';

type Props = {
  selectedTagsAll: number[];
  selectedTagsSome: number[];
  onSubmit: (changes: { newSelectedTagsAll: TagChoice[]; newSelectedTagsSome: number[] }) => Promise<boolean>;
};

type TagDraft = { common: TagChoice[]; partial: number[] };

const BulkTagEditor = observer(
  ({ selectedTagsAll, selectedTagsSome, onSubmit, close }: Props & { close: () => void }) => {
    const store = useContext(StoreContext);
    const [draft, setDraft] = useState<TagDraft>();
    const { common, partial } = draft ?? { common: selectedTagsAll, partial: selectedTagsSome };
    const [busy, setBusy] = useState(false);
    const commonTags = new Set(common);
    const changed =
      partial.length !== selectedTagsSome.length ||
      common.length !== selectedTagsAll.length ||
      selectedTagsAll.some((id) => !commonTags.has(id));
    const update = (next: TagChoice[]) => {
      const selected = new Set(next);
      setDraft({ common: next, partial: partial.filter((id) => !selected.has(id)) });
    };
    const apply = async () => {
      setBusy(true);
      try {
        if (await onSubmit({ newSelectedTagsAll: common, newSelectedTagsSome: partial })) close();
      } finally {
        setBusy(false);
      }
    };
    return (
      <>
        <strong className="text-sm">Tags for all selected bookmarks</strong>
        <TagSelect value={common} onChange={update} />
        {partial.length > 0 && (
          <>
            <span className="text-muted-foreground text-xs">On some bookmarks</span>
            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-auto">
              {partial.map((id) => {
                const name = store.tags[id]?.title;
                return (
                  <div key={id} className="flex max-w-full items-center rounded-full border px-1">
                    <Button
                      variant="ghost"
                      size="xs"
                      className="min-w-0 shrink rounded-full"
                      disabled={common.length >= 50}
                      aria-label={'Apply #' + name + ' to all'}
                      title="Apply to all"
                      onClick={() => update([...common, id])}
                    >
                      <Plus />
                      <span className="truncate">#{name}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      className="rounded-full"
                      aria-label={'Remove #' + name + ' from all'}
                      title="Remove from all"
                      onClick={() => setDraft({ common, partial: partial.filter((tag) => tag !== id) })}
                    >
                      <X />
                    </Button>
                  </div>
                );
              })}
            </div>
          </>
        )}
        <Button size="sm" onClick={apply} disabled={!changed || busy}>
          {busy && <Spinner />}Apply changes
        </Button>
      </>
    );
  }
);

export function BulkTagSelect({ children, itemIds, ...props }: Props & { children: ReactNode; itemIds: number[] }) {
  const [open, setOpen] = useState(false);
  const editorKey = JSON.stringify([itemIds, props.selectedTagsAll, props.selectedTagsSome]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3" side="top" sideOffset={8}>
        <BulkTagEditor key={editorKey} {...props} close={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
