import { useDialogFocus } from '@/hooks/useDialogFocus';
import { useContext, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { FolderPlus, FolderRoot, Inbox } from 'lucide-react';
import { FolderIcon } from './FolderIcon';
import { Button } from '@/components/ui/button';
import { NameInput } from './EditableName';
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { StoreContext } from '@/store/storeContext';
import type { Folder } from '../../../shared';

export const FolderSelect = observer(
  ({
    value,
    onChange,
    exclude,
    parentPicker = false,
  }: {
    value: number | null;
    onChange: (id: number | null) => void;
    exclude?: number;
    parentPicker?: boolean;
  }) => {
    const store = useContext(StoreContext);
    const blocked = new Set<number>();
    if (exclude) {
      blocked.add(exclude);
      for (const id of blocked) {
        for (const child of store.folderChildren.get(id) ?? []) blocked.add(child.id);
      }
    }
    const options = [...store.folderPaths].filter(([id]) => !blocked.has(id));
    const EmptyIcon = parentPicker ? FolderRoot : Inbox;
    return (
      <Select value={String(value ?? 0)} onValueChange={(id) => onChange(Number(id) || null)}>
        <SelectTrigger
          aria-label={parentPicker ? 'Parent folder' : 'Folder'}
          className="w-full min-w-0 flex-1 *:data-[slot=select-value]:min-w-0"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="w-(--radix-select-trigger-width) max-h-[min(18rem,var(--radix-select-content-available-height))]">
          <SelectItem value="0">
            <EmptyIcon />
            {parentPicker ? 'Root' : 'Unorganized'}
          </SelectItem>
          {options.length > 0 && <SelectSeparator />}
          {options.map(([id, path]) => (
            <SelectItem key={id} value={String(id)} className="*:last:min-w-0">
              <FolderIcon folder={store.folderById.get(id)} />
              <span className="truncate" title={path}>
                {path}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
);

export type FolderAction = { mode: 'move' | 'delete'; folder: Folder };

export const FolderDialog = observer(
  ({ action, onClose }: { action: FolderAction; onClose: (saved?: Folder) => void }) => {
    const store = useContext(StoreContext);
    const { mode, folder } = action;
    const [parent, setParent] = useState(folder.parent);
    const [busy, setBusy] = useState(false);
    const deleting = mode === 'delete';
    const submit = async (e: React.FormEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (busy) return;
      setBusy(true);
      try {
        if (deleting) {
          if (await store.deleteFolder(folder.id)) onClose();
        } else {
          const saved = await store.saveFolder({ title: folder.title, parent }, folder.id);
          if (saved) onClose(saved);
        }
      } finally {
        setBusy(false);
      }
    };
    const focusProps = useDialogFocus();
    return (
      <Dialog
        open
        onOpenChange={(v) => {
          if (!v && !busy) onClose();
        }}
      >
        <DialogContent {...focusProps} className="sm:max-w-sm" onKeyDown={(e) => e.stopPropagation()}>
          <DialogTitle>{deleting ? 'Delete folder' : 'Move folder'}</DialogTitle>
          <DialogDescription className={deleting ? 'break-words' : 'sr-only'}>
            {deleting
              ? 'Delete “' +
                folder.title +
                '” and all its subfolders? Their bookmarks will move to Unorganized and keep their tags.'
              : 'Choose a parent for this folder.'}
          </DialogDescription>
          <form onSubmit={submit} className="grid min-w-0 gap-4">
            {!deleting && (
              <div className="grid min-w-0 gap-2 text-sm">
                <span className="font-medium">Parent folder</span>
                <FolderSelect parentPicker value={parent} onChange={setParent} exclude={folder.id} />
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onClose()}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy} variant={deleting ? 'destructive' : 'default'}>
                {deleting ? 'Delete folder' : 'Move folder'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    );
  }
);

export const FolderPicker = observer(function FolderPicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const store = useContext(StoreContext);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Folder | null>(null);
  if (editing)
    return (
      <NameInput
        name={editing.title}
        kind="Folder"
        onClose={() => setEditing(null)}
        onSave={(title) => store.saveFolder({ title, parent: editing.parent }, editing.id)}
      />
    );
  return (
    <div className="flex min-w-0 items-center gap-2">
      <FolderSelect value={value} onChange={onChange} />
      <Button
        type="button"
        variant="outline"
        size="icon"
        title="New folder"
        aria-label="New folder"
        disabled={creating}
        onClick={async () => {
          setCreating(true);
          const created = await store.createFolder(value);
          setCreating(false);
          if (created) {
            onChange(created.id);
            setEditing(created);
          }
        }}
      >
        <FolderPlus />
      </Button>
    </div>
  );
});
