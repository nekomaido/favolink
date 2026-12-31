import { BookmarkRow } from '@/components/LibraryDrag';
import { BookmarkCheckbox } from '../Controls/BookmarkCheckbox';
import { renderField } from '@/components/Table/FieldFormatters.tsx';

export const ListLayout = ({ rows, rowProps, selecting }) => {
  return (
    <div className="flex flex-col divide-y">
      {rows.map((row) => {
        const imageOutput = row
          .getVisibleCells()
          .filter((cell) => cell.column.id === 'image')
          .map((cell) => renderField({ cell }))
          .filter((r) => r !== null);
        return (
          <BookmarkRow
            as="div"
            key={row.original.id}
            {...rowProps(row)}
            data-state={row.getIsSelected() && 'selected'}
            className="onhover-container @container/item relative mx-2 transition-colors"
          >
            {selecting && <BookmarkCheckbox row={row} className="absolute top-6 left-1 @3xl/item:top-12" />}
            <div
              data-state={row.getIsSelected() && 'selected'}
              className="list-content data-[state=selected]:bg-muted/50 -mx-2 flex h-full flex-row flex-nowrap gap-4 px-8 py-6 @xl/item:gap-6 @xl/item:px-10 @3xl/item:gap-12 @3xl/item:py-12"
            >
              {imageOutput.length > 0 && imageOutput && (
                <div className="list-thumbnail max-w-md flex-1 pt-1.5 @6xl/item:pt-0">{imageOutput}</div>
              )}
              <div className="flex h-full min-w-0 flex-2 flex-col items-start gap-1.5 text-left @xl/item:gap-3">
                {row
                  .getVisibleCells()
                  .filter((cell) => cell.column.id !== 'image')
                  .map((cell) => renderField({ cell }))}
              </div>
            </div>
          </BookmarkRow>
        );
      })}
    </div>
  );
};
