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
  tags: z.array(id).max(50).default([]),
});
export const tag = z.object({
  title: z.string().trim().min(1).max(100),
  parent: id.nullable().default(null),
  color: z
    .string()
    .regex(/^(#[0-9a-f]{6}|gray|green|red|yellow|aqua|white|black)$/i)
    .default("gray"),
  pinned: z.boolean().default(false),
  description: z.string().max(500).default(""),
});
export type Tag = z.infer<typeof tag> & { id: number };
export type Item = z.infer<typeof bookmark> & {
  id: number;
  created: number;
  updated: number;
};
