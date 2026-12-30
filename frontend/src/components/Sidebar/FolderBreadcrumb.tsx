import { Fragment, useContext } from 'react';
import { observer } from 'mobx-react-lite';
import { Check, FolderOpen, Inbox, Library, X } from 'lucide-react';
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

export const FolderBreadcrumb = observer(() => {
  const store = useContext(StoreContext);
  const { folder, selectFolder } = useItemListState();
  const path = [{ id: 0, title: 'All bookmarks' }];
  if (folder === -1) path.push({ id: -1, title: 'Unorganized' });
  if (folder > 0) {
    const byId = new Map(store.folders.map((item) => [item.id, item]));
    const ancestors: typeof path = [];
    let item = byId.get(folder);
    while (item) {
      ancestors.push(item);
      item = item.parent ? byId.get(item.parent) : undefined;
    }
    if (!ancestors.length) ancestors.push({ id: folder, title: 'Unknown folder' });
    path.push(...ancestors.reverse());
  }
  const current = path[path.length - 1];
  const parents = path.slice(1, -1).slice(-2);
  const Icon = folder === 0 ? Library : folder === -1 ? Inbox : FolderOpen;
  const title = path.map((item) => item.title).join(' / ');
  const deep = folder > 0 && store.prefStore.includeSubfolderItems;

  return (
    <Breadcrumb
      aria-label="Folder path"
      className="flex min-w-0 items-center gap-1 @md/main:w-32 @2xl/main:w-48 @3xl/main:w-auto"
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={'Folder path: ' + title} title={title}>
            <Icon className="text-muted-foreground" />
          </Button>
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
      <div className="hidden min-w-0 @md/main:block" title={title}>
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
            <BreadcrumbPage className="truncate font-medium">{current.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
        {deep && <div className="text-muted-foreground truncate text-xs">Including subfolders</div>}
      </div>
      {folder !== 0 && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground hidden @2xl/main:inline-flex"
          aria-label="Clear folder"
          onClick={() => selectFolder(0)}
        >
          <X />
        </Button>
      )}
    </Breadcrumb>
  );
});
