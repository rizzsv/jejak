import { relations } from "drizzle-orm";
import { user } from "./auth";
import { boardColumn, card, cardActivity, cardLabel, checklistItem, label } from "./board";
import { cardDocument, document, documentVersion } from "./documents";
import { progressCommit } from "./progress";
import { project } from "./projects";

// Auth relations (user -> sessions/accounts) are generated in auth.ts.

export const projectRelations = relations(project, ({ one, many }) => ({
  owner: one(user, { fields: [project.userId], references: [user.id] }),
  columns: many(boardColumn),
  cards: many(card),
  labels: many(label),
  documents: many(document),
  progressCommits: many(progressCommit),
}));

export const boardColumnRelations = relations(boardColumn, ({ one, many }) => ({
  project: one(project, { fields: [boardColumn.projectId], references: [project.id] }),
  cards: many(card),
}));

export const cardRelations = relations(card, ({ one, many }) => ({
  project: one(project, { fields: [card.projectId], references: [project.id] }),
  column: one(boardColumn, { fields: [card.columnId], references: [boardColumn.id] }),
  labels: many(cardLabel),
  checklistItems: many(checklistItem),
  documents: many(cardDocument),
  progressCommits: many(progressCommit),
  activity: many(cardActivity),
}));

export const cardActivityRelations = relations(cardActivity, ({ one }) => ({
  card: one(card, { fields: [cardActivity.cardId], references: [card.id] }),
}));

export const labelRelations = relations(label, ({ one, many }) => ({
  project: one(project, { fields: [label.projectId], references: [project.id] }),
  cards: many(cardLabel),
}));

export const cardLabelRelations = relations(cardLabel, ({ one }) => ({
  card: one(card, { fields: [cardLabel.cardId], references: [card.id] }),
  label: one(label, { fields: [cardLabel.labelId], references: [label.id] }),
}));

export const checklistItemRelations = relations(checklistItem, ({ one }) => ({
  card: one(card, { fields: [checklistItem.cardId], references: [card.id] }),
}));

export const documentRelations = relations(document, ({ one, many }) => ({
  project: one(project, { fields: [document.projectId], references: [project.id] }),
  versions: many(documentVersion),
  cards: many(cardDocument),
}));

export const documentVersionRelations = relations(documentVersion, ({ one }) => ({
  document: one(document, { fields: [documentVersion.documentId], references: [document.id] }),
  author: one(user, { fields: [documentVersion.authorId], references: [user.id] }),
}));

export const cardDocumentRelations = relations(cardDocument, ({ one }) => ({
  card: one(card, { fields: [cardDocument.cardId], references: [card.id] }),
  document: one(document, { fields: [cardDocument.documentId], references: [document.id] }),
}));

export const progressCommitRelations = relations(progressCommit, ({ one }) => ({
  project: one(project, { fields: [progressCommit.projectId], references: [project.id] }),
  card: one(card, { fields: [progressCommit.cardId], references: [card.id] }),
}));
