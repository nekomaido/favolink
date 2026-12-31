'use client';

import type { Table } from '@tanstack/react-table';
import { SearchIcon, X } from 'lucide-react';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group.tsx';
import { Kbd } from '@/components/ui/kbd.tsx';

interface DataTableToolbarProps<TData> {
  table: Table<TData>;
  globalFilter: string;
}

export function Search<TData>({ table, globalFilter }: DataTableToolbarProps<TData>) {
  const isFiltered = globalFilter.length > 0;

  const updateSearch = (value: string) => {
    table.setGlobalFilter(value);
  };

  return (
    <InputGroup className="@max-2xl/main:h-10">
      <InputGroupInput
        value={globalFilter ?? ''}
        onChange={(e) => updateSearch(String(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            updateSearch('');
          }
        }}
        aria-label="Search bookmarks"
        enterKeyHint="search"
        name="search"
        className="h-9 pl-6"
        placeholder="Search..."
      />
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      {isFiltered && (
        <InputGroupAddon align="inline-end" onClick={() => updateSearch('')}>
          <InputGroupButton aria-label="Clear search">
            <X className="mt-[1px]" /> <Kbd className="@max-2xl/main:hidden pointer-coarse:hidden">Esc</Kbd>
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
}
