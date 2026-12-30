import { useEffect, useRef, type ReactNode } from 'react';
import { useStableCallback } from '@base-ui/utils/useStableCallback';
import { Editable, EditableInput } from '@/components/ui/editable';

type Props = {
  kind: 'Folder' | 'Tag';
  name: string;
  onClose: () => void;
  onSave: (title: string) => void;
};

export function NameInput({ kind, name, onClose, onSave, inline = false }: Props & { inline?: boolean }) {
  const tag = kind === 'Tag';
  return (
    <Editable
      defaultEditing
      defaultValue={name}
      className={inline ? 'absolute inset-0' : 'flex-1'}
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
        style={inline ? { font: 'inherit' } : undefined}
        className={
          inline
            ? 'h-full min-w-0 border-0 p-0 text-inherit focus-visible:ring-0'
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
  icon,
  count,
  className,
  pressed,
  disabled,
  ...props
}: Props & {
  editing: boolean;
  onEdit: () => void;
  onActivate: () => void;
  icon: ReactNode;
  count?: ReactNode;
  className: string;
  pressed?: boolean;
  disabled?: boolean;
}) {
  const timer = useRef<number>(undefined);
  const activate = useStableCallback(onActivate);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const folder = props.kind === 'Folder';
  const content = (
    <>
      {icon}
      <span className="relative flex min-w-0">
        {editing && (
          <span
            aria-hidden
            className="border-ring pointer-events-none absolute -inset-x-1 -inset-y-0.5 rounded-sm border"
          />
        )}
        {!folder && '#'}
        <span className="relative min-w-0" data-name>
          <span className={editing ? 'invisible block truncate' : 'block truncate'}>{props.name}</span>
          {editing && <NameInput {...props} inline />}
        </span>
      </span>
      {count}
    </>
  );
  if (editing)
    return (
      <div className={className} aria-pressed={pressed}>
        {content}
      </div>
    );
  return (
    <button
      type="button"
      className={className}
      data-folder-name={folder ? '' : undefined}
      title={folder ? props.name : undefined}
      aria-label={folder ? undefined : '#' + props.name}
      aria-pressed={pressed}
      disabled={disabled}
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
      {content}
    </button>
  );
}
