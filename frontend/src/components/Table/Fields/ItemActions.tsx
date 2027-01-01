import React from 'react';
import { StoreContext } from '@/store/storeContext.ts';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.tsx';
import { Button } from '@/components/ui/button.tsx';
import { Archive, ArchiveRestore, EllipsisVertical, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { DeleteDialog } from '@/components/Table/Controls/DeleteDialog.tsx';

export const ItemsActions = ({ row }) => {
  const [deleting, setDeleting] = React.useState(false);
  const itemID = row.original.id;
  const restore = !!row.original.archived;
  const ArchiveIcon = restore ? ArchiveRestore : Archive;
  const store = React.useContext(StoreContext);
  const handleEdit = () => {
    store.openItemEditModal(itemID);
  };

  const handleRefetch = async () => {
    const result = await store.refetchItemsMetadata([itemID]);
    if (!result) {
      return;
    }
    store.fetchItems();
  };

  const handleDelete = async () => {
    const result = await store.deleteItems([itemID]);
    if (!result) {
      return;
    }
    store.fetchItems();
  };

  return (
    <div className="flex gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="onhover-visible">
            <EllipsisVertical />
            <span className="sr-only">Open menu</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={handleEdit}>
            <Pencil /> Edit bookmark
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={handleRefetch}>
            <RefreshCw /> Refetch metadata
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void store.archiveItems([itemID], restore)}>
            <ArchiveIcon /> {restore ? 'Restore' : 'Archive'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {deleting && <DeleteDialog open onOpenChange={setDeleting} onConfirm={handleDelete} itemsCount={1} />}
    </div>
  );
};
