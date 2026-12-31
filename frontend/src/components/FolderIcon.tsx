import {
  Archive, BookOpen, BriefcaseBusiness, CodeXml, FileText, FlaskConical, Folder,
  Gamepad2, GraduationCap, Heart, House, Images, Kanban, Lightbulb, Music,
  Newspaper, Palette, Plane, ShoppingBag, Star, Utensils, Video, Wallet, Wrench,
} from 'lucide-react';
import { observer } from 'mobx-react-lite';
import type { Folder as FolderData } from '../../../shared';

export const folderIcons = {
  Default: Folder, Favorites: Star, Personal: Heart, Home: House, Work: BriefcaseBusiness, Projects: Kanban,
  Reading: BookOpen, Study: GraduationCap, Research: FlaskConical, News: Newspaper, Ideas: Lightbulb, Notes: FileText,
  Code: CodeXml, Tools: Wrench, Design: Palette, Photos: Images, Music, Video,
  Games: Gamepad2, Travel: Plane, Food: Utensils, Shopping: ShoppingBag, Finance: Wallet, Archive,
} satisfies Record<NonNullable<FolderData['icon']> | 'Default', typeof Folder>;

export const FolderIcon = observer(({ folder }: { folder?: FolderData }) => {
  const name = folder?.icon ?? 'Default';
  const Icon = folderIcons[name] ?? Folder;
  return (
    <Icon
      aria-hidden
      data-folder-icon={name}
      className="text-muted-foreground size-4 shrink-0"
      style={{ color: folder?.color ?? undefined }}
    />
  );
});
