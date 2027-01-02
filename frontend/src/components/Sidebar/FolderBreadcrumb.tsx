import { ARCHIVED, type Folder } from '../../../../shared';
import { Fragment, useContext } from 'react';
import { observer } from 'mobx-react-lite';
import { Check, X } from 'lucide-react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useItemListState } from '@/hooks/useItemListState';
import { StoreContext } from '@/store/storeContext';

function getFolderPath(folder: number, folders: ReadonlyMap<number, Folder>) {
  const root = { id: 0, title: 'All bookmarks' };
  if (folder === ARCHIVED) return [root, { id: ARCHIVED, title: 'Archived' }];
  if (folder === -1) return [root, { id: -1, title: 'Unorganized' }];
  if (folder === 0) return [root];

  const path = [];
  for (let item = folders.get(folder); item; item = item.parent ? folders.get(item.parent) : undefined) {
    path.push(item);
  }
  return [root, ...(path.length ? path.reverse() : [{ id: folder, title: 'Unknown folder' }])];
}

export const FolderBreadcrumb = observer(() => {
  const store = useContext(StoreContext);
  const { folder, selectFolder, tags, untagged } = useItemListState();
  const filters = untagged ? ['Untagged'] : tags.map((id) => '#' + (store.tags[id]?.title ?? 'Unknown tag'));
  const filtering = filters.length > 0;
  const filterLabel = filters.length > 1 ? filters.length + ' tags' : filters[0];
  const path = getFolderPath(folder, store.folderById);
  const current = path[path.length - 1];
  const parents = path.slice(1, -1).slice(-2);
  const labelClass = 'truncate font-medium @max-2xl/main:text-base @max-2xl/main:font-semibold';
  const title = path.map((item) => item.title).join(' / ');
  const deep = folder > 0 && store.prefStore.includeSubfolderItems;

  return (
    <Breadcrumb
      aria-label="Folder path"
      className="flex min-w-0 items-center gap-1 @md/main:w-32 @2xl/main:w-48 @3xl/main:w-auto"
    >
      <div className="min-w-0" title={filtering ? filters.join(' · ') : title}>
        <BreadcrumbList className="flex-nowrap gap-1 sm:gap-1">
          {parents.map(({ id, title }, index) => {
            const visible = index === parents.length - 1 ? 'hidden @4xl/main:flex' : 'hidden @7xl/main:flex';
            return (
              <Fragment key={id}>
                <BreadcrumbItem className={`min-w-0 max-w-[32%] ${visible}`}>
                  <BreadcrumbLink asChild>
                    <button className="truncate" onClick={() => selectFolder(id)}>
                      {title}
                    </button>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className={`shrink-0 ${visible}`} />
              </Fragment>
            );
          })}
          <BreadcrumbItem className="min-w-0">
            {parents.length > 0 ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button className={labelClass} aria-label={'Folder path: ' + title}>
                    {current.title}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-[60dvh] max-w-[min(22rem,90vw)] overflow-y-auto">
                  {path.map(({ id, title }) => (
                    <DropdownMenuItem key={id} onSelect={() => selectFolder(id)}>
                      <span className="min-w-0 wrap-anywhere">{title}</span>
                      {id === folder && <Check className="ml-auto" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <BreadcrumbPage className={labelClass}>{filterLabel ?? current.title}</BreadcrumbPage>
            )}
          </BreadcrumbItem>
        </BreadcrumbList>
        {deep && <div className="text-muted-foreground truncate text-xs">Including subfolders</div>}
      </div>
      {(folder !== 0 || filtering) && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground @max-2xl/main:size-9"
          aria-label={filtering ? 'Clear tag filters' : 'Clear folder'}
          onClick={() => selectFolder(0)}
        >
          <X />
        </Button>
      )}
    </Breadcrumb>
  );
});
