import React, { useContext, useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FolderPicker, FolderSelect } from '@/components/FolderPicker';
import { useItemListState } from '@/hooks/useItemListState';
import { TagSelect } from '@/components/EditItem/TagSelect.tsx';
import { Textarea } from '../ui/textarea';
import { StoreContext } from '@/store/storeContext';
import { zodResolver } from '@hookform/resolvers/zod';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '../ui/form';
import { ItemDraft, ItemSchema, ItemType, UrlSchema } from '@/lib/types.ts';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle, Download, Image as ImageIcon, Loader2 } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip.tsx';
import { toast } from 'sonner';
import { Spinner } from '@/components/ui/spinner.tsx';
import { Separator } from '@/components/ui/separator.tsx';
import { DeleteDialog } from '@/components/Table/Controls/DeleteDialog.tsx';
import { PreviewImage } from '@/components/Table/Fields/PreviewImage.tsx';
import { cn, safeDecodeURI } from '@/lib/utils.ts';
import { DuplicatesList } from '@/components/EditItem/DuplicatesList.tsx';
import { observer } from 'mobx-react-lite';
import { api } from '../../../../src/api';
import type { Item } from '../../../../shared';

interface EditItemFormProps {
  item: ItemType | null;
  isCloseWindowOnSubmit: boolean;
  predefinedValues?: {
    url: string;
    title: string;
    description: string;
    image: string;
  };
  showBackButton?: boolean;
}

const INITIAL_ITEM_DATA: ItemType = {
  id: '',
  title: '',
  url: '',
  description: '',
  comments: '',
  image: '',
  tags: [],
  created_at: undefined,
  updated_at: undefined,
};

const EditItemForm = observer(
  ({ item, isCloseWindowOnSubmit, predefinedValues, showBackButton = false }: EditItemFormProps) => {
    const store = useContext(StoreContext);
    const [isMetadataLoading, setIsMetadataLoading] = React.useState(false);
    const [isSubmitSuccess, setIsSubmitSuccess] = React.useState(false);
    const [closeCountdown, setCloseCountdown] = React.useState(1);
    const { folder, tags } = useItemListState();
    const FolderField = item ? FolderSelect : FolderPicker;
    const [initial] = React.useState(() => {
      const last = Number(localStorage.getItem('clipper-folder'));
      const selected = isCloseWindowOnSubmit ? last : folder;
      return {
        ...INITIAL_ITEM_DATA,
        folder: store.folderPaths.has(selected) ? selected : null,
        tags: tags.filter((id) => store.tags[id]),
      };
    });
    const defaultValues = useMemo(
      () => item || { ...initial, ...(predefinedValues || {}) },
      [item, predefinedValues, initial]
    );
    const navigate = useNavigate();

    const form = useForm<ItemDraft>({
      resolver: zodResolver(ItemSchema),
      defaultValues: defaultValues,
      mode: 'onChange',
    });

    let imageUrl = form.watch('image') as string | undefined;
    try {
      imageUrl = UrlSchema.parse(imageUrl);
    } catch {
      /* empty */
    }
    const url = form.watch('url') as string;
    const urlForDuplicatesCheck = useDeferredValue(url);
    const [forceImageRefetch, setForceImageRefetch] = React.useState(false);
    const initialImageUrl = useRef(imageUrl);

    // Force image refetch if the image URL has changed
    useEffect(() => {
      if (imageUrl === initialImageUrl.current || forceImageRefetch) {
        return;
      }
      setForceImageRefetch(true);
    }, [imageUrl, forceImageRefetch]);

    // Reset form when item changes (e.g. when opening a different item in the modal)
    useEffect(() => {
      form.reset(defaultValues);
    }, [defaultValues, form]);

    // Auto-fetch metadata when adding a new bookmark with a valid URL and empty metadata fields.
    const autoFetchedUrl = useRef<string | null>(null);
    useEffect(() => {
      if (item) return;
      let processedUrl: string;
      try {
        processedUrl = UrlSchema.parse(url);
        if (!processedUrl.startsWith('http://') && !processedUrl.startsWith('https://')) return;
      } catch {
        return;
      }
      if (autoFetchedUrl.current === processedUrl) return;
      const values = form.getValues();
      if (values.title && values.description && values.image) return;
      let cancelled = false;
      const timer = setTimeout(async () => {
        autoFetchedUrl.current = processedUrl;
        setIsMetadataLoading(true);
        try {
          const data = await api<Pick<Item, 'title' | 'description' | 'image'>>('metadata', { url: processedUrl });
          if (cancelled || form.getValues('url')?.trim() !== url.trim()) return;
          if (!form.getValues('title') && data.title) form.setValue('title', data.title, { shouldValidate: true });
          if (!form.getValues('description') && data.description) form.setValue('description', data.description);
          if (!form.getValues('image') && data.image) {
            form.setValue('image', safeDecodeURI(data.image));
            setForceImageRefetch(true);
          }
        } catch {
          // Silent fallback: users can still save manually without an error toast.
        } finally {
          if (!cancelled) setIsMetadataLoading(false);
        }
      }, 400);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }, [item, url, form]);

    const handleSaveClose = async (values: ItemDraft) => {
      let result;

      if (values.id) {
        result = await store.updateItem(values, values.id, forceImageRefetch);
      } else {
        result = await store.createItem(values, isCloseWindowOnSubmit);
      }
      if (!result) {
        return;
      }
      if (isCloseWindowOnSubmit && !item) localStorage.setItem('clipper-folder', String(values.folder ?? 0));
      success();
    };

    const handleDelete = async (id) => {
      const result = await store.deleteItems([id]);
      if (!result) {
        return;
      }
      success();
    };

    const success = () => {
      if (isCloseWindowOnSubmit) {
        setIsSubmitSuccess(true);
      } else {
        store.closeModal();
        form.reset();
      }
    };

    // Countdown timer for auto-close
    useEffect(() => {
      if (!isSubmitSuccess || !isCloseWindowOnSubmit) {
        return;
      }

      if (closeCountdown <= 0) {
        window.close();
        return;
      }

      const timer = setTimeout(() => {
        setCloseCountdown((prev) => prev - 1);
      }, 1000);

      return () => clearTimeout(timer);
    }, [isSubmitSuccess, isCloseWindowOnSubmit, closeCountdown]);

    const cancel = () => {
      if (isCloseWindowOnSubmit) {
        window.close();
      } else {
        store.closeModal();
        form.reset();
      }
    };

    const updateMetadataFromUrl = async (event) => {
      event.preventDefault();

      let processedUrl;

      try {
        const result = await form.trigger('url');
        if (!result) {
          throw new Error();
        }
        processedUrl = UrlSchema.parse(form.getValues('url'));

        if (!processedUrl.startsWith('http://') && !processedUrl.startsWith('https://')) {
          throw new Error();
        }
      } catch {
        toast.error('Please provide a valid URL starting with http or https.', { position: 'top-center' });
        return;
      }

      setIsMetadataLoading(true);

      const data: { data: { title: string; description: string; image: string } } =
        await store.fetchUrlMetadata(processedUrl);

      setIsMetadataLoading(false);

      if (!data || !data?.data) {
        return;
      }

      form.setValue('title', data.data.title || '');
      form.setValue('description', data.data.description || '');
      form.setValue('image', safeDecodeURI(data.data.image || ''));

      // Force image refetch after metadata update to update the preview
      setForceImageRefetch(true);
    };

    const renderTextField = (name: keyof ItemDraft, label: string, isDisabled = false) => (
      <FormField
        control={form.control}
        name={name}
        render={({ field }) => (
          <FormItem>
            <FormLabel>{label}</FormLabel>
            <FormControl>
              <Input
                type="text"
                disabled={isDisabled}
                className={isDisabled ? 'text-muted-foreground' : undefined}
                {...field}
                value={field.value ?? ''}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    );

    const renderTextareaField = (name: keyof ItemDraft, label: string) => (
      <FormField
        control={form.control}
        name={name}
        render={({ field }) => (
          <FormItem>
            <FormLabel>{label}</FormLabel>
            <FormControl>
              <Textarea className="overflow-y-auto" {...field} value={field.value ?? ''} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    );

    const renderTagsField = () => (
      <FormField
        control={form.control}
        name="tags"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Tags</FormLabel>
            <FormControl className="text-left">
              <TagSelect value={field.value ?? []} onChange={field.onChange} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    );

    if (isSubmitSuccess && isCloseWindowOnSubmit) {
      return (
        <div className="flex h-[100dvh] flex-col items-center justify-center p-6">
          <CheckCircle className="mb-4 size-16" />
          <h2 className="mb-2 text-xl font-semibold">Bookmark Saved!</h2>
          <p className="text-muted-foreground">
            This window will close in {closeCountdown} second{closeCountdown !== 1 ? 's' : ''}...
          </p>
        </div>
      );
    }

    return (
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(handleSaveClose)}
          className={cn('flex h-dvh min-w-0 flex-col', !isCloseWindowOnSubmit && 'md:h-auto md:max-h-[95dvh]')}
        >
          <h2 className="flex h-14 shrink-0 items-center border-b pr-14 pl-4 text-left text-lg font-semibold tracking-tight sm:pl-6">
            {showBackButton && (
              <Button type="button" variant="outline" size="icon" className="mr-4" onClick={() => navigate(-1)}>
                <ArrowLeft />
              </Button>
            )}
            {item ? 'Edit Bookmark' : 'Create Bookmark'}
          </h2>
          <div className="flex min-h-0 flex-auto flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:px-6 sm:py-5 [&>*]:shrink-0">
            {!item && <DuplicatesList url={urlForDuplicatesCheck} />}
            <div className="grid gap-3">
              <FormField
                control={form.control}
                name="url"
                render={({ field }) => {
                  return (
                    <FormItem>
                      <FormLabel>URL</FormLabel>
                      <FormControl>
                        <div className="flex flex-row gap-2">
                          <Input
                            type="text"
                            aria-label="URL"
                            value={field.value ?? undefined}
                            onChange={(value) => {
                              field.onChange(value ?? null);
                            }}
                          />
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                size="icon"
                                aria-label="Fetch metadata"
                                onClick={(e) => updateMetadataFromUrl(e)}
                                variant="outline"
                                disabled={isMetadataLoading}
                              >
                                {isMetadataLoading ? <Loader2 className="animate-spin" /> : <Download />}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Pull title, description and image from the URL.</TooltipContent>
                          </Tooltip>
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />
            </div>

            <div className="grid gap-3">{renderTextField('title', 'Title')}</div>

            <div className="grid gap-3">{renderTextareaField('description', 'Description')}</div>

            <div className="flex items-end gap-3">
              <div className="min-w-0 flex-1">{renderTextField('image', 'Image URL')}</div>
              <div className="w-20 shrink-0">
                {imageUrl === '' ? (
                  <div
                    className="text-muted-foreground bg-muted flex h-14 items-center justify-center rounded-md border"
                    title="No image"
                  >
                    <ImageIcon />
                  </div>
                ) : (
                  <PreviewImage
                    imageUrl={imageUrl}
                    item={!forceImageRefetch && item ? item : null}
                    className="bg-muted h-14 min-h-0 w-full rounded-md border object-contain"
                  />
                )}
              </div>
            </div>

            <Separator />

            <FormField
              control={form.control}
              name="folder"
              render={({ field }) => (
                <FormItem className="min-w-0">
                  <FormLabel>Folder</FormLabel>
                  <FolderField value={field.value} onChange={field.onChange} />
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-3">{renderTagsField()}</div>

            <div className="grid gap-3">{renderTextareaField('comments', 'Notes')}</div>

            {item && (
              <div className="grid gap-4 sm:grid-cols-2">
                {renderTextField('created_at', 'Created at', true)}
                {renderTextField('updated_at', 'Updated at', true)}
              </div>
            )}
          </div>
          <div className="grid shrink-0 grid-cols-2 justify-end gap-2 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex sm:px-6 max-sm:[&_button]:h-11 max-sm:[&_button]:px-2">
            {item && (
              <div className="sm:mr-auto">
                <DeleteDialog onConfirm={() => handleDelete(item.id)} itemsCount={1}>
                  <Button variant="destructive" className="w-full">
                    Delete
                  </Button>
                </DeleteDialog>
              </div>
            )}

            <Button onClick={cancel} type="button" variant="secondary">
              Cancel
            </Button>

            <Button type="submit" className={item ? 'col-span-full' : undefined} disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Spinner />}
              {item ? 'Save changes' : 'Save'}
            </Button>
          </div>
        </form>
      </Form>
    );
  }
);

export default EditItemForm;
