import React, { useContext, useDeferredValue, useEffect } from 'react';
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
import { ItemDraft, ItemSchema, ItemType } from '@/lib/types.ts';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle, Download, Image as ImageIcon, Loader2 } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip.tsx';
import { Spinner } from '@/components/ui/spinner.tsx';
import { Separator } from '@/components/ui/separator.tsx';
import { DeleteDialog } from '@/components/Table/Controls/DeleteDialog.tsx';
import { PreviewImage } from '@/components/Table/Fields/PreviewImage.tsx';
import { cn } from '@/lib/utils.ts';
import { DuplicatesList } from '@/components/EditItem/DuplicatesList.tsx';
import { observer } from 'mobx-react-lite';
import { useBookmarkMetadata } from './useBookmarkMetadata';

interface EditItemFormProps {
  item: ItemType | null;
  isCloseWindowOnSubmit: boolean;
  predefinedValues?: {
    url: string;
    title: string;
    description: string;
    image: string;
    favicon?: string;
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
  favicon: '',
  tags: [],
  created_at: undefined,
  updated_at: undefined,
};

function BookmarkSavedWindow() {
  const [seconds, setSeconds] = React.useState(1);
  useEffect(() => {
    if (seconds <= 0) {
      window.close();
      return;
    }
    const timer = setTimeout(() => setSeconds((previous) => previous - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  return (
    <div className="flex h-[100dvh] flex-col items-center justify-center p-6">
      <CheckCircle className="mb-4 size-16" />
      <h2 className="mb-2 text-xl font-semibold">Bookmark Saved!</h2>
      <p className="text-muted-foreground">This window will close in {seconds} second{seconds !== 1 ? 's' : ''}...</p>
    </div>
  );
}

const EditItemForm = observer(
  ({ item, isCloseWindowOnSubmit, predefinedValues, showBackButton = false }: EditItemFormProps) => {
    const store = useContext(StoreContext);
    const [isSubmitSuccess, setIsSubmitSuccess] = React.useState(false);
    const { folder, tags } = useItemListState();
    const [defaultValues] = React.useState<ItemType>(() => {
      if (item) return item;
      const last = Number(localStorage.getItem('clipper-folder'));
      const selected = isCloseWindowOnSubmit ? last : folder;
      return {
        ...INITIAL_ITEM_DATA,
        folder: store.folderPaths.has(selected) ? selected : null,
        tags: tags.filter((id) => store.tags[id]),
        ...predefinedValues,
      };
    });
    const editing = Boolean(defaultValues.id);
    const FolderField = editing ? FolderSelect : FolderPicker;
    const navigate = useNavigate();

    const form = useForm<ItemDraft>({
      resolver: zodResolver(ItemSchema),
      defaultValues: defaultValues,
      mode: 'onChange',
    });

    const { url, imageUrl, isMetadataLoading, forceImageRefetch, refreshMetadata, faviconFor } =
      useBookmarkMetadata(form, defaultValues);
    const urlForDuplicatesCheck = useDeferredValue(url);

    const handleSaveClose = async (values: ItemDraft) => {
      const data = { ...values, favicon: faviconFor(values) };
      const result = editing
        ? await store.updateItem(data, defaultValues.id, forceImageRefetch)
        : await store.createItem(data, isCloseWindowOnSubmit);
      if (!result) return;
      if (isCloseWindowOnSubmit && !editing) localStorage.setItem('clipper-folder', String(values.folder ?? 0));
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
      if (isCloseWindowOnSubmit) setIsSubmitSuccess(true);
      else store.closeModal();
    };

    const cancel = () => {
      if (isCloseWindowOnSubmit) window.close();
      else store.closeModal();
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

    if (isSubmitSuccess) return <BookmarkSavedWindow />;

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
            {editing ? 'Edit Bookmark' : 'Create Bookmark'}
          </h2>
          <div className="flex min-h-0 flex-auto flex-col gap-4 overflow-y-auto overscroll-contain p-4 sm:px-6 sm:py-5 [&>*]:shrink-0">
            {!editing && <DuplicatesList url={urlForDuplicatesCheck} />}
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
                                onClick={refreshMetadata}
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
                    item={editing && !forceImageRefetch ? defaultValues : null}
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

            {editing && (
              <div className="grid gap-4 sm:grid-cols-2">
                {renderTextField('created_at', 'Created at', true)}
                {renderTextField('updated_at', 'Updated at', true)}
              </div>
            )}
          </div>
          <div className="grid shrink-0 grid-cols-2 justify-end gap-2 border-t p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex sm:px-6 max-sm:[&_button]:h-11 max-sm:[&_button]:px-2">
            {editing && (
              <div className="sm:mr-auto">
                <DeleteDialog onConfirm={() => handleDelete(defaultValues.id)} itemsCount={1}>
                  <Button variant="destructive" className="w-full">
                    Delete
                  </Button>
                </DeleteDialog>
              </div>
            )}

            <Button onClick={cancel} type="button" variant="secondary">
              Cancel
            </Button>

            <Button type="submit" className={editing ? 'col-span-full' : undefined} disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Spinner />}
              {editing ? 'Save changes' : 'Save'}
            </Button>
          </div>
        </form>
      </Form>
    );
  }
);

export default EditItemForm;
