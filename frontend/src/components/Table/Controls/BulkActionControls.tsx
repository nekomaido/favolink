import {
  ActionBar,
  ActionBarGroup,
  ActionBarItem,
  ActionBarClose,
  ActionBarSelection,
  ActionBarSeparator,
} from '@/components/ui/action-bar';
import type { Table } from '@tanstack/react-table';
import type { ItemType } from '@/lib/types';
import { FolderPicker } from '@/components/FolderPicker';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import * as React from 'react';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button.tsx';
import { Archive, ArchiveRestore, CheckCheck, FolderInput, ListX, RefreshCw, TagsIcon, Trash, X } from 'lucide-react';
import { StoreContext } from '@/store/storeContext.ts';
import { Spinner } from '@/components/ui/spinner.tsx';
import { DeleteDialog } from '@/components/Table/Controls/DeleteDialog.tsx';
import { BulkTagSelect } from '@/components/Table/Controls/TagSelect.tsx';
import { observer } from 'mobx-react-lite';

const keepOpen = (event: Event) => event.preventDefault();

export function PageSelectionButton({ table, inBar = false }: { table: Table<ItemType>; inBar?: boolean }) {
  const allSelected = table.getIsAllPageRowsSelected();
  const label = allSelected ? 'Clear all' : 'Select all';
  const Icon = allSelected ? ListX : CheckCheck;
  const props = {
    'aria-label': label,
    title: allSelected ? 'Clear selection on this page' : 'Select all bookmarks on this page',
    onClick: () => table.toggleAllPageRowsSelected(!allSelected),
  };
  return inBar ? (
    <ActionBarItem {...props} onSelect={keepOpen}>
      <Icon />
      <span className="hidden @2xl/main:inline">{label}</span>
    </ActionBarItem>
  ) : (
    <Button {...props} data-page-action="" variant="outline" className="w-9 px-0 @4xl/main:w-24">
      <Icon className="@4xl/main:hidden" />
      <span className="hidden @4xl/main:inline">{label}</span>
    </Button>
  );
}

export const BulkActionControls = observer(({ table, onClose }: { table: Table<ItemType>; onClose: () => void }) => {
  const [container, setContainer] = React.useState<HTMLDivElement | null>(null);
  const store = React.useContext(StoreContext);
  const [deleteInProgress, setDeleteInProgress] = React.useState(false);
  const [fetchInProgress, setFetchInProgress] = React.useState(false);
  const [dest, setDest] = React.useState<number | null>(null);
  const [moving, setMoving] = React.useState(false);
  const selectedRows = table.getFilteredSelectedRowModel().rows;
  const restore = !!selectedRows[0]?.original.archived;
  const ArchiveIcon = restore ? ArchiveRestore : Archive;
  const archiveLabel = restore ? 'Restore' : 'Archive';
  const selectedRowsCount = selectedRows.length;
  const selectedItemIds = useMemo(() => selectedRows.map((row) => row.original.id), [selectedRows]);

  const deleteSelected = async () => {
    setDeleteInProgress(true);
    const result = await store.deleteItems(selectedItemIds);
    if (result) onClose();
    setDeleteInProgress(false);
  };

  const refetchSelected = async () => {
    setFetchInProgress(true);
    await store.refetchItemsMetadata(selectedItemIds);
    setFetchInProgress(false);
  };

  const updateTagsSelected = async ({ newSelectedTagsAll, newSelectedTagsSome }) => {
    return store.updateItemsTags({
      itemIds: selectedItemIds,
      newSelectedTagsAll,
      newSelectedTagsSome,
    });
  };

  const selectedTags = selectedRows.map((row) => row.original.tags).flat();

  // Count occurrences of each tag
  const selectedRowsCountByTag = selectedTags.reduce(
    (count, tagID) => ((count[tagID] = (count[tagID] || 0) + 1), count),
    {}
  );
  const selectedTagsAll = Object.keys(selectedRowsCountByTag)
    .filter((tagID) => selectedRowsCountByTag[tagID] === selectedRowsCount)
    .map((tagID) => Number(tagID));
  const selectedTagsSome = Object.keys(selectedRowsCountByTag)
    .filter((tagID) => selectedRowsCountByTag[tagID] < selectedRowsCount)
    .map((tagID) => Number(tagID));
  return (
    <div ref={setContainer}>
      <ActionBar
        open={!!container && selectedRowsCount > 0}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        onEscapeKeyDown={(event) => {
          if (document.querySelector('[data-dragging], [role="dialog"], [role="alertdialog"]')) event.preventDefault();
        }}
        aria-label="Bookmark actions"
        portalContainer={container}
        className="absolute max-w-[calc(100%-1rem)] gap-1 whitespace-nowrap shadow-lg @xl/main:gap-2"
      >
        <ActionBarSelection aria-live="polite" className="gap-1 border-0 px-1">
          {selectedRowsCount}
          <span className="hidden @md/main:inline">selected</span>
        </ActionBarSelection>
        <ActionBarSeparator />
        <ActionBarGroup className="gap-1">
          <PageSelectionButton table={table} inBar />
          <Popover open={moving} onOpenChange={setMoving}>
            <PopoverTrigger asChild>
              <ActionBarItem aria-label="Move bookmarks" title="Move" onSelect={keepOpen}>
                <FolderInput />
                <span className="hidden @2xl/main:inline">Move</span>
              </ActionBarItem>
            </PopoverTrigger>
            <PopoverContent className="grid gap-3">
              <strong className="text-sm">Move to folder</strong>
              <FolderPicker value={dest} onChange={setDest} />
              <Button
                onClick={async () => {
                  if (await store.moveItems(selectedItemIds, dest)) {
                    setMoving(false);
                    onClose();
                  }
                }}
              >
                Move bookmarks
              </Button>
            </PopoverContent>
          </Popover>
          <BulkTagSelect
            itemIds={selectedItemIds}
            selectedTagsAll={selectedTagsAll}
            selectedTagsSome={selectedTagsSome}
            onSubmit={updateTagsSelected}
          >
            <ActionBarItem aria-label="Edit tags" title="Tags" onSelect={keepOpen}>
              <TagsIcon />
              <span className="hidden @2xl/main:inline">Tags</span>
            </ActionBarItem>
          </BulkTagSelect>
          <ActionBarItem
            aria-label="Refetch metadata"
            title="Refetch metadata"
            disabled={fetchInProgress}
            onSelect={keepOpen}
            onClick={refetchSelected}
          >
            {fetchInProgress ? <Spinner /> : <RefreshCw />}
            <span className="hidden @2xl/main:inline">Refetch</span>
          </ActionBarItem>
          <ActionBarItem
            aria-label={archiveLabel + ' selected'}
            title={archiveLabel}
            onSelect={keepOpen}
            onClick={async () => {
              if (await store.archiveItems(selectedItemIds, restore)) onClose();
            }}
          >
            <ArchiveIcon />
            <span className="hidden @3xl/main:inline">{archiveLabel}</span>
          </ActionBarItem>
          <DeleteDialog onConfirm={deleteSelected} itemsCount={selectedRowsCount}>
            <ActionBarItem aria-label="Delete selected" title="Delete" disabled={deleteInProgress} onSelect={keepOpen}>
              {deleteInProgress ? <Spinner /> : <Trash />}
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
});
