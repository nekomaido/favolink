import z from 'zod';

export type CreateUserType = {
  username: string;
  password: string;
  confirm_password: string;
};

export type LoginType = {
  username: string;
  password: string;
};

export type UpdateUsernameType = {
  username: string;
};

export type UserType = {
  id: number;
  username: string;
};

export type UpdatePasswordType = {
  password: string;
  confirm_password: string;
};

export const UrlSchema = z
  .string()
  .trim()
  .min(1, { message: 'URL is required' })
  .transform((val) => (val.includes(':') ? val : `https://${val}`))
  .pipe(z.url());

const tagChoice = z
  .number()
  .int()
  .positive()
  .or(z.string().regex(/^create:.+/));
export type TagChoice = z.infer<typeof tagChoice>;

export const ItemSchema = z.object({
  id: z.any().optional(),
  title: z.string().min(1, { message: 'Title is required' }),
  url: UrlSchema,
  description: z.string().optional(),
  comments: z.string().optional(),
  image: UrlSchema.optional().or(z.literal('')),
  folder: z.number().int().positive().nullable().optional(),
  tags: z.array(tagChoice).max(50, 'Select up to 50 tags.').optional(),
  created_at: z.any().optional(),
  updated_at: z.any().optional(),
});

export type ItemDraft = z.infer<typeof ItemSchema>;
export type ItemType = Omit<ItemDraft, 'tags'> & { tags: number[] };

export type LayoutType = 'table' | 'cards' | 'list';
