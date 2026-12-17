import type { InferSelectModel } from "drizzle-orm";
import type { user } from "./auth";
import type { boardColumn, card, cardActivity, checklistItem, label } from "./board";
import type { document, documentVersion } from "./documents";
import type { progressCommit } from "./progress";
import type { project } from "./projects";

export * from "./auth";
export * from "./board";
export { TAG_COLORS } from "./columns";
export * from "./documents";
export * from "./progress";
export * from "./projects";
export * from "./relations";
export * from "./hints";
export * from "./throttle";
export { createId } from "../id";

export type UserRow = InferSelectModel<typeof user>;
export type ProjectRow = InferSelectModel<typeof project>;
export type BoardColumnRow = InferSelectModel<typeof boardColumn>;
export type CardRow = InferSelectModel<typeof card>;
export type CardActivityRow = InferSelectModel<typeof cardActivity>;
export type LabelRow = InferSelectModel<typeof label>;
export type ChecklistItemRow = InferSelectModel<typeof checklistItem>;
export type DocumentRow = InferSelectModel<typeof document>;
export type DocumentVersionRow = InferSelectModel<typeof documentVersion>;
export type ProgressCommitRow = InferSelectModel<typeof progressCommit>;
