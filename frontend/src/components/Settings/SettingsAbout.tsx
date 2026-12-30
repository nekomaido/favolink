import { Logo } from '@/components/Logo';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StoreContext } from '@/store/storeContext';
import { BookOpen, Puzzle, HardDrive, Download } from 'lucide-react';
import { useContext } from 'react';

const tips = [
  {
    icon: BookOpen,
    label: 'Organize your links',
    text: 'Use Add to save a bookmark. Type in Tags to create a tag or choose an existing one. Edit a tag in the sidebar to give it a parent.',
  },
  {
    icon: Puzzle,
    label: 'Save from your browser',
    text: 'Open Integrations to set up Favolink Clipper, the browser bookmarklet or a home screen shortcut.',
  },
  {
    icon: Download,
    label: 'Keep a backup',
    text: 'Choose Import → Export JSON to save your links, notes and nested tags. Choose HTML for a file you can import into a browser.',
  },
  {
    icon: HardDrive,
    label: 'Manage preview images',
    text: 'Storage shows the image cache for this library. Clearing it keeps the bookmarks and their original image URLs.',
  },
];

export const SettingsAbout = () => {
  const store = useContext(StoreContext);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col items-center gap-3 py-5 text-center">
        <Logo large />
        <div className="text-muted-foreground text-sm">Version {store.appInfo?.installed_version}</div>
        <p className="text-sm">Your private bookmark library</p>
        <code className="bg-muted max-w-full select-all rounded px-2 py-1 text-xs break-all">
          {window.location.origin}
        </code>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {tips.map(({ icon: Icon, label, text }) => (
          <Card key={label} className="gap-3">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Icon className="size-4" />
                {label}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground text-sm leading-relaxed">{text}</CardContent>
          </Card>
        ))}
      </div>
      <p className="text-muted-foreground text-center text-xs">MIT License · Original software © 2025 Denis Dvali</p>
    </div>
  );
};
