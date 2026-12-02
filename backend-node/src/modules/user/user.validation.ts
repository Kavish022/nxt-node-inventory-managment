import { nameSchema } from "../../validators/fields";
import { z } from "zod";

export const updateUserProfileSchema = z.object({
  name: nameSchema(120).optional(),
  avatarUrl: z
    .string()
    .trim()
    .url()
    .max(500)
    .refine((value) => {
      try {
        return ["https:", "http:"].includes(new URL(value).protocol);
      } catch {
        return false;
      }
    }, "Use an HTTP or HTTPS image URL")
    .nullable()
    .optional(),
});

export const updateUserRoleSchema = z
  .object({
    roleId: z.number().int().positive(),
  })
  .strict();

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  search: z.string().trim().max(120).optional(),
});

export type UpdateUserProfileInput = z.infer<typeof updateUserProfileSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
