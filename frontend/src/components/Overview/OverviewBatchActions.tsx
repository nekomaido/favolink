import { useContext, useMemo, useState } from 'react';
import type { Row } from '@tanstack/react-table';
import { Archive, ArchiveRestore, CheckCheck, FolderInput, ListX, RefreshCw, TagsIcon, Trash, X } from 'lucide-react';
import { FolderPicker } from '@/components/FolderPicker';
import { DeleteDialog } from '@/components/Table/Controls/DeleteDialog';
import { BulkTagSelect } from '@/components/Table/Controls/TagSelect';
import { ActionBar, ActionBarClose, ActionBarGroup, ActionBarItem, ActionBarSelection, ActionBarSeparator } from '@/components/ui/action-bar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Spinner } from '@/components/ui/spinner';
import type { ItemType } from '@/lib/types';
import { StoreContext } from '@/store/storeContext';

const keepOpen = (event: Event) => event.preventDefault();

export function OverviewBatchActions({
  selectedRows, matchCount, allMatchingSelected, clearSelection, selectAllMatching,
}: {
  selectedRows: Row<ItemType>[];
  matchCount: number;
  allMatchingSelected: boolean;
  clearSelection: () => void;
  selectAllMatching: () => void;
}) {
  const store = useContext(StoreContext);
  const [barContainer, setBarContainer] = useState<HTMLDivElement | null>(null);
  const [moving, setMoving] = useState(false);
  const [destFolder, setDestFolder] = useState<number | null>(null);
  const [busyAction, setBusyAction] = useState<'delete' | 'refetch' | 'archive' | null>(null);
  const selectedIds = useMemo(() => selectedRows.map((r) => r.original.id), [selectedRows]);
  const selectedCount = selectedIds.length;
  const restore = selectedCount > 0 && selectedRows.every((r) => r.original.archived);

  const { selectedTagsAll, selectedTagsSome } = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const r of selectedRows) {
      for (const t of r.original.tags) counts[t] = (counts[t] ?? 0) + 1;
    }
    const all: number[] = [];
    const some: number[] = [];
    for (const [id, n] of Object.entries(counts)) {
      if (n === selectedCount) all.push(Number(id));
      else some.push(Number(id));
    }
    return { selectedTagsAll: all, selectedTagsSome: some };
  }, [selectedRows, selectedCount]);

  return (
    <div ref={setBarContainer}>
      <ActionBar
        open={!!barContainer && selectedCount > 0}
        onOpenChange={(open) => {
          if (!open) clearSelection();
        }}
        onEscapeKeyDown={(event) => {
          if (document.querySelector('[role="dialog"], [role="alertdialog"]')) event.preventDefault();
        }}
        aria-label="Overview batch actions"
        portalContainer={barContainer}
        className="absolute max-w-[calc(100%-1rem)] gap-1 whitespace-nowrap shadow-lg @xl/main:gap-2"
      >
        <ActionBarSelection aria-live="polite" className="gap-1 border-0 px-1">
          {selectedCount}
          <span className="hidden @md/main:inline">selected</span>
        </ActionBarSelection>
        <ActionBarSeparator />
        <ActionBarGroup className="gap-1">
          <ActionBarItem
            aria-label={allMatchingSelected ? 'Clear all' : 'Select all matching'}
            title={allMatchingSelected ? 'Clear selection' : `Select all ${matchCount} matching`}
            onSelect={keepOpen}
            onClick={selectAllMatching}
          >
            {allMatchingSelected ? <ListX /> : <CheckCheck />}
            <span className="hidden @2xl/main:inline">{allMatchingSelected ? 'Clear all' : 'Select all'}</span>
          </ActionBarItem>
          <Popover open={moving} onOpenChange={setMoving}>
            <PopoverTrigger asChild>
              <ActionBarItem aria-label="Move bookmarks" title="Move" onSelect={keepOpen}>
                <FolderInput />
                <span className="hidden @2xl/main:inline">Move</span>
              </ActionBarItem>
            </PopoverTrigger>
            <PopoverContent className="grid gap-3">
              <strong className="text-sm">Move {selectedCount} bookmark{selectedCount === 1 ? '' : 's'} to folder</strong>
              <FolderPicker value={destFolder} onChange={setDestFolder} />
              <Button
                onClick={async () => {
                  if (await store.moveItems(selectedIds, destFolder)) {
                    setMoving(false);
                    clearSelection();
                  }
                }}
              >
                Move bookmarks
              </Button>
            </PopoverContent>
          </Popover>
          <BulkTagSelect
            itemIds={selectedIds}
            selectedTagsAll={selectedTagsAll}
            selectedTagsSome={selectedTagsSome}
            onSubmit={({ newSelectedTagsAll, newSelectedTagsSome }) =>
              store.updateItemsTags({
                itemIds: selectedIds,
                newSelectedTagsAll,
                newSelectedTagsSome,
              })
            }
          >
            <ActionBarItem aria-label="Edit tags" title="Tags" onSelect={keepOpen}>
              <TagsIcon />
              <span className="hidden @2xl/main:inline">Tags</span>
            </ActionBarItem>
          </BulkTagSelect>
          <ActionBarItem
            aria-label="Refetch metadata"
            title="Refetch metadata"
            disabled={busyAction !== null}
            onSelect={keepOpen}
            onClick={async () => {
              setBusyAction('refetch');
              await store.refetchItemsMetadata(selectedIds);
              setBusyAction(null);
            }}
          >
            {busyAction === 'refetch' ? <Spinner /> : <RefreshCw />}
            <span className="hidden @2xl/main:inline">Refetch</span>
          </ActionBarItem>
          <ActionBarItem
            aria-label={restore ? 'Restore selected' : 'Archive selected'}
            title={restore ? 'Restore' : 'Archive'}
            disabled={busyAction !== null}
            onSelect={keepOpen}
            onClick={async () => {
              setBusyAction('archive');
              if (await store.archiveItems(selectedIds, restore)) {
                clearSelection();
              }
              setBusyAction(null);
            }}
          >
            {busyAction === 'archive' ? <Spinner /> : restore ? <ArchiveRestore /> : <Archive />}
            <span className="hidden @3xl/main:inline">{restore ? 'Restore' : 'Archive'}</span>
          </ActionBarItem>
          <DeleteDialog
            onConfirm={async () => {
              setBusyAction('delete');
              if (await store.deleteItems(selectedIds)) {
                clearSelection();
              }
              setBusyAction(null);
            }}
            itemsCount={selectedCount}
          >
            <ActionBarItem
              aria-label="Delete selected"
              title="Delete"
              disabled={busyAction !== null}
              onSelect={keepOpen}
            >
              {busyAction === 'delete' ? <Spinner /> : <Trash />}
              <span className="hidden @2xl/main:inline">Delete</span>
            </ActionBarItem>
          </DeleteDialog>
        </ActionBarGroup>
        <ActionBarSeparator />
        <ActionBarClose aria-label="Clear selection" title="Exit selection" asChild>
          <Button variant="ghost" size="icon-sm">
            <X />
          </Button>
        </ActionBarClose>
      </ActionBar>
    </div>
  );
}
