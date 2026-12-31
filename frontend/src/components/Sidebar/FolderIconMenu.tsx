import { useSidebar } from '@/components/ui/sidebar';
import { ContextMenuItem } from '@/components/ui/context-menu';
import { useContext, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { observer } from 'mobx-react-lite';
import { ContextMenu as Menu } from 'radix-ui';
import { StoreContext } from '@/store/storeContext';
import { FolderIcon, folderIcons } from '../FolderIcon';
import type { Folder } from '../../../../shared';

const choices = Object.keys(folderIcons) as (keyof typeof folderIcons)[];

export const FolderIconMenu = observer(({ folder }: { folder: Folder }) => {
  const store = useContext(StoreContext);
  const { isMobile } = useSidebar();
  const [expanded, setExpanded] = useState(false);
  const selected = folder.icon ?? 'Default';
  const grid = (
    <Menu.RadioGroup aria-label="Folder icon" value={selected} className="grid grid-cols-6 gap-1">
      {choices.map((name, index) => {
        const Icon = folderIcons[name];
        return (
          <Menu.RadioItem
            data-slot="folder-icon-choice"
            key={name}
            value={name}
            aria-label={name}
            className="focus:bg-accent focus-visible:ring-ring data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground flex size-8 cursor-pointer items-center justify-center rounded-md outline-none focus-visible:ring-2"
            onKeyDown={(event) => {
              const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6 }[event.key];
              if (!step || (step === -1 && index % 6 === 0)) return;
              event.preventDefault();
              event.stopPropagation();
              const next = (index + step + choices.length) % choices.length;
              event.currentTarget.parentElement?.children.item(next)?.closest<HTMLElement>('[role=menuitemradio]')?.focus();
            }}
            onSelect={() => {
              if (selected !== name) void store.setFolderStyle(folder.id, 'icon', name === 'Default' ? null : name);
            }}
          >
            <Icon className="size-4" />
          </Menu.RadioItem>
        );
      })}
    </Menu.RadioGroup>
  );
  if (isMobile) {
    return (
      <>
        <ContextMenuItem
          aria-expanded={expanded}
          onSelect={(event) => {
            event.preventDefault();
            setExpanded(!expanded);
          }}
        >
          <FolderIcon folder={folder} />
          Change icon
          <ChevronRight className={expanded ? 'ml-auto rotate-90' : 'ml-auto'} />
        </ContextMenuItem>
        {expanded && grid}
      </>
    );
  }
  return (
    <Menu.Sub>
      <Menu.SubTrigger className="focus:bg-accent data-[state=open]:bg-accent flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none">
        <FolderIcon folder={folder} />
        Change icon
        <ChevronRight className="text-muted-foreground ml-auto size-4" />
      </Menu.SubTrigger>
      <Menu.Portal>
        <Menu.SubContent
          collisionPadding={8}
          className="bg-popover text-popover-foreground z-50 max-h-(--radix-context-menu-content-available-height) overflow-y-auto rounded-xl border p-1 shadow-md"
        >
          {grid}
        </Menu.SubContent>
      </Menu.Portal>
    </Menu.Sub>
  );
});
