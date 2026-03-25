import { z } from "zod";

export const adminLoginSchema = z.object({
  token: z.string().min(1),
});

export const createCategorySchema = z.object({
  name: z.string().min(2).max(80),
});

export const updateFileSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  categoryId: z.string().uuid().optional(),
});

