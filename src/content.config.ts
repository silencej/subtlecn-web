import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const news = defineCollection({
  loader: glob({ base: "./src/content/news", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    category: z.enum(["company", "industry", "blog"]),
    summary: z.string(),
    source: z.string(),
    published: z.boolean().default(true),
  }),
});

export const collections = { news };
