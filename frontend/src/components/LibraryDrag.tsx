import { useContext } from 'react';
import { Archive, ArchiveRestore, Pencil } from 'lucide-react';
import { StoreContext } from '@/store/storeContext';
import { ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem } from './ui/context-menu';
import { ARCHIVED } from '../../../shared';
import {
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type HTMLAttributes,
  type ReactNode,
  type SyntheticEvent,
} from 'react';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragStartEvent,
  type DropAnimationFunction,
  type Modifier,
} from '@dnd-kit/core';
import { getEventCoordinates, useCombinedRefs } from '@dnd-kit/utilities';
import { FolderIcon } from './FolderIcon';
import { mobileQuery } from '@/hooks/use-mobile';
import type { Folder } from '../../../shared';

type Bookmark = { archived?: boolean; id: number; title: string; url: string };
export type DragSource =
  | { kind: 'bookmarks'; id: number; items: Bookmark[] }
  | ({ kind: 'folder' } & Folder);

const previewLimit = 3;
const stackStep = 50;

function useLibraryItem(source: DragSource) {
  const { setNodeRef, listeners, isDragging, active } = useDraggable({
    id: source.kind + ':' + source.id,
    data: source,
  });
  const moving = active?.data.current as DragSource | undefined;
  const inGroup =
    source.kind === 'bookmarks' && moving?.kind === 'bookmarks' && moving.items.some((item) => item.id === source.id);
  function activate(event: SyntheticEvent, name: string) {
    const target = event.target as Element;
    // The mobile drawer covers the library. Use Move in the action bar instead.
    if (name === 'onTouchStart' && source.kind === 'bookmarks' && window.matchMedia(mobileQuery).matches) return;
    // Reserve a long press on the name for the context menu.
    if (name === 'onTouchStart' && source.kind === 'folder' && !target.closest('[data-folder-handle]')) return;
    if (
      !event.currentTarget.contains(target) ||
      target.closest('a,input,[role=checkbox],button:not([data-folder-name])')
    )
      return;
    listeners?.[name]?.(event);
  }
  return {
    ref: setNodeRef,
    'data-library-item': source.kind,
    'data-dragging': isDragging || inGroup || undefined,
    onMouseDown: (event: React.MouseEvent) => activate(event, 'onMouseDown'),
    onTouchStart: (event: React.TouchEvent) => activate(event, 'onTouchStart'),
  };
}

export function BookmarkRow({
  as: Row,
  drag,
  ...props
}: HTMLAttributes<HTMLElement> & { as: ElementType; drag: Extract<DragSource, { kind: 'bookmarks' }> }) {
  const item = useLibraryItem(drag);
  const store = useContext(StoreContext);
  const restore = !!drag.items[0]?.archived;
  const Icon = restore ? ArchiveRestore : Archive;
  const label = restore ? 'Restore' : 'Archive';
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <Row {...props} {...item} />
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => store.openItemEditModal(drag.id)}>
          <Pencil /> Edit bookmark
        </ContextMenuItem>
        <ContextMenuItem onSelect={() => void store.archiveItems(drag.items.map(b => b.id), restore)}>
          <Icon /> {drag.items.length > 1 ? label + ' ' + drag.items.length + ' bookmarks' : label}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

export function useDestination(folder: number, space = false) {
  const id = space ? 'root-space' : 'destination:' + folder;
  const { setNodeRef, isOver } = useDroppable({ id, data: { folder } });
  return { ref: setNodeRef, 'data-destination': id, 'data-over': isOver || undefined };
}

export function FolderRow({ folder, ...props }: HTMLAttributes<HTMLDivElement> & { folder: Folder }) {
  const item = useLibraryItem({ kind: 'folder', ...folder });
  const destination = useDestination(folder.id);
  const ref = useCombinedRefs(item.ref, destination.ref);
  return <div {...props} {...item} {...destination} ref={ref} />;
}

// Hit-test the pointer, including when the sticky root target covers a scrolled row.
const folderUnderPointer: CollisionDetection = ({ pointerCoordinates, droppableContainers, active }) => {
  if (!pointerCoordinates) return [];
  const node = document
    .elementFromPoint(pointerCoordinates.x, pointerCoordinates.y)
    ?.closest<HTMLElement>('[data-destination]');
  if (!node) return [];
  const target = droppableContainers.find((d) => d.id === node.dataset.destination);
  if (!target) return [];
  const id = target.data.current.folder;
  const source = active.data.current as DragSource;
  if (source.kind === 'bookmarks') {
    const archived = source.items[0]?.archived;
    if ((id === 0 && !archived) || (id === ARCHIVED && archived)) return [];
  } else if (id < 0 || source.parent === (id || null) || node.closest('[data-branch="' + source.id + '"]')) {
    return [];
  }
  return [{ id: target.id }];
};

// Clamp the preview. Hit-testing still follows the actual pointer.
const keepVisible: Modifier = ({ transform, activatorEvent, active }) => {
  if (!activatorEvent) return transform;
  const start = getEventCoordinates(activatorEvent);
  if (!start) return transform;
  const source = active?.data.current as DragSource | undefined;
  const layers = source?.kind === 'bookmarks' ? Math.min(source.items.length, previewLimit) - 1 : 0;
  const bottomSpace = source?.kind === 'folder' ? 44 : 78 + layers * stackStep;
  return {
    ...transform,
    x: Math.min(transform.x, innerWidth - start.x - Math.min(224, innerWidth * 0.76) - 26),
    y: Math.min(transform.y, innerHeight - start.y - bottomSpace),
  };
};

function bookmarkNode(id: number) {
  return document.querySelector<HTMLElement>('[data-bookmark="' + id + '"]');
}

function pickupCard(
  item: Bookmark,
  node: HTMLElement,
  origin: DOMRect,
  point: { x: number; y: number },
  index: number,
  count: number
) {
  const rect = node.getBoundingClientRect();
  const cover = node.querySelector<HTMLImageElement>('img.item__image');
  const image = cover?.naturalWidth ? cover.currentSrc : null;
  const thumb = image && cover.getBoundingClientRect();
  const title = node.querySelector('.title-container')?.getBoundingClientRect();
  const style = {
    '--from-x': rect.left - origin.left + 'px',
    '--from-y': rect.top - origin.top + 'px',
    '--from-w': rect.width + 'px',
    '--from-h': rect.height + 'px',
    '--grab-x': point.x - origin.left + 14 + index * 4 + 'px',
    '--grab-y': point.y - origin.top + 12 + index * stackStep + 'px',
    zIndex: previewLimit - index,
    '--cover-x': thumb ? thumb.left - rect.left + 'px' : '8px',
    '--cover-y': thumb ? thumb.top - rect.top + 'px' : '8px',
    '--cover-w': thumb ? thumb.width + 'px' : '52px',
    '--cover-h': thumb ? thumb.height + 'px' : '40px',
    '--title-x': title ? title.left - rect.left + 'px' : '70px',
    '--title-y': title ? title.top - rect.top + 'px' : '8px',
  } as CSSProperties;
  const host = new URL(item.url).hostname.replace(/^www\./, '');
  return (
    <div key={item.id} className="drag-card" style={style} aria-hidden="true">
      <span className="drag-cover">{image ? <img src={image} alt="" /> : host[0]?.toUpperCase()}</span>
      <div>
        <strong>{item.title}</strong>
        {host && <small>{host}</small>}
      </div>
      {index === 0 && count > 1 && <b>{count}</b>}
    </div>
  );
}

function pickup({ active, activatorEvent }: DragStartEvent) {
  const source = active.data.current as DragSource;
  const node = (activatorEvent.target as Element).closest<HTMLElement>('[data-library-item]');
  const origin = node.getBoundingClientRect();
  const point = getEventCoordinates(activatorEvent);
  if (source.kind === 'folder') {
    return (
      <div
        aria-hidden="true"
        className="bg-sidebar text-sidebar-foreground absolute flex w-max max-w-[min(224px,76vw)] items-center gap-2 rounded-sm px-2 py-1 text-sm"
        style={{ left: point.x - origin.left + 12, top: point.y - origin.top + 10 }}
      >
        <FolderIcon folder={source} />
        <span className="truncate">{source.title}</span>
      </div>
    );
  }
  const first = source.items.find((item) => item.id === source.id);
  const others = source.items.filter((item) => item.id !== source.id);
  return [first, ...others]
    .slice(0, previewLimit)
    .map((item, index) => pickupCard(item, bookmarkNode(item.id) ?? node, origin, point, index, source.items.length));
}

export function LibraryDrag({ children }: { children: ReactNode }) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 240, tolerance: 7 } })
  );
  const [preview, setPreview] = useState<ReactNode>(null);
  const accepted = useRef(false);
  const settle: DropAnimationFunction = async ({ active, dragOverlay }) => {
    const source = active.data.current as DragSource;
    if (source.kind === 'folder' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const overlay = dragOverlay.node;
    const nodes = source.items.map((item) => bookmarkNode(item.id)).filter(Boolean);
    const visibility = nodes.map((node) => node.style.visibility);
    for (const node of nodes) node.style.visibility = 'hidden';
    try {
      if (accepted.current) {
        await Promise.all(
          Array.from(
            overlay.children,
            (card) =>
              card.animate([{ opacity: 1 }, { opacity: 0, scale: '0.65' }], {
                duration: 120,
                easing: 'ease-in',
                fill: 'forwards',
              }).finished
          )
        );
        return;
      }
      // Reverse the pickup as the overlay returns to the row, even after scrolling.
      const rect = overlay.getBoundingClientRect();
      for (const animation of overlay.getAnimations({ subtree: true })) animation.reverse();
      await overlay.animate(
        [
          { translate: '0 0' },
          { translate: active.rect.left - rect.left + 'px ' + (active.rect.top - rect.top) + 'px' },
        ],
        { duration: 210, easing: 'ease-out', fill: 'forwards' }
      ).finished;
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
    } finally {
      nodes.forEach((node, index) => (node.style.visibility = visibility[index]));
    }
  };
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={folderUnderPointer}
      autoScroll={{ threshold: { x: 0.02, y: 0.035 }, acceleration: 5 }}
      onDragStart={(event) => {
        accepted.current = false;
        setPreview(pickup(event));
      }}
      onDragCancel={() => setPreview(null)}
      onDragEnd={({ over }) => {
        accepted.current = !!over;
        setPreview(null);
      }}
    >
      {children}
      <DragOverlay className="library-drag-preview" modifiers={[keepVisible]} dropAnimation={settle} zIndex={10000}>
        {preview}
      </DragOverlay>
    </DndContext>
  );
}
