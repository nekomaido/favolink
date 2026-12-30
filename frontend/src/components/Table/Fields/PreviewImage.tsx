import * as React from 'react';
import { useEffect } from 'react';
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog.tsx';
import { IconX } from '@tabler/icons-react';
import { ImageOff } from 'lucide-react';
import { cn } from '@/lib/utils.ts';
import { Spinner } from '@/components/ui/spinner.tsx';
import { ItemType } from '@/lib/types.ts';

export const PreviewImage = ({
  inline = false,
  imageUrl,
  item,
  className,
}: {
  inline?: boolean;
  imageUrl: string;
  item: ItemType | null;
  className?: string;
}) => {
  const [isLoaded, setIsLoaded] = React.useState<boolean | null>(null); // null for loading in progress, true for success, false for failure
  const imageLocalURL =
    item?.id && item.image === imageUrl
      ? '/api/v1/images/' + item.id + '?v=' + encodeURIComponent(item.updated_at)
      : '/api/v1/preview?url=' + encodeURIComponent(imageUrl);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsLoaded(null);
  }, [imageUrl]);

  const thumbnail = (
    <img
      draggable={false}
      alt={inline ? '' : 'Preview'}
      className={cn(className, 'item__image', isLoaded ? '' : 'hidden')}
      src={imageLocalURL}
      onLoad={() => setIsLoaded(true)}
      onError={() => setIsLoaded(false)}
    />
  );
  return (
    <div className="group item__image-container relative">
      {isLoaded === null && (
        <div
          className={cn(
            'item__image flex min-h-16 min-w-16 animate-pulse items-center justify-center bg-muted',
            className
          )}
        >
          <Spinner className="text-muted-foreground size-6" />
        </div>
      )}
      {isLoaded === false && (
        <div
          className={cn(
            'text-muted-foreground item__image flex min-h-16 min-w-16 items-center justify-center bg-muted',
            className
          )}
          title={`Image link is broken: ${imageUrl}`}
        >
          <ImageOff />
        </div>
      )}
      {inline ? (
        thumbnail
      ) : (
        <Dialog>
          <DialogTrigger asChild>
            <button type="button" aria-label="Preview image" className={cn('block w-full', !isLoaded && 'hidden')}>
              {thumbnail}
            </button>
          </DialogTrigger>
          <DialogContent
            aria-describedby={undefined}
            showCloseButton={false}
            className="w-max border-0 bg-transparent p-0 shadow-none"
          >
            <DialogTitle className="sr-only">Image Preview</DialogTitle>
            <DialogClose asChild>
              <button
                type="button"
                className="bg-background hover:bg-accent absolute -top-4 -right-4 rounded-full p-2 shadow transition"
                aria-label="Close"
              >
                <IconX size={20} />
              </button>
            </DialogClose>
            <img
              className={cn('h-auto max-h-[90vh] object-contain', imageUrl.endsWith('.svg') ? 'w-[500px]' : 'w-auto')}
              src={imageLocalURL}
              title={imageUrl}
              alt={'Preview of image: ' + imageUrl}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
