import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { RowSelectionState } from '@tanstack/react-table';

export function useBookmarkMarquee(
  selection: RowSelectionState,
  selecting: boolean,
  setSelection: (rows: RowSelectionState) => void,
  setSelecting: (active: boolean) => void
) {
  const box = useRef<HTMLDivElement>(null);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  function start(event: ReactPointerEvent<HTMLDivElement>) {
    const area: HTMLDivElement = event.currentTarget;
    const overlay = box.current;
    const target = event.target as Element;
    if (
      !overlay ||
      cleanup.current ||
      event.button !== 0 ||
      !event.isPrimary ||
      event.pointerType === 'touch' ||
      !area.contains(target) ||
      target.closest('[data-bookmark],button,input,a,select,textarea,table,[data-pagination]')
    )
      return;

    const bounds = area.getBoundingClientRect();
    const startX = event.clientX - bounds.left;
    if (startX >= area.clientWidth) return; // Keep the scrollbar draggable.
    const startY = event.clientY - bounds.top + area.scrollTop;
    const base = event.shiftKey || event.ctrlKey || event.metaKey ? selection : {};
    const { pointerId } = event;
    event.preventDefault();
    area.setPointerCapture(pointerId);
    const listeners = new AbortController();
    const { signal } = listeners;
    let x = startX,
      y = event.clientY - bounds.top;
    let active = false,
      frame = 0,
      lastHits: string | undefined;

    function draw() {
      frame = 0;
      const scroll = area.scrollTop;
      const endY = scroll + Math.max(0, Math.min(area.clientHeight, y));
      const left = Math.min(startX, x),
        right = Math.max(startX, x);
      const top = Math.min(startY, endY),
        bottom = Math.max(startY, endY);
      const hits: string[] = [];
      // Compare in scroll-content coordinates so the drag origin stays anchored.
      for (const card of area.querySelectorAll<HTMLElement>('[data-bookmark]')) {
        const rect = card.getBoundingClientRect();
        if (
          rect.right > bounds.left + left &&
          rect.left < bounds.left + right &&
          rect.bottom > bounds.top + top - scroll &&
          rect.top < bounds.top + bottom - scroll
        ) {
          hits.push(card.dataset.bookmark!);
        }
      }
      const key = hits.join(',');
      if (key !== lastHits) {
        lastHits = key;
        const next = { ...base };
        for (const id of hits) next[id] = true;
        setSelection(next);
        setSelecting(selecting || hits.length > 0);
      }
      Object.assign(overlay!.style, {
        display: 'block',
        left: left + 'px',
        top: top + 'px',
        width: right - left + 'px',
        height: bottom - top + 'px',
      });
      const speed = y < 32 ? y - 32 : Math.max(0, y - area.clientHeight + 32);
      if (speed) area.scrollTop += Math.max(-18, Math.min(18, speed / 2));
    }

    function schedule() {
      if (active && !frame) frame = requestAnimationFrame(draw);
    }
    function move(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      x = Math.max(0, Math.min(area.clientWidth, e.clientX - bounds.left));
      y = e.clientY - bounds.top;
      if (Math.hypot(x - startX, y + area.scrollTop - startY) >= 5) active = true;
      schedule();
    }
    function finish() {
      listeners.abort();
      cancelAnimationFrame(frame);
      overlay!.style.display = 'none';
      if (area.hasPointerCapture(pointerId)) area.releasePointerCapture(pointerId);
      cleanup.current = null;
    }
    function cancel() {
      finish();
      if (active) {
        setSelection(selection);
        setSelecting(selecting);
      }
    }
    cleanup.current = finish;
    area.addEventListener('pointermove', move, { signal });
    area.addEventListener('scroll', schedule, { signal });
    area.addEventListener(
      'pointerup',
      (e) => {
        if (e.pointerId !== pointerId) return;
        move(e);
        cancelAnimationFrame(frame);
        if (active) draw();
        finish();
      },
      { signal }
    );
    area.addEventListener(
      'lostpointercapture',
      (e) => {
        if (e.pointerId === pointerId) cancel();
      },
      { signal }
    );
    window.addEventListener('blur', cancel, { signal });
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          cancel();
        }
      },
      { capture: true, signal }
    );
  }

  return { box, start };
}
