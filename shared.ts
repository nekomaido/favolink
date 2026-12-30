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
export const bookmark = z.object({
  url: web,
  title: z.string().trim().min(1).max(500),
  description: z.string().max(4000).default(""),
  notes: z.string().max(10000).default(""),
  image: web.or(z.literal("")).default(""),
  folder: id.nullable().default(null),
  tags: z.array(id).max(50).default([]),
});
const title = z.string().trim().min(1).max(100);
export const tag = z.object({ title });
export const folder = z.object({
  title,
  parent: id.nullable().default(null),
});
export type Folder = z.infer<typeof folder> & { id: number };
export type Tag = z.infer<typeof tag> & { id: number };
export type Item = z.infer<typeof bookmark> & {
  id: number;
  created: number;
  updated: number;
};
