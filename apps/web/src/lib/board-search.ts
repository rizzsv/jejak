import { cardPrioritySchema } from "@vaaleant/shared";
import { z } from "zod";

/**
 * Board URL state (RIZ-105, RIZ-106): the open card and the filters live in the URL so a view
 * can be reloaded and shared. Invalid values are dropped instead of breaking the page.
 */
export const boardSearchSchema = z.object({
  card: z.coerce.number().int().positive().optional().catch(undefined),
  q: z.string().max(200).optional().catch(undefined),
  label: z.string().max(64).optional().catch(undefined),
  priority: cardPrioritySchema.optional().catch(undefined),
  /** "card" opens "Tambah card" in the first column once, from the palette (RIZ-96). */
  new: z.literal("card").optional().catch(undefined),
});
export type BoardSearch = z.infer<typeof boardSearchSchema>;
