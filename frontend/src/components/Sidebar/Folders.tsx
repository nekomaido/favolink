import {
  ContextMenu,
  ContextMenuTrigger,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
} from '@/components/ui/context-menu';
import { useContext, useEffect, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { ContextMenu as Menu } from 'radix-ui';
import { ARCHIVED, folderColors } from '../../../../shared';
import { ColorSwatch } from '@/components/ui/color-swatch';
import {
  Check,
  Archive,
  Library,
  CornerLeftUp,
  Inbox,
  Plus,
  Settings2,
  ChevronRight,
  FolderPlus,
  Pencil,
  FolderInput,
  Trash2,
} from 'lucide-react';
import { useSidebar } from '@/components/ui/sidebar';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu';
import { useItemListState } from '@/hooks/useItemListState';
import { StoreContext } from '@/store/storeContext';
import { FolderDialog, type FolderAction } from '../FolderPicker';
import { EditableName } from '../EditableName';
import { FolderIcon } from '../FolderIcon';
import { FolderIconMenu } from './FolderIconMenu';
import { useDndMonitor } from '@dnd-kit/core';
import { FolderRow, useDestination, type DragSource } from '../LibraryDrag';

const palette = { Default: null, ...folderColors };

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
  const byId = store.folderById;
  const parent = byId.get(folder)?.parent;
  useEffect(() => {
    const ancestors = new Set<number>();
    let id = parent;
    while (id) {
      ancestors.add(id);
      id = byId.get(id)?.parent;
    }
    setCollapsed((prev) => prev.filter((n) => !ancestors.has(n)));
  }, [folder, parent, byId]);
  const open = (id: number) => {
    selectFolder(id);
    if (isMobile) toggleSidebar();
  };
  const [source, setSource] = useState<DragSource | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const showRootTarget = source?.kind === 'folder' && !!source.parent;
  const all = useDestination(0);
  const unorganized = useDestination(-1);
  const archived = useDestination(ARCHIVED);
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
        const ids = drag.items.map((item) => item.id);
        if (id === ARCHIVED || id === 0) await store.archiveItems(ids, id === 0);
        else await store.moveItems(ids, id === -1 ? null : id);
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
  const count = (n: number) => <span className="text-muted-foreground ml-auto text-xs tabular-nums">{n}</span>;
  const tree = (parent: number | null, depth = 0) =>
    (store.folderChildren.get(parent) ?? []).map((f) => {
      const kids = store.folderChildren.has(f.id);
      const expanded = !collapsed.includes(f.id);
      return (
        <Collapsible
          key={f.id}
          data-branch={f.id}
          open={expanded}
          onOpenChange={(value) => (value ? expand(f.id) : setCollapsed((prev) => [...prev, f.id]))}
        >
          <ContextMenu>
            <ContextMenuTrigger asChild disabled={editing === f.id || !!source}>
              <FolderRow
                folder={f}
                className={'cursor-grab select-none ' + style}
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
                  className={buttonVariants({
                    variant: 'ghost',
                    size: 'sm',
                    className: 'h-full! min-w-0 flex-1 cursor-grab! justify-start! px-0! font-normal!',
                  })}
                  icon={
                    <span data-folder-handle>
                      <FolderIcon folder={f} />
                    </span>
                  }
                  count={pref.displayFolderItemCounts && count(store.counts.byFolder[f.id] ?? 0)}
                />
              </FolderRow>
            </ContextMenuTrigger>
            <ContextMenuContent
              onCloseAutoFocus={(event) => {
                if (document.activeElement?.matches('[data-slot=editable-input]')) event.preventDefault();
              }}
            >
              <FolderIconMenu folder={f} />
              <Menu.RadioGroup aria-label="Folder color" value={f.color ?? 'default'} className="flex px-1 py-0.5">
                {Object.entries(palette).map(([name, color]) => (
                  <Menu.RadioItem
                    key={name}
                    value={color ?? 'default'}
                    aria-label={name}
                    title={name}
                    className="group flex size-6 cursor-pointer items-center justify-center outline-none"
                    onSelect={() => {
                      if (color !== (f.color ?? null)) void store.setFolderStyle(f.id, 'color', color);
                    }}
                  >
                    <ColorSwatch
                      aria-hidden
                      color={color ?? '#bcbcbc'}
                      className="group-focus:ring-ring group-focus:ring-1 group-focus:ring-offset-1 ring-offset-popover"
                    >
                      <Menu.ItemIndicator>
                        <Check className="size-3 text-black" strokeWidth={3} />
                      </Menu.ItemIndicator>
                    </ColorSwatch>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
              <ContextMenuSeparator />
              <ContextMenuItem disabled={creating} onSelect={() => create(f.id)}>
                <FolderPlus />
                New subfolder
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => setEditing(f.id)}>
                <Pencil />
                Rename
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => setAction({ mode: 'move', folder: f })}>
                <FolderInput />
                Move folder
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive" onSelect={() => setAction({ mode: 'delete', folder: f })}>
                <Trash2 />
                Delete folder
              </ContextMenuItem>
            </ContextMenuContent>
          </ContextMenu>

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
      <button className={style} aria-current={folder === ARCHIVED ? 'page' : undefined} onClick={() => open(ARCHIVED)} {...archived}>
        <Archive className="size-4" />
        <span>Archived</span>
        {count(store.counts.archived)}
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
              <Settings2 />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuCheckboxItem
              checked={pref.includeSubfolderItems}
              onCheckedChange={pref.setIncludeSubfolderItems}
            >
              Show subfolders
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
