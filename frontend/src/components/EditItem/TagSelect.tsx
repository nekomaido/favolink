import { useContext, useId, useState } from 'react';
import { observer } from 'mobx-react-lite';
import { Plus } from 'lucide-react';
import { StoreContext } from '@/store/storeContext';
import type { TagChoice } from '@/lib/types';
import { TagsInput, TagsInputInput, TagsInputItem, TagsInputList } from '@/components/ui/tags-input';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';

export const TagSelect = observer(
  ({ value, onChange }: { value: TagChoice[]; onChange: (ids: TagChoice[]) => void }) => {
    const store = useContext(StoreContext);
    const [query, setQuery] = useState('');
    const [highlight, setHighlight] = useState(0);
    const listId = useId();
    const names = value.map((v) => (typeof v === 'number' ? (store.tags[v]?.title ?? String(v)) : v.slice(7)));
    const selected = new Set(names.map((name) => name.toLowerCase()));
    const available = new Map(store.tagsArray.map((tag) => [tag.title.toLowerCase(), tag.id]));
    const title = query.trim();
    const search = title.toLowerCase();
    const create = !!title && !available.has(search) && !selected.has(search);
    const suggestions =
      title && value.length < 50
        ? store.tagsArray
            .filter((t) => t.title.toLowerCase().includes(search) && !selected.has(t.title.toLowerCase()))
            .slice(0, 8)
            .map((t) => t.title)
        : [];
    if (create && value.length < 50) suggestions.unshift(title);
    const changeQuery = (text: string) => {
      setQuery(text);
      setHighlight(0);
    };
    const update = (labels: string[]) => {
      const choices = new Map<string, TagChoice>();
      for (const label of labels) {
        const clean = label.trim();
        if (!clean || clean.length > 100 || choices.size === 50) continue;
        const key = clean.toLowerCase();
        const previous = names.indexOf(clean);
        choices.set(key, previous >= 0 ? value[previous] : (available.get(key) ?? 'create:' + clean));
      }
      onChange([...choices.values()]);
      changeQuery('');
    };
    const open = suggestions.length > 0;
    return (
      <Popover
        open={open}
        onOpenChange={(v) => {
          if (!v) changeQuery('');
        }}
      >
        <TagsInput
          className="w-full min-w-0"
          value={names}
          max={50}
          onValueChange={update}
          addOnPaste
          onInvalid={() => changeQuery('')}
        >
          <PopoverAnchor asChild>
            <TagsInputList>
              {names.map((name) => (
                <TagsInputItem key={name} value={name}>
                  #{name}
                </TagsInputItem>
              ))}
              <TagsInputInput
                aria-label="Tags"
                role="combobox"
                aria-autocomplete="list"
                aria-controls={open ? listId : undefined}
                aria-expanded={open}
                aria-activedescendant={open ? listId + '-' + highlight : undefined}
                className={
                  value.length
                    ? 'border-muted-foreground/60 h-6.5 min-w-20 max-w-full flex-none field-sizing-content rounded-full border border-dotted px-2 text-xs placeholder:text-center max-md:min-w-24'
                    : 'min-w-24'
                }
                size={value.length ? 1 : undefined}
                placeholder={value.length ? '+ Add tag' : 'Type to search or create tags...'}
                value={query}
                maxLength={100}
                onChange={(e) => changeQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) {
                    if (e.key === 'Enter') e.preventDefault();
                    return;
                  }
                  if (!open) return;
                  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    const index =
                      (highlight + (e.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length;
                    setHighlight(index);
                    document.getElementById(listId + '-' + index)?.scrollIntoView({ block: 'nearest' });
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    update([...names, suggestions[highlight] ?? title]);
                  }
                }}
              />
            </TagsInputList>
          </PopoverAnchor>
        </TagsInput>
        <PopoverContent
          id={listId}
          role="listbox"
          aria-label="Tag suggestions"
          className="max-h-[min(15rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) overflow-y-auto p-1"
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            if ((e.target as Element).closest('[data-slot=tags-input]')) e.preventDefault();
          }}
          onWheel={(e) => e.stopPropagation()}
        >
          {suggestions.map((name, index) => (
            <button
              key={name}
              type="button"
              tabIndex={-1}
              role="option"
              aria-selected={index === highlight}
              id={listId + '-' + index}
              className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm aria-selected:bg-accent"
              onPointerMove={() => setHighlight(index)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => update([...names, name])}
            >
              {create && index === 0 ? (
                <>
                  <Plus className="size-4 shrink-0" />
                  <span className="truncate">Create new tag: "{name}"</span>
                </>
              ) : (
                <span className="truncate">#{name}</span>
              )}
            </button>
          ))}
        </PopoverContent>
      </Popover>
    );
  }
);
