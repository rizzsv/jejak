import { cardPrioritySchema, parseCardRef } from "@vaaleant/shared";
import { z } from "zod";

/** A single value from an older link (`?label=id`) reads as a list of one. */
function list<T extends z.ZodType>(item: T) {
  return z
    .preprocess(
      (value) => (Array.isArray(value) ? (value as unknown[]) : [value]),
      z.array(item).max(20),
    )
    .transform((values) => (values.length === 0 ? undefined : [...new Set(values)]))
    .optional()
    .catch(undefined);
}

/**
 * Board URL state (RIZ-105, RIZ-107): the open card and the filters live in the URL so a view
 * can be reloaded and shared. Invalid values are dropped instead of breaking the page.
 */
export const boardSearchSchema = z.object({
  /** The open card as its ID, `?card=JJK-12` (RIZ-105, ADR 0007). A bare number still works. */
  card: z
    .union([z.string().max(20), z.number()])
    .transform((value) => String(value).trim().toUpperCase())
    .optional()
    .catch(undefined),
  q: z.string().max(200).optional().catch(undefined),
  /** Label ids; a card matches when it has any of them (RIZ-107). */
  label: list(z.string().min(1).max(64)),
  /** Priorities; a card matches when it has any of them (RIZ-107). */
  priority: list(cardPrioritySchema),
  /** "card" opens "Tambah card" in the first column once (older palette links, RIZ-96). */
  new: z.literal("card").optional().catch(undefined),
});
export type BoardSearch = z.infer<typeof boardSearchSchema>;

/**
 * The card number the `card` param points to on this project's board, or null when it names
 * another project or is not a card ID at all (the panel then says "not found").
 */
export function cardNumberFromParam(value: string, projectKey: string): number | null {
  if (/^[1-9][0-9]{0,8}$/.test(value)) return Number(value);
  const ref = parseCardRef(value);
  return ref !== null && ref.projectKey === projectKey ? ref.number : null;
}
