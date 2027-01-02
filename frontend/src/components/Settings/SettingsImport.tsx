import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs';
import React, { useContext, useRef, useState } from 'react';
import { StoreContext } from '@/store/storeContext';
import { IconBrandChrome, IconBrandPocket, IconCloud } from '@tabler/icons-react';
import { Spinner } from '@/components/ui/spinner.tsx';

enum ImportSource {
  POCKET = 'Pocket',
  BROWSER = 'Browser',
  RAINDROP_IO = 'Raindrop.io',
}

const sources = [
  {
    title: ImportSource.BROWSER,
    icon: IconBrandChrome,
    id: 'browser-bookmarks-html',
    accept: '.html,.htm,.json',
    label: 'Bookmarks HTML or Favolink JSON',
    description:
      'Choose an export from Chrome, Firefox, Safari, Edge or another browser, or a Favolink backup. Nested folders keep their structure and tags stay flat.',
  },
  {
    title: ImportSource.RAINDROP_IO,
    icon: IconCloud,
    id: 'raindropio-bookmarks-html',
    accept: '.html,.htm',
    label: 'Raindrop.io HTML file',
    description: 'Import bookmarks and tags from Raindrop.io. Collections become folders.',
  },
  {
    title: ImportSource.POCKET,
    icon: IconBrandPocket,
    id: 'pocket-csv',
    accept: '.csv',
    label: 'Pocket CSV',
    description: 'Import bookmark URLs, titles and tags from your Pocket export.',
  },
];

export const SettingsImport = ({ onSuccess }: { onSuccess?: () => void }) => {
  const store = useContext(StoreContext);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<ImportSource>(ImportSource.BROWSER);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    setSelectedFile(file);
  };

  const submit = async () => {
    if (!selectedFile || isLoading) return;
    setIsLoading(true);
    try {
      if (await store.importBookmarks(selectedFile)) onSuccess?.();
    } finally {
      setIsLoading(false);
    }
  };

  const resetFile = () => {
    setSelectedFile(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const handleTabChange = (value: ImportSource) => {
    setActiveTab(value);
    resetFile();
  };

  return (
    <section className="grid min-w-0 gap-4">
      <h3 className="font-semibold tracking-tight">Import bookmarks</h3>
      <Tabs value={activeTab} onValueChange={handleTabChange} className="min-w-0 gap-5">
        <TabsList aria-label="Import source" className="grid h-auto w-full grid-cols-3">
          {sources.map(({ title, icon: Icon }) => (
            <TabsTrigger
              key={title}
              value={title}
              className="min-w-0 flex-col px-1 py-2 text-xs sm:flex-row sm:text-sm"
            >
              <Icon />
              {title}
            </TabsTrigger>
          ))}
        </TabsList>
        {sources.map(({ title, id, label, description, accept }) => (
          <TabsContent key={title} value={title} className="space-y-2">
            <Label htmlFor={id}>{label}</Label>
            <Input
              id={id}
              accept={accept}
              type="file"
              ref={inputRef}
              onChange={handleFileChange}
              disabled={isLoading}
            />
            <p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
          </TabsContent>
        ))}
      </Tabs>
      <Button className="justify-self-end" onClick={submit} disabled={!selectedFile || isLoading} type="submit">
        {isLoading && <Spinner />}
        Import {activeTab} Bookmarks
      </Button>
    </section>
  );
};
