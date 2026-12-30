import type { MouseEvent, KeyboardEvent } from 'react';
import type { Row } from '@tanstack/react-table';
import type { ItemType } from './types';

export function bookmarkRow(row: Row<ItemType>, selection: ItemType[], open: (id: number) => void, selecting: boolean) {
  const item = row.original;
  const activate = () => (selecting ? row.toggleSelected() : open(item.id));
  return {
    drag: {
      kind: 'bookmarks' as const,
      id: item.id,
      items: row.getIsSelected() ? selection : [item],
    },
    tabIndex: 0,
    'data-bookmark': item.id,
    'aria-label': (selecting ? 'Select ' : 'Edit ') + item.title,
    'data-selecting': selecting || undefined,
    'aria-selected': selecting ? row.getIsSelected() : undefined,
    onClick(e: MouseEvent<HTMLElement>) {
      const target = e.target as Element;
      if (
        e.defaultPrevented ||
        !e.currentTarget.contains(target) ||
        target.closest('button,a,input,[role="menuitem"],[role="checkbox"]')
      )
        return;
      if (!window.getSelection()?.isCollapsed) return;
      activate();
    },
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      if (e.target !== e.currentTarget || !['Enter', ' '].includes(e.key)) return;
      e.preventDefault();
      activate();
    },
  };
}
