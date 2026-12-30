import { useEffect, useRef, type ReactElement } from 'react';
import { Slot } from 'radix-ui';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { Editable, EditableInput } from '@/components/ui/editable';

type Props = {
  kind: 'Folder' | 'Tag';
  name: string;
  onClose: () => void;
  onSave: (title: string) => void;
};

export function NameInput({ kind, name, onClose, onSave }: Props) {
  const tag = kind === 'Tag';
  return (
    <Editable
      defaultEditing
      defaultValue={name}
      className={tag ? 'max-w-full' : 'flex-1'}
      onEditingChange={(editing) => {
        if (!editing) onClose();
      }}
      onSubmit={(value) => {
        const title = tag ? value.trim().replace(/^#/, '').trim() : value.trim();
        if (title && title !== name) onSave(title);
      }}
    >
      <EditableInput
        aria-label={kind + ' name'}
        maxLength={100}
        className={
          tag
            ? 'bg-field h-6.5 w-32 min-w-0 rounded-full px-2.5 text-xs md:text-xs'
            : 'bg-field h-8 min-w-0 rounded-md px-2 text-sm'
        }
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          if (event.nativeEvent.isComposing) {
            event.preventDefault();
            return;
          }
          event.stopPropagation();
          event.nativeEvent.preventDefault();
        }}
      />
    </Editable>
  );
}

export function EditableName({
  editing,
  onEdit,
  onActivate,
  children,
  ...props
}: Props & {
  editing: boolean;
  onEdit: () => void;
  onActivate: () => void;
  children: ReactElement;
}) {
  const timer = useRef<number>(undefined);
  const activate = useStableCallback(onActivate);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  if (editing) return <NameInput {...props} />;
  return (
    <Slot.Root
      aria-keyshortcuts="F2"
      aria-description="Double-click or press F2 to rename"
      onClick={(e) => {
        window.clearTimeout(timer.current);
        if (e.detail === 0) onActivate();
        else if (e.detail === 1) timer.current = window.setTimeout(activate, 220);
      }}
      onDoubleClick={onEdit}
      onKeyDown={(e) => {
        if (e.key === 'F2') {
          e.preventDefault();
          window.clearTimeout(timer.current);
          onEdit();
        }
      }}
    >
      {children}
    </Slot.Root>
  );
}
