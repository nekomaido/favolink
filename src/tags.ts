import { id, tag, type Tag } from "../shared";
import { api } from "./api";

export async function ensureTag(tags: Tag[], data: Omit<Tag, "id">) {
  const existing = tags.find(
    (t) => t.title.toLowerCase() === data.title.toLowerCase(),
  );
  if (existing) return existing.id;
  const created = await api<Tag>("tags", data);
  tags.push(created);
  return created.id;
}

export async function resolveTagIds(choices: (number | string)[]) {
  const tags = choices.some((c) => typeof c === "string")
    ? await api<Tag[]>("tags")
    : [];
  const ids = new Set<number>();
  for (const choice of choices) {
    if (typeof choice === "number") ids.add(id.parse(choice));
    else {
      if (!choice.startsWith("create:")) throw Error("Invalid tag selection");
      const data = tag.safeParse({ title: choice.slice(7) });
      if (!data.success) throw Error("Tag names must be 1–100 characters.");
      ids.add(await ensureTag(tags, data.data));
    }
  }
  return [...ids];
}
