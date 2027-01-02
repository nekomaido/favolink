'use client';

import * as React from 'react';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { observer } from 'mobx-react-lite';
import {
  type Column,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
  type VisibilityState,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  Check,
  CircleDot,
  ExternalLink,
  Folder,
  MoreHorizontal,
  Pencil,
  PlusIcon,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Tag,
  Trash,
  X,
} from 'lucide-react';
import { Dashboard } from '@/layouts/Dashboard.tsx';
import { OverviewBatchActions } from '@/components/Overview/OverviewBatchActions';
import { OverviewResults } from '@/components/Overview/OverviewResults';
import { LibraryDrag } from '@/components/LibraryDrag.tsx';
import { SidebarToggler } from '@/components/Sidebar/SidebarToggler.tsx';
import { FolderIcon } from '@/components/FolderIcon.tsx';
import { BookmarkFavicon } from '@/components/Table/Fields/BookmarkFavicon.tsx';
import { TagBadge } from '@/components/Table/Fields/TagBadge.tsx';
import { DeleteDialog } from '@/components/Table/Controls/DeleteDialog.tsx';
import { Badge } from '@/components/ui/badge.tsx';
import { Button } from '@/components/ui/button.tsx';
import { Checkbox } from '@/components/ui/checkbox.tsx';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.tsx';
import { Input } from '@/components/ui/input.tsx';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover.tsx';
import { Separator } from '@/components/ui/separator.tsx';
import { useItemListState } from '@/hooks/useItemListState.ts';
import { StoreContext } from '@/store/storeContext.ts';
import { cn } from '@/lib/utils.ts';
import type { ItemType } from '@/lib/types.ts';
import { ARCHIVED } from '../../../shared';

const emptyItems: ItemType[] = [];

type FacetOption = {
  value: string;
  label: string;
  count: number;
  icon?: React.ReactNode;
};

function FacetedFilter({
  title,
  icon: Icon,
  options,
  selected,
  onChange,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  options: FacetOption[];
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
}) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const toggle = (value: string) => {
    const next = new Set(selected);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    onChange(next);
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="h-8 border-dashed px-2 text-xs sm:px-2.5 sm:text-sm">
          <Icon className="size-3.5" />
          {title}
          {selected.size > 0 && (
            <>
              <Separator orientation="vertical" className="mx-1 h-4" />
              <Badge variant="secondary" className="rounded-sm px-1 font-normal lg:hidden">
                {selected.size}
              </Badge>
              <div className="hidden gap-1 lg:flex">
                {selected.size > 2 ? (
                  <Badge variant="secondary" className="rounded-sm px-1 font-normal">
                    {selected.size} selected
                  </Badge>
                ) : (
                  options
                    .filter((o) => selected.has(o.value))
                    .map((o) => (
                      <Badge key={o.value} variant="secondary" className="max-w-32 truncate rounded-sm px-1 font-normal">
                        {o.label}
                      </Badge>
                    ))
                )}
              </div>
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2" align="start">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Filter ${title.toLowerCase()}...`}
          className="mb-2 h-8 text-xs"
        />
        <div className="max-h-60 space-y-0.5 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="text-muted-foreground py-4 text-center text-xs">No matches.</p>
          ) : (
            filtered.map((option) => {
              const active = selected.has(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggle(option.value)}
                  className="hover:bg-accent hover:text-accent-foreground flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs"
                >
                  <span
                    className={cn(
                      'border-primary flex size-4 shrink-0 items-center justify-center rounded-[4px] border',
                      active ? 'bg-primary text-primary-foreground' : 'opacity-50'
                    )}
                  >
                    {active && <Check className="size-3" />}
                  </span>
                  {option.icon}
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  <span className="text-muted-foreground ml-auto font-mono text-[11px] tabular-nums">{option.count}</span>
                </button>
              );
            })
          )}
        </div>
        {selected.size > 0 && (
          <>
            <Separator className="my-2" />
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-full justify-center text-xs"
              onClick={() => onChange(new Set())}
            >
              Clear filters
            </Button>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}

function ColumnHeader<TData, TValue>({
  column,
  title,
}: {
  column: Column<TData, TValue>;
  title: string;
}) {
  if (!column.getCanSort()) {
    return <span>{title}</span>;
  }
  const sorted = column.getIsSorted();
  return (
    <Button
      variant="ghost"
      size="sm"
      className="-ml-2 h-8 px-2 text-xs font-medium"
      onClick={() => column.toggleSorting(sorted === 'asc')}
    >
      <span>{title}</span>
      {sorted === 'desc' ? (
        <ArrowDown className="size-3.5" />
      ) : sorted === 'asc' ? (
        <ArrowUp className="size-3.5" />
      ) : (
        <ArrowUpDown className="text-muted-foreground/70 size-3.5" />
      )}
    </Button>
  );
}

function sidebarFilters(folder: number, tagQuery: string) {
  if (folder === ARCHIVED) return { status: ['archived'], folders: [], tags: [] };
  if (folder === -1) return { status: ['active'], folders: ['unorganized'], tags: [] };
  if (folder > 0) return { status: ['active'], folders: [String(folder)], tags: [] };
  if (tagQuery === 'none') return { status: ['active'], folders: [], tags: ['untagged'] };
  if (tagQuery) return { status: ['active'], folders: [], tags: tagQuery.split(',').filter(Boolean) };
  return { status: [], folders: [], tags: [] };
}

function formatDate(value?: number) {
  if (value === undefined) return '—';
  return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function useOverviewBookmarks(store: React.ContextType<typeof StoreContext>) {
  const loadError = store.query === null ? store.bookmarkLoadError : '';
  const loading = store.query !== null || (!store.loaded && !loadError);
  const refreshing = store.query === null && store.loadingBookmarks;
  const items = loading || loadError ? emptyItems : store.items;

  const loadAll = useCallback(
    () => Promise.all([store.fetchItems(null), store.fetchCounts(), store.fetchFolders(), store.fetchTags()]),
    [store]
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Keep Overview synchronized when bookmarks change in another tab or extension.
  useEffect(() => {
    let lastSync = Date.now();
    const sync = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSync < 1000) return;
      lastSync = now;
      void loadAll();
    };
    const onFocus = () => sync();
    const onSync = () => sync(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('favolink-sync', onSync);
    document.addEventListener('visibilitychange', onVisibility);
    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('favolink-sync');
      channel.onmessage = onSync;
    }
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('favolink-sync', onSync);
      document.removeEventListener('visibilitychange', onVisibility);
      channel?.close();
    };
  }, [loadAll]);

  return { items, loading, loadError, refreshing, loadAll };
}

export const Overview = observer(() => {
  const store = useContext(StoreContext);
  const { items, loading, loadError, refreshing, loadAll } = useOverviewBookmarks(store);
  const navigate = useNavigate();
  const location = useLocation();
  const { folder: sidebarFolder, tagQuery: sidebarTagQuery, selectFolder } = useItemListState();

  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState<Set<string>>(() => new Set());
  const [tagFilter, setTagFilter] = useState<Set<string>>(() => new Set());
  const [statusFilter, setStatusFilter] = useState<Set<string>>(() => new Set());
  const [sorting, setSorting] = useState<SortingState>([{ id: 'created_at', desc: true }]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({
    updated_at: false,
    comments: false,
  });

  const [deletingItem, setDeletingItem] = useState<number | null>(null);

  useEffect(() => {
    const filters = sidebarFilters(sidebarFolder, sidebarTagQuery);
    setStatusFilter(new Set(filters.status));
    setFolderFilter(new Set(filters.folders));
    setTagFilter(new Set(filters.tags));
  }, [sidebarFolder, sidebarTagQuery]);

  const includeSubfolders = store.prefStore.includeSubfolderItems;
  const children = store.folderChildren;
  const matchingFolders = useMemo(() => {
    if (!includeSubfolders || sidebarFolder <= 0 || !folderFilter.has(String(sidebarFolder))) return folderFilter;

    const folders = new Set(folderFilter);
    const includeChildren = (parent: number) => {
      for (const child of children.get(parent) ?? []) {
        folders.add(String(child.id));
        includeChildren(child.id);
      }
    };
    includeChildren(sidebarFolder);
    return folders;
  }, [children, folderFilter, includeSubfolders, sidebarFolder]);

  const folderOptions = useMemo<FacetOption[]>(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      const key = item.folder ? String(item.folder) : 'unorganized';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const list: FacetOption[] = [
      {
        value: 'unorganized',
        label: 'Unorganized',
        count: counts.get('unorganized') ?? 0,
      },
    ];
    for (const f of [...store.folders].sort((a, b) =>
      (store.folderPaths.get(a.id) ?? a.title).localeCompare(store.folderPaths.get(b.id) ?? b.title)
    )) {
      list.push({
        value: String(f.id),
        label: store.folderPaths.get(f.id) ?? f.title,
        count: counts.get(String(f.id)) ?? 0,
        icon: (
          <span className="shrink-0 [&_svg]:size-3.5">
            <FolderIcon folder={f} />
          </span>
        ),
      });
    }
    return list;
  }, [items, store.folders, store.folderPaths]);

  const tagOptions = useMemo<FacetOption[]>(() => {
    const counts = new Map<string, number>();
    let untaggedCount = 0;
    for (const item of items) {
      if (!item.tags.length) untaggedCount++;
      for (const t of item.tags) counts.set(String(t), (counts.get(String(t)) ?? 0) + 1);
    }
    return [
      { value: 'untagged', label: 'Untagged', count: untaggedCount },
      ...store.tagsArray.map((t) => ({
        value: String(t.id),
        label: t.title,
        count: counts.get(String(t.id)) ?? 0,
      })),
    ];
  }, [items, store.tagsArray]);

  const statusOptions = useMemo<FacetOption[]>(() => {
    let active = 0;
    let archived = 0;
    for (const item of items) {
      if (item.archived) archived++;
      else active++;
    }
    return [
      { value: 'active', label: 'Active', count: active },
      { value: 'archived', label: 'Archived', count: archived },
    ];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter.size > 0) {
        const status = item.archived ? 'archived' : 'active';
        if (!statusFilter.has(status)) return false;
      }
      if (matchingFolders.size > 0) {
        const key = item.folder ? String(item.folder) : 'unorganized';
        if (!matchingFolders.has(key)) return false;
      }
      if (tagFilter.size > 0) {
        const matchUntagged = tagFilter.has('untagged') && item.tags.length === 0;
        const matchTag = item.tags.some((t) => tagFilter.has(String(t)));
        if (!matchUntagged && !matchTag) return false;
      }
      if (q) {
        const folderPath = item.folder ? (store.folderPaths.get(item.folder) ?? '') : 'unorganized';
        const tagNames = item.tags.map((id) => store.tags[id]?.title ?? '').join(' ');
        const haystack = `${item.title} ${item.url} ${item.description} ${item.comments} ${folderPath} ${tagNames}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, store.folderPaths, store.tags, statusFilter, matchingFolders, tagFilter, search]);

  const hasFilters = Boolean(search.trim() || folderFilter.size || tagFilter.size || statusFilter.size);

  const clearFilters = () => {
    setSearch('');
    setFolderFilter(new Set());
    setTagFilter(new Set());
    setStatusFilter(new Set());
    if (sidebarFolder || sidebarTagQuery) selectFolder(0);
  };

  const columns = useMemo<ColumnDef<ItemType>[]>(
    () => [
      {
        id: 'select',
        enableSorting: false,
        enableHiding: false,
        header: ({ table }) => (
          <Checkbox
            aria-label="Select all on page"
            checked={
              table.getIsAllPageRowsSelected() ? true : table.getIsSomePageRowsSelected() ? 'indeterminate' : false
            }
            onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label={`Select ${row.original.title}`}
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            onClick={(e) => e.stopPropagation()}
          />
        ),
      },
      {
        accessorKey: 'title',
        header: ({ column }) => <ColumnHeader column={column} title="Bookmark" />,
        enableHiding: false,
        cell: ({ row }) => {
          const item = row.original;
          let host = item.url;
          try {
            host = new URL(item.url).hostname.replace(/^www\./, '');
          } catch {
            /* empty */
          }
          return (
            <div className="flex w-[calc(100vw-7.25rem)] min-w-0 items-center gap-2.5 sm:w-auto sm:min-w-52 sm:max-w-md">
              <div className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-md">
                <BookmarkFavicon item={item} className="size-7 rounded-md" fallbackClassName="size-4 text-muted-foreground" />
              </div>
              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => store.openItemEditModal(item.id)}
                  className="hover:text-primary block max-w-full truncate text-left text-sm font-medium"
                  title={item.title}
                >
                  {item.title}
                </button>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-muted-foreground hover:text-foreground inline-flex max-w-full items-center gap-1 truncate text-xs"
                  title={item.url}
                >
                  <span className="truncate">{host}</span>
                  <ExternalLink className="size-3 shrink-0 opacity-60" />
                </a>
              </div>
            </div>
          );
        },
      },
      {
        id: 'folder',
        accessorFn: (row) => (row.folder ? (store.folderPaths.get(row.folder) ?? '') : ''),
        header: ({ column }) => <ColumnHeader column={column} title="Folder" />,
        cell: ({ row }) => {
          const f = row.original.folder ? store.folderById.get(row.original.folder) : undefined;
          if (!f) return <span className="text-muted-foreground text-xs">Unorganized</span>;
          return (
            <span className="inline-flex max-w-44 items-center gap-1.5 text-xs [&_svg]:size-3.5 [&_svg]:shrink-0">
              <FolderIcon folder={f} />
              <span className="truncate" title={store.folderPaths.get(f.id) ?? f.title}>
                {store.folderPaths.get(f.id) ?? f.title}
              </span>
            </span>
          );
        },
      },
      {
        id: 'tags',
        accessorFn: (row) => row.tags.map((id) => store.tags[id]?.title ?? '').join(', '),
        enableSorting: false,
        header: () => <span>Tags</span>,
        cell: ({ row }) => {
          const ids = row.original.tags;
          if (!ids.length) return <span className="text-muted-foreground text-xs">—</span>;
          return (
            <div className="flex max-w-52 flex-wrap gap-1">
              {ids.slice(0, 3).map((tagID) => (
                <TagBadge key={tagID} tagID={tagID} />
              ))}
              {ids.length > 3 && (
                <Badge variant="outline" className="px-1.5 text-[11px]">
                  +{ids.length - 3}
                </Badge>
              )}
            </div>
          );
        },
      },
      {
        id: 'status',
        accessorFn: (row) => (row.archived ? 'Archived' : 'Active'),
        header: ({ column }) => <ColumnHeader column={column} title="Status" />,
        cell: ({ row }) =>
          row.original.archived ? (
            <Badge variant="secondary" className="font-normal">
              Archived
            </Badge>
          ) : (
            <Badge variant="outline" className="font-normal">
              Active
            </Badge>
          ),
      },
      {
        accessorKey: 'comments',
        header: ({ column }) => <ColumnHeader column={column} title="Notes" />,
        cell: ({ row }) =>
          row.original.comments ? (
            <span className="text-muted-foreground block max-w-48 truncate text-xs" title={row.original.comments}>
              {row.original.comments}
            </span>
          ) : (
            <span className="text-muted-foreground text-xs">—</span>
          ),
      },
      {
        id: 'created_at',
        accessorFn: (row) => row.created,
        sortingFn: 'basic',
        header: ({ column }) => <ColumnHeader column={column} title="Created" />,
        cell: ({ getValue }) => (
          <span className="text-muted-foreground text-xs tabular-nums whitespace-nowrap">
            {formatDate(getValue<number>())}
          </span>
        ),
      },
      {
        id: 'updated_at',
        accessorFn: (row) => row.updated,
        sortingFn: 'basic',
        header: ({ column }) => <ColumnHeader column={column} title="Updated" />,
        cell: ({ getValue }) => (
          <span className="text-muted-foreground text-xs tabular-nums whitespace-nowrap">
            {formatDate(getValue<number>())}
          </span>
        ),
      },
      {
        id: 'actions',
        enableSorting: false,
        enableHiding: false,
        cell: ({ row }) => {
          const item = row.original;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${item.title}`}>
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => store.openItemEditModal(item.id)}>
                  <Pencil className="size-4" />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="size-4" />
                    Open link
                  </a>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void store.refetchItemsMetadata([item.id])}
                >
                  <RefreshCw className="size-4" />
                  Refetch metadata
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => void store.archiveItems([item.id], !!item.archived)}
                >
                  {item.archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                  {item.archived ? 'Restore' : 'Archive'}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setDeletingItem(item.id)}
                >
                  <Trash className="size-4" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          );
        },
      },
    ],
    [store]
  );

  const table = useReactTable({
    data: filteredItems,
    columns,
    getRowId: (row) => String(row.id),
    state: {
      sorting,
      rowSelection,
      columnVisibility,
    },
    initialState: {
      pagination: { pageIndex: 0, pageSize: 25 },
    },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const selectedRows = table.getFilteredSelectedRowModel().rows;
  const selectedCount = selectedRows.length;
  const allMatchingSelected = filteredItems.length > 0 && selectedCount === filteredItems.length;

  const clearSelection = () => setRowSelection({});

  const selectAllMatching = () => {
    if (allMatchingSelected) {
      clearSelection();
      return;
    }
    const next: RowSelectionState = {};
    for (const item of filteredItems) next[String(item.id)] = true;
    setRowSelection(next);
  };

  const columnLabels: Record<string, string> = {
    folder: 'Folder',
    tags: 'Tags',
    status: 'Status',
    comments: 'Notes',
    created_at: 'Created',
    updated_at: 'Updated',
  };

  return (
    <LibraryDrag>
      <Dashboard>
      <div className="relative flex h-dvh flex-col overflow-hidden">
        <header className="flex min-h-14 shrink-0 items-center gap-1.5 border-b px-2.5 py-2 sm:gap-2 sm:px-4 max-sm:[&>[data-slot=separator]]:hidden">
          <SidebarToggler />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/' + location.search)}
            className="size-8 shrink-0 gap-1.5 p-0 sm:w-auto sm:px-2"
            aria-label="Back to library"
            title="Back to library"
          >
            <ArrowLeft className="size-4" />
            <span className="hidden sm:inline">Library</span>
          </Button>
          <Separator orientation="vertical" className="hidden data-[orientation=vertical]:h-5 sm:block" />
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            <h1 className="truncate text-base font-semibold">Overview</h1>
            <Badge variant="secondary" className="shrink-0 font-normal tabular-nums">
              {filteredItems.length}
              {filteredItems.length !== items.length ? ` / ${items.length}` : ''}
            </Badge>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Refresh overview"
              title="Refresh"
              disabled={refreshing}
              onClick={() => void loadAll()}
            >
              <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} />
            </Button>
            <Button size="sm" className="px-2.5 sm:px-3" onClick={store.openItemCreateModal}>
              <PlusIcon className="size-4" />
              Add
            </Button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-3 sm:p-4">
          {/* DiceUI-style Toolbar */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div className="relative w-full sm:w-64">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  table.setPageIndex(0);
                }}
                placeholder="Filter bookmarks..."
                aria-label="Filter bookmarks"
                className="h-8 pr-7 pl-8 text-xs"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear filter"
                  onClick={() => setSearch('')}
                  className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <FacetedFilter
              title="Folder"
              icon={Folder}
              options={folderOptions}
              selected={folderFilter}
              onChange={(next) => {
                setFolderFilter(next);
                table.setPageIndex(0);
              }}
            />
            <FacetedFilter
              title="Tags"
              icon={Tag}
              options={tagOptions}
              selected={tagFilter}
              onChange={(next) => {
                setTagFilter(next);
                table.setPageIndex(0);
              }}
            />
            <FacetedFilter
              title="Status"
              icon={CircleDot}
              options={statusOptions}
              selected={statusFilter}
              onChange={(next) => {
                setStatusFilter(next);
                table.setPageIndex(0);
              }}
            />

            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs"
                aria-label="Clear filters"
                onClick={clearFilters}
              >
                Clear
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="ml-auto h-8 px-2 text-xs sm:px-2.5">
                  <SlidersHorizontal className="size-3.5" />
                  View
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuLabel className="text-xs">Toggle columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {table
                  .getAllColumns()
                  .filter((col) => col.getCanHide())
                  .map((col) => (
                    <DropdownMenuCheckboxItem
                      key={col.id}
                      checked={col.getIsVisible()}
                      onCheckedChange={(value) => col.toggleVisibility(!!value)}
                      className="text-xs"
                    >
                      {columnLabels[col.id] ?? col.id}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <OverviewResults
            table={table}
            loading={loading}
            loadError={loadError}
            refreshing={refreshing}
            onRetry={() => void loadAll()}
            selectedCount={selectedCount}
            matchCount={filteredItems.length}
            allMatchingSelected={allMatchingSelected}
            selectAllMatching={selectAllMatching}
          />
        </div>

        <OverviewBatchActions
          selectedRows={selectedRows}
          matchCount={filteredItems.length}
          allMatchingSelected={allMatchingSelected}
          clearSelection={clearSelection}
          selectAllMatching={selectAllMatching}
        />
        {deletingItem !== null && (
          <DeleteDialog
            open
            itemsCount={1}
            onOpenChange={(open) => { if (!open) setDeletingItem(null); }}
            onConfirm={() => void store.deleteItems([deletingItem])}
          />
        )}
      </div>
    </Dashboard>
    </LibraryDrag>
  );
});
