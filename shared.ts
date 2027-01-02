import { z } from "zod";
export const web = z
  .string()
  .trim()
  .max(4096)
  .url()
  .refine((s) => {
    try {
      const u = new URL(s);
      return (
        ["https:", "http:"].includes(u.protocol) && !u.username && !u.password
      );
    } catch {
      return false;
    }
  }, "Use a web URL")
  .transform((s) => new URL(s).href);
export const id = z.number().int().positive();
export const ARCHIVED = -2;
export const bookmark = z.object({
  archived: z.boolean().optional(),
  url: web,
  title: z.string().trim().min(1).max(500),
  description: z.string().max(4000).default(""),
  notes: z.string().max(10000).default(""),
  image: web.or(z.literal("")).default(""),
  favicon: web.or(z.literal("")).default(""),
  folder: id.nullable().default(null),
  tags: z.array(id).max(50).default([]),
});
const title = z.string().trim().min(1).max(100);
export const tag = z.object({ title });
export const folderColors = {
  Red: "#ff453a",
  Orange: "#ff9f0a",
  Yellow: "#ffd60a",
  Green: "#30d158",
  Teal: "#64d2d9",
  Blue: "#0aabff",
  Purple: "#bf94ff",
  Pink: "#ff99cc",
} as const;
export const folderColor = z.enum(folderColors).nullable();
export const folderIcon = z.enum([
  "Favorites", "Personal", "Home", "Work", "Projects",
  "Reading", "Study", "Research", "News", "Ideas", "Notes",
  "Code", "Tools", "Design", "Photos", "Music", "Video",
  "Games", "Travel", "Food", "Shopping", "Finance", "Archive",
]);
export const folder = z.object({
  title,
  parent: id.nullable().default(null),
  color: folderColor.optional(),
  icon: folderIcon.nullable().optional(),
});
export type Folder = z.infer<typeof folder> & { id: number };
export type Tag = z.infer<typeof tag> & { id: number };
export type Item = z.infer<typeof bookmark> & {
  id: number;
  created: number;
  updated: number;
};
