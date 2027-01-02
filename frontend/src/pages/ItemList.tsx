'use client';

import * as React from 'react';
import { startTransition, useContext, useEffect, useMemo, useState } from 'react';
import {
  type ColumnDef,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
  type VisibilityState,
} from '@tanstack/react-table';
import { StoreContext } from '@/store/storeContext.ts';
import { useBookmarkMarquee } from '@/hooks/useBookmarkMarquee';
import { Search } from '../components/Table/Controls/Search.tsx';
import { observer } from 'mobx-react-lite';
import { Sorter } from '../components/Table/Controls/Sorter.tsx';
import { Pagination } from '../components/Table/Controls/Pagination.tsx';
import { CardsLayout } from '../components/Table/Layouts/CardsLayout.tsx';
import { PreviewImage } from '@/components/Table/Fields/PreviewImage.tsx';
import { BookmarkFavicon } from '@/components/Table/Fields/BookmarkFavicon.tsx';
import { ItemType, LayoutType } from '@/lib/types.ts';
import { ItemsActions } from '@/components/Table/Fields/ItemActions.tsx';
import Loading from '@/layouts/Loading.tsx';
import {
  getSavedLayoutColumnVisibilityPreference,
  getSavedLayoutPreference,
  saveLayoutColumnVisibilityPreference,
  saveLayoutPreference,
} from '@/lib/utils.ts';
import { TableLayout } from '@/components/Table/Layouts/TableLayout.tsx';
import { FieldToggler } from '@/components/Table/Controls/FieldToggler.tsx';
import { TagBadge } from '@/components/Table/Fields/TagBadge.tsx';
import { ListLayout } from '@/components/Table/Layouts/ListLayout.tsx';
import { LayoutSelector } from '@/components/Table/Controls/LayoutSelector.tsx';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu.tsx';
import { Button } from '@/components/ui/button.tsx';
import { PlusIcon, LayoutGrid, SquareDashedMousePointer } from 'lucide-react';
import { toast } from 'sonner';
import { Dashboard } from '@/layouts/Dashboard.tsx';
import { BulkActionControls, PageSelectionButton } from '@/components/Table/Controls/BulkActionControls.tsx';
import { useUrlState } from '@/hooks/useUrlState.ts';
import { useItemListState } from '@/hooks/useItemListState.ts';
import { SidebarToggler } from '@/components/Sidebar/SidebarToggler.tsx';
import { FolderBreadcrumb } from '@/components/Sidebar/FolderBreadcrumb';

import { LibraryDrag } from '@/components/LibraryDrag';
import { bookmarkRow } from '@/lib/drag';

const columns: ColumnDef<ItemType>[] = [
  {
    accessorKey: 'image',
    header: 'Image',
    enableSorting: false,
    enableHiding: true,
    cell: ({ row }) => {
      const imageURL = (row.getValue('image') as string) || '';
      return <PreviewImage imageUrl={imageURL} item={row.original} inline />;
    },
  },
  {
    accessorKey: 'title',
    header: 'Title',
    enableSorting: true,
    enableHiding: true,
    meta: { class: 'min-w-xs' },
    cell: ({ row }) => {
      const value = row.getValue('title') as string;
      return (
        <span className="inline-flex items-center gap-2">
          <BookmarkFavicon item={row.original} className="size-4 rounded-xs" />
          <span title={value}>{value}</span>
        </span>
      );
    },
  },
  {
    accessorKey: 'url',
    header: 'URL',
    enableSorting: true,
    enableHiding: true,
    meta: { class: 'min-w-xs break-all\n' },
    cell: ({ row }) => {
      const value = row.getValue('url') as string;
      return (
        <a draggable={false} className="underline" href={value} target="_blank" rel="noopener noreferrer">
          {value}
        </a>
      );
    },
  },
  {
    accessorKey: 'tags',
    header: 'Tags',
    enableSorting: false,
    enableHiding: true,
    meta: { class: 'min-w-xs' },

    cell: ({ row }) => {
      const tagIDs = row.getValue('tags') as number[];
      if (tagIDs.length === 0) {
        return null;
      }
      return (
        <div className="flex w-full flex-wrap gap-1 py-2 leading-6.5">
          {tagIDs.map((tagID) => (
            <TagBadge key={tagID} tagID={tagID} />
          ))}
        </div>
      );
    },
  },
  {
    accessorKey: 'description',
    header: 'Description',
    enableSorting: true,
    enableHiding: true,
    meta: { class: 'min-w-xs' },
  },
  {
    accessorKey: 'comments',
    header: 'Notes',
    enableSorting: true,
    enableHiding: true,
    meta: { class: 'min-w-xs' },
  },
  {
    accessorKey: 'created_at',
    header: 'Created date',
    enableSorting: true,
    enableHiding: true,
    meta: { class: 'min-w-[170px]' },
  },
  {
    accessorKey: 'updated_at',
    header: 'Updated date',
    enableSorting: true,
    enableHiding: true,
    meta: { class: 'min-w-[170px]' },
  },
  {
    id: 'actions',
    cell: ({ row }) => <ItemsActions row={row} />,
    enableSorting: false,
    enableHiding: false,
    meta: { isAction: true, isPinned: true },
  },
];

const emptyItems: ItemType[] = [];

const Table: React.FC = observer(() => {
  const store = React.useContext(StoreContext);
  const isLibraryQuery = store.query !== null;
  const loaded = isLibraryQuery && store.loaded;

  const { searchParams, setUrlState } = useUrlState();
  const pageIndexParam = useMemo(() => Number(searchParams.get('page') ?? 1) - 1, [searchParams]);
  const pageSizeParam = useMemo(() => Number(searchParams.get('per-page') ?? 25), [searchParams]);
  const sortByParam = useMemo(() => searchParams.get('sort') ?? 'created_at', [searchParams]);
  const isSortOrderDescParam = useMemo(() => searchParams.get('order') !== 'asc', [searchParams]);
  const searchKeywordParam = useMemo(() => searchParams.get('search') ?? '', [searchParams]);
  const { folder, tagQuery } = useItemListState();
  const [globalFilter, setGlobalFilter] = useState(searchKeywordParam);
  const [selecting, setSelecting] = useState(false);
  const [rowSelection, setRowSelection] = React.useState({});
  const marquee = useBookmarkMarquee(rowSelection, selecting, setRowSelection, setSelecting);
  const [layout, setLayout] = useState<LayoutType>(getSavedLayoutPreference);
  const [columnVisibility, setColumnVisibility] = React.useState<VisibilityState>(
    () => getSavedLayoutColumnVisibilityPreference(layout)
  );
  const [pagination, setPagination] = useState({
    pageIndex: pageIndexParam,
    pageSize: pageSizeParam,
  });
  const [sorting, setSorting] = React.useState<SortingState>([
    {
      id: sortByParam,
      desc: isSortOrderDescParam,
    },
  ]);
  const [columnOrder, setColumnOrder] = useState<string[]>([
    'image',
    'title',
    'url',
    'tags',
    'description',
    'comments',
    'created_at',
    'updated_at',
    'actions',
  ]);

  /**
   * State and URL syncing
   */
  // Search >
  const setGlobalFilterFromTable = (updaterOrValue) => {
    const newGlobalFilter = typeof updaterOrValue === 'function' ? updaterOrValue(globalFilter) : updaterOrValue;
    setGlobalFilter(newGlobalFilter);
    setPagination((oldValue) => {
      return {
        pageIndex: 0,
        pageSize: oldValue.pageSize,
      };
    });
  };

  // Update state from navigation changes
  useEffect(() => {
    if (globalFilter === searchKeywordParam) {
      return;
    }
    setGlobalFilter(searchKeywordParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKeywordParam]);

  // Update URL from state change with delay
  useEffect(() => {
    if (globalFilter === searchKeywordParam) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setUrlState({
        search: globalFilter,
        // Preventing race conditions
        page: 1,
      });
    }, 300);

    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globalFilter]);
  // ^ Search

  // Pagination >
  const setPaginationFromTable = (updaterOrValue) => {
    const newPagination = typeof updaterOrValue === 'function' ? updaterOrValue(pagination) : updaterOrValue;

    setPagination(newPagination);
    setUrlState({
      page: newPagination.pageIndex + 1,
      'per-page': newPagination.pageSize,
    });
  };

  // Update state from navigation changes
  useEffect(() => {
    if (pagination.pageIndex === pageIndexParam && pagination.pageSize === pageSizeParam) {
      return;
    }

    setPagination({
      pageIndex: pageIndexParam,
      pageSize: pageSizeParam,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageIndexParam, pageSizeParam]);
  // ^ Pagination

  // Sorting >
  // Update state from navigation changes
  useEffect(() => {
    if (sorting[0].id === sortByParam && sorting[0].desc === isSortOrderDescParam) {
      return;
    }

    updateSorting(sortByParam, isSortOrderDescParam, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortByParam, isSortOrderDescParam]);
  // ^ Sorting

  /**
   * End of state and URL syncing
   */

  useEffect(() => {
    const savedColumnVisibility = getSavedLayoutColumnVisibilityPreference(layout);
    setColumnVisibility(savedColumnVisibility);
  }, [layout]);

  const deep = store.prefStore.includeSubfolderItems;
  useEffect(() => {
    store.fetchCounts();
  }, [store]);
  useEffect(() => {
    let lastSync = Date.now();
    const sync = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSync < 1000) return;
      lastSync = now;
      void store.reload(false);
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
  }, [store]);
  useEffect(() => {
    const sort =
      sortByParam === 'created_at'
        ? isSortOrderDescParam
          ? 'newest'
          : 'oldest'
        : sortByParam === 'updated_at'
          ? isSortOrderDescParam
            ? 'updated'
            : 'updatedAsc'
          : sortByParam + (isSortOrderDescParam ? 'Desc' : '');
    const query = new URLSearchParams({
      sort,
      q: searchKeywordParam,
      limit: String(pageSizeParam),
      offset: String(pageIndexParam * pageSizeParam),
      folder: String(folder),
      tags: tagQuery,
      deep: String(Number(deep)),
    });
    store.fetchItems(query.toString());
  }, [
    sortByParam,
    isSortOrderDescParam,
    searchKeywordParam,
    pageSizeParam,
    pageIndexParam,
    folder,
    tagQuery,
    deep,
    store,
  ]);
  const table = useReactTable({
    manualFiltering: true,
    manualPagination: true,
    manualSorting: true,
    rowCount: isLibraryQuery ? store.total : 0,
    getRowId: (row) => String(row.id),
    data: isLibraryQuery ? store.items : emptyItems,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    onGlobalFilterChange: setGlobalFilterFromTable,
    onColumnOrderChange: setColumnOrder,
    onPaginationChange: setPaginationFromTable,
    globalFilterFn: 'includesString',
    autoResetPageIndex: false,
    state: {
      sorting,

      columnOrder,
      columnVisibility,
      rowSelection,
      globalFilter,
      pagination,
    },
  });
  const currentRows = table.getPaginationRowModel().rows;
  const sortableColumns = table.getAllColumns().filter((column) => column.getCanSort());
  const visibilityToggleColumns = table.getAllColumns().filter((column) => column.getCanHide());

  // Reset row selection on table state changes
  useEffect(() => {
    startTransition(() => {
      table.resetRowSelection();
      setSelecting(false);
    });
  }, [globalFilter, sorting, pagination, folder, tagQuery, table, store]);

  useEffect(() => {
    if (
      loaded &&
      table.getState().pagination.pageIndex > 0 &&
      table.getState().pagination.pageIndex >= table.getPageCount()
    ) {
      table.lastPage();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table.getPageCount(), loaded]);

  const updateSorting = (columnId: string, isDesc: boolean, skipURLUpdate: boolean = false) => {
    setSorting([
      {
        id: columnId,
        desc: isDesc,
      },
    ]);
    setPagination((oldValue) => {
      return {
        pageIndex: 0,
        pageSize: oldValue.pageSize,
      };
    });
    if (skipURLUpdate) {
      return;
    }

    setUrlState({
      sort: columnId,
      order: isDesc ? 'desc' : 'asc',
      page: 1,
    });
  };

  const updateLayout = (newValue: LayoutType) => {
    setLayout(newValue);
    saveLayoutPreference(newValue);
  };

  const updateColumnVisibility = (columnId: string, isVisible: boolean) => {
    const newVisibility = {
      ...table.getState().columnVisibility,
      [columnId]: isVisible,
    };
    const remainingVisibleColumns = visibilityToggleColumns.filter((column) => newVisibility[column.id] !== false);

    if (remainingVisibleColumns.length === 0) {
      toast.error("The last remaining visible field can't be hidden", {
        position: 'top-center',
      });
      return;
    }
    setColumnVisibility(newVisibility);
    saveLayoutColumnVisibilityPreference(layout, newVisibility);
  };

  const selection = table.getFilteredSelectedRowModel().rows.map((row) => row.original);
  const exitSelection = () => {
    table.resetRowSelection();
    setSelecting(false);
  };
  useEffect(() => {
    if (!selecting) return;
    const shortcuts = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        document.querySelector('[data-dragging], [role="dialog"], [role="alertdialog"], [role="menu"]')
      )
        return;
      if ((event.target as Element)?.closest('input,textarea,[contenteditable=true]')) return;
      if (event.key === 'Escape') {
        table.resetRowSelection();
        setSelecting(false);
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        table.toggleAllPageRowsSelected(true);
      }
    };
    document.addEventListener('keydown', shortcuts);
    return () => document.removeEventListener('keydown', shortcuts);
  }, [selecting, table]);
  const rowProps = (row) => bookmarkRow(row, selection, store.openItemEditModal, selecting);
  const layouts: Record<LayoutType, React.ReactNode> = {
    list: <ListLayout rows={currentRows} rowProps={rowProps} selecting={selecting} />,
    cards: <CardsLayout rows={currentRows} rowProps={rowProps} selecting={selecting} />,
    table: <TableLayout table={table} rows={currentRows} rowProps={rowProps} selecting={selecting} />,
  };

  return (
    <div className="relative flex h-full flex-col">
      <header className="library-header bg-background shrink-0 sticky top-0 z-50 flex min-h-14 w-full items-center gap-1 border-b px-2 backdrop-blur-sm @2xl/main:gap-1.5 @2xl/main:px-4 @3xl/main:grid @3xl/main:grid-cols-[1fr_min(48%,48rem)_1fr] group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
        <div className="flex min-w-0 items-center gap-1 @max-3xl/main:shrink-0 @max-md/main:[&>[data-slot=separator]]:hidden">
          <SidebarToggler />
          <FolderBreadcrumb />
        </div>
        <Search table={table} globalFilter={globalFilter} />
        <div className="library-tools flex shrink-0 items-center justify-end gap-1 @2xl/main:gap-1.5 @max-md/main:[&>button]:px-2!">
          <Button
            variant={selecting ? 'secondary' : 'outline'}
            size="icon"
            data-selection-toggle=""
            aria-label="Select bookmarks"
            aria-pressed={selecting}
            title={selecting ? 'Exit selection' : 'Select bookmarks'}
            disabled={!currentRows.length && !selecting}
            onClick={() => (selecting ? exitSelection() : setSelecting(true))}
          >
            <SquareDashedMousePointer />
          </Button>
          {selecting && <PageSelectionButton table={table} />}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button aria-label="Layout" title="Layout" size="icon" variant="outline">
                <LayoutGrid />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuLabel>Layout</DropdownMenuLabel>
              <div className="mx-1 mb-3">
                <LayoutSelector layout={layout} onChange={updateLayout} />
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={store.prefStore.includeSubfolderItems}
                onCheckedChange={store.prefStore.setIncludeSubfolderItems}
              >
                Show subfolders
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Visible fields</DropdownMenuLabel>
              <FieldToggler columns={visibilityToggleColumns} onChange={updateColumnVisibility} />
            </DropdownMenuContent>
          </DropdownMenu>
          <Sorter
            selectedSortColumn={sorting[0]?.id}
            isDesc={sorting[0]?.desc}
            onChange={updateSorting}
            columns={sortableColumns}
          />
          {!selecting && (
            <Button
              data-page-action=""
              aria-label="Add"
              title="Add bookmark"
              size="icon"
              variant="default"
              onClick={() => {
                store.openItemCreateModal();
              }}
            >
              <PlusIcon />
            </Button>
          )}
        </div>
      </header>

      <div
        data-library-scroll=""
        className="relative min-h-0 flex-1 overflow-x-clip overflow-y-auto overscroll-contain"
        onPointerDown={currentRows.length ? marquee.start : undefined}
      >
        <div
          ref={marquee.box}
          aria-hidden="true"
          data-marquee
          className="pointer-events-none absolute z-30 hidden rounded-sm border border-indigo-500 bg-indigo-500/15"
        />
        {currentRows.length > 0 ? (
          <div className={`flex min-h-full flex-col justify-between gap-5 item-list--${layout}`}>
            {layouts[layout]}
            <Pagination table={table} />
          </div>
        ) : (
          <div className="text-muted-foreground flex h-full items-center justify-center text-lg">No items.</div>
        )}
      </div>
      <BulkActionControls table={table} onClose={exitSelection} />
    </div>
  );
});

export const ItemList = () => {
  const store = useContext(StoreContext);

  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void Promise.all([store.fetchTags(), store.fetchFolders()]).then(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [store]);

  if (isLoading) {
    return <Loading />;
  }

  return (
    <LibraryDrag>
      <Dashboard>
        <Table />
      </Dashboard>
    </LibraryDrag>
  );
};
