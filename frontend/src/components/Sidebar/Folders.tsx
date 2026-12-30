import { useContext, useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import {
  Library,
  CornerLeftUp,
  Inbox,
  Folder,
  FolderOpen,
  Plus,
  MoreHorizontal,
  ChevronRight,
  FolderPlus,
  Pencil,
  FolderInput,
  Trash2,
} from 'lucide-react';
import { useSidebar } from '@/components/ui/sidebar';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useItemListState } from '@/hooks/useItemListState';
import { StoreContext } from '@/store/storeContext';
import { FolderDialog, type FolderAction } from '../FolderPicker';
import { EditableName } from '../EditableName';
import { useDndMonitor } from '@dnd-kit/core';
import { FolderRow, useDestination, type DragSource } from '../LibraryDrag';

export const Folders = observer(() => {
  const store = useContext(StoreContext);
  const pref = store.prefStore;
  const { folder, selectFolder } = useItemListState();
  const { isMobile, toggleSidebar } = useSidebar();
  const [action, setAction] = useState<FolderAction | null>(null);
  const [collapsed, setCollapsed] = useState<number[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const create = async (parent: number | null) => {
    if (creating) return;
    setCreating(true);
    const saved = await store.createFolder(parent);
    setCreating(false);
    if (!saved) return;
    if (parent) expand(parent);
    selectFolder(saved.id);
    setEditing(saved.id);
  };
  const rows = store.folders;
  const byId = new Map(rows.map((f) => [f.id, f]));
  const parent = byId.get(folder)?.parent;
  useEffect(() => {
    const ancestors = new Set<number>();
    let id = parent;
    while (id) {
      ancestors.add(id);
      id = byId.get(id)?.parent;
    }
    setCollapsed((prev) => prev.filter((n) => !ancestors.has(n)));
  }, [folder, parent, store.folders]);
  const open = (id: number) => {
    selectFolder(id);
    if (isMobile) toggleSidebar();
  };
  const [source, setSource] = useState<DragSource | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const showRootTarget = source?.kind === 'folder' && !!source.parent;
  const all = useDestination(0);
  const unorganized = useDestination(-1);
  const root = useDestination(0, true);
  const expand = (id: number) => setCollapsed((prev) => prev.filter((n) => n !== id));
  const clearDrag = () => {
    setSource(null);
    setHover(null);
  };
  useDndMonitor({
    onDragStart: ({ active }) => setSource(active.data.current as DragSource),
    onDragOver: ({ over }) => setHover(over?.data.current.folder ?? null),
    onDragCancel: clearDrag,
    onDragEnd: async ({ active, over }) => {
      clearDrag();
      if (!over) return;
      const drag = active.data.current as DragSource;
      const id = over.data.current.folder;
      if (drag.kind === 'bookmarks') {
        await store.moveItems(
          drag.items.map((item) => item.id),
          id === -1 ? null : id
        );
      } else {
        const dragged = byId.get(drag.id);
        if (!dragged) return;
        await store.saveFolder({ ...dragged, parent: id || null }, drag.id);
      }
      if (id > 0) expand(id);
    },
  });
  useEffect(() => {
    if (!hover || !collapsed.includes(hover)) return;
    const timeout = setTimeout(() => expand(hover), 480);
    return () => clearTimeout(timeout);
  }, [hover, collapsed]);

  const style =
    'flex h-9 w-full items-center gap-2 rounded-md px-2 text-sm hover:bg-sidebar-accent aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-medium transition-colors duration-100 data-[over=true]:bg-primary/10 data-[over=true]:ring-1 data-[over=true]:ring-inset data-[over=true]:ring-primary/60';
  const count = (n: number) =>
    pref.displayFolderItemCounts && <span className="text-muted-foreground ml-auto text-xs tabular-nums">{n}</span>;
  const tree = (parent: number | null, depth = 0) =>
    (store.folderChildren.get(parent) ?? []).map((f) => {
      const kids = store.folderChildren.has(f.id);
      const expanded = !collapsed.includes(f.id);
      const Icon = folder === f.id || (kids && expanded) ? FolderOpen : Folder;
      return (
        <Collapsible
          key={f.id}
          data-branch={f.id}
          open={expanded}
          onOpenChange={(value) => (value ? expand(f.id) : setCollapsed((prev) => [...prev, f.id]))}
        >
          <FolderRow
            folder={f}
            className={'group/folder cursor-grab select-none ' + style}
            aria-current={folder === f.id ? 'page' : undefined}
          >
            {kids ? (
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="icon-xs" className="-mx-1" aria-label={'Toggle ' + f.title}>
                  <ChevronRight className={expanded ? 'rotate-90 transition-transform' : 'transition-transform'} />
                </Button>
              </CollapsibleTrigger>
            ) : (
              <span className="w-4 shrink-0" />
            )}
            <EditableName
              kind="Folder"
              name={f.title}
              editing={editing === f.id}
              onEdit={() => setEditing(f.id)}
              onActivate={() => open(f.id)}
              onClose={() => setEditing(null)}
              onSave={(title) => store.saveFolder({ title, parent: f.parent }, f.id)}
            >
              <Button
                variant="ghost"
                size="sm"
                className="h-full min-w-0 flex-1 cursor-grab! justify-start px-0! font-normal"
                data-folder-name
                title={f.title}
              >
                <Icon className="text-muted-foreground size-4 shrink-0" />
                <span className="truncate">{f.title}</span>
                {count(store.counts.byFolder[f.id] ?? 0)}
              </Button>
            </EditableName>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  aria-label={'Options for ' + f.title}
                  className="text-muted-foreground hover:text-foreground rounded p-0.5 opacity-0 group-hover/folder:opacity-100 focus:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100"
                >
                  <MoreHorizontal className="size-4" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                onCloseAutoFocus={(event) => {
                  if (document.activeElement?.matches('[data-slot=editable-input]')) event.preventDefault();
                }}
              >
                <DropdownMenuItem disabled={creating} onSelect={() => create(f.id)}>
                  <FolderPlus />
                  New subfolder
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setEditing(f.id)}>
                  <Pencil />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setAction({ mode: 'move', folder: f })}>
                  <FolderInput />
                  Move folder
                </DropdownMenuItem>
                {f.parent && (
                  <DropdownMenuItem onSelect={() => store.saveFolder({ ...f, parent: null }, f.id)}>
                    <CornerLeftUp />
                    Move to root
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setAction({ mode: 'delete', folder: f })}>
                  <Trash2 />
                  Delete folder
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </FolderRow>
          {kids && (
            <CollapsibleContent>
              <div className={depth < 6 ? 'ml-4 flex flex-col border-l pl-1' : 'flex flex-col'}>
                {expanded && tree(f.id, depth + 1)}
              </div>
            </CollapsibleContent>
          )}
        </Collapsible>
      );
    });
  return (
    <nav
      className="no-scrollbar flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pt-2 [&>*]:shrink-0"
      aria-label="Library"
    >
      <button className={style} aria-current={folder === 0 ? 'page' : undefined} onClick={() => open(0)} {...all}>
        <Library className="size-4" />
        <span>All bookmarks</span>
        {count(store.counts.all)}
      </button>
      <button
        className={style}
        aria-current={folder === -1 ? 'page' : undefined}
        onClick={() => open(-1)}
        {...unorganized}
      >
        <Inbox className="size-4" />
        <span>Unorganized</span>
        {count(store.counts.unorganized)}
      </button>
      <div className="text-muted-foreground mt-4 flex items-center gap-0.5 border-t pt-3 pl-2">
        <h2 className="mr-auto text-xs font-semibold tracking-wide uppercase">Folders</h2>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="New folder"
          disabled={creating}
          onClick={() => create(null)}
        >
          <Plus />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="size-7" aria-label="Folder settings">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuCheckboxItem
              checked={pref.includeSubfolderItems}
              onCheckedChange={pref.setIncludeSubfolderItems}
            >
              Include subfolders
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={pref.displayFolderItemCounts}
              onCheckedChange={pref.setDisplayFolderItemCounts}
            >
              Show counts
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {tree(null)}
      <div
        {...root}
        data-drop-root
        className={
          'group/root flex flex-1 flex-col ' + (showRootTarget ? 'sticky bottom-0 z-10 min-h-16 bg-sidebar py-2' : '')
        }
      >
        {showRootTarget && (
          <div className="text-muted-foreground group-data-[over=true]/root:bg-sidebar-accent group-data-[over=true]/root:border-primary group-data-[over=true]/root:text-foreground flex items-center justify-center gap-2 rounded-lg border border-dashed border-current py-3 text-sm">
            <CornerLeftUp className="size-4" />
            Move to root
          </div>
        )}
      </div>
      {action && (
        <FolderDialog
          action={action}
          onClose={(f) => {
            if (f) {
              setCollapsed((prev) => prev.filter((id) => id !== f.parent));
            }
            if (action.mode === 'delete' && folder > 0 && !store.folderPaths.has(folder)) selectFolder(0);
            setAction(null);
          }}
        />
      )}
    </nav>
  );
});
