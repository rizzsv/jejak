/**
 * Local seed: `pnpm db:seed --email you@example.com [--name "Nama Kamu"]`
 *
 * Deletes the user with that email (cascading to all their data), then recreates the user with
 * three projects, boards, labels, checklists, documents and progress commits. Sign in with a
 * magic link for the same email to see the data. Writes go to the same local D1 that
 * `wrangler dev` in apps/api uses, through Drizzle (parameterized queries only).
 */
import path from "node:path";
import { parseArgs } from "node:util";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { getPlatformProxy } from "wrangler";
import { createId } from "../src/id";
import * as schema from "../src/schema";
import { DEFAULT_COLUMNS, SEED_PROJECTS } from "./seed-data";

const DAY_MS = 24 * 60 * 60 * 1000;
const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** First keys of a base62 fractional index ("a0", "a1", …), valid for up to 62 items. */
function positionKey(index: number): string {
  const digit = BASE62[index];
  if (digit === undefined) throw new Error(`positionKey supports at most 62 items, got ${index}`);
  return `a${digit}`;
}

function isoDateInDays(days: number, now: number): string {
  return new Date(now + days * DAY_MS).toISOString().slice(0, 10);
}

function readArgs() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" } },
  });
  const email = values.email?.trim().toLowerCase();
  if (email === undefined || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Pass the email you will sign in with: pnpm db:seed --email "you@example.com"');
  }
  return { email, name: values.name?.trim() || (email.split("@")[0] ?? email) };
}

async function seed(db: ReturnType<typeof drizzle<typeof schema>>, email: string, name: string) {
  const now = Date.now();
  await db.delete(schema.user).where(eq(schema.user.email, email));

  const userId = createId();
  await db.insert(schema.user).values({ id: userId, name, email, emailVerified: false });

  let totals = { projects: 0, cards: 0, documents: 0, commits: 0 };

  for (const seedProject of SEED_PROJECTS) {
    const lastCommitDaysAgo = Math.min(...seedProject.commits.map((commit) => commit.daysAgo));
    const projectId = createId(now - 90 * DAY_MS + totals.projects);
    await db.insert(schema.project).values({
      id: projectId,
      userId,
      key: seedProject.key,
      name: seedProject.name,
      description: seedProject.description,
      color: seedProject.color,
      status: seedProject.status,
      cardSeq: seedProject.cards.length,
      lastCommitAt: new Date(now - lastCommitDaysAgo * DAY_MS),
    });

    const columnIds = DEFAULT_COLUMNS.map(() => createId());
    await db.insert(schema.boardColumn).values(
      DEFAULT_COLUMNS.map((columnName, index) => ({
        id: columnIds[index] ?? createId(),
        projectId,
        name: columnName,
        position: positionKey(index),
      })),
    );

    const labelIds = new Map<string, string>();
    for (const [labelName, color] of seedProject.labels) {
      const id = createId();
      labelIds.set(labelName, id);
      await db.insert(schema.label).values({ id, projectId, name: labelName, color });
    }

    const cardIds: string[] = [];
    const positionInColumn = new Map<number, number>();
    for (const [index, seedCard] of seedProject.cards.entries()) {
      const id = createId();
      cardIds.push(id);
      const position = positionInColumn.get(seedCard.column) ?? 0;
      positionInColumn.set(seedCard.column, position + 1);
      await db.insert(schema.card).values({
        id,
        projectId,
        columnId: columnIds[seedCard.column] ?? null,
        number: index + 1,
        title: seedCard.title,
        description: seedCard.description ?? null,
        priority: seedCard.priority,
        dueDate: seedCard.dueInDays === undefined ? null : isoDateInDays(seedCard.dueInDays, now),
        position: positionKey(position),
      });
      for (const labelName of seedCard.labels) {
        const labelId = labelIds.get(labelName);
        if (labelId === undefined)
          throw new Error(`Unknown label ${labelName} in ${seedProject.key}`);
        await db.insert(schema.cardLabel).values({ cardId: id, labelId });
      }
      for (const [itemIndex, [text, done]] of (seedCard.checklist ?? []).entries()) {
        await db
          .insert(schema.checklistItem)
          .values({ cardId: id, text, done, position: positionKey(itemIndex) });
      }
    }

    for (const seedDocument of seedProject.documents) {
      const documentId = createId();
      await db.insert(schema.document).values({
        id: documentId,
        projectId,
        type: seedDocument.type,
        format: seedDocument.format,
        title: seedDocument.title,
        content: seedDocument.content,
      });
      if (seedDocument.previousContent !== undefined) {
        await db.insert(schema.documentVersion).values({
          documentId,
          authorId: userId,
          format: seedDocument.format,
          content: seedDocument.previousContent,
          createdAt: new Date(now - 5 * DAY_MS),
        });
      }
      for (const cardIndex of seedDocument.linkedCards) {
        const cardId = cardIds[cardIndex];
        if (cardId === undefined) throw new Error(`Unknown card index ${cardIndex}`);
        await db.insert(schema.cardDocument).values({ cardId, documentId });
      }
    }

    for (const seedCommit of seedProject.commits) {
      await db.insert(schema.progressCommit).values({
        projectId,
        cardId: seedCommit.card === undefined ? null : (cardIds[seedCommit.card] ?? null),
        done: seedCommit.done,
        lastPosition: seedCommit.lastPosition,
        nextStep: seedCommit.nextStep,
        blocker: seedCommit.blocker ?? null,
        createdAt: new Date(now - seedCommit.daysAgo * DAY_MS),
      });
    }

    totals = {
      projects: totals.projects + 1,
      cards: totals.cards + seedProject.cards.length,
      documents: totals.documents + seedProject.documents.length,
      commits: totals.commits + seedProject.commits.length,
    };
  }
  return totals;
}

const { email, name } = readArgs();
const apiDir = path.resolve(import.meta.dirname, "../../../apps/api");
const proxy = await getPlatformProxy<{ DB: Parameters<typeof drizzle>[0] }>({
  configPath: path.join(apiDir, "wrangler.jsonc"),
  persist: { path: path.join(apiDir, ".wrangler/state/v3") },
  envFiles: [],
  remoteBindings: false,
});

try {
  const totals = await seed(drizzle(proxy.env.DB, { schema }), email, name);
  console.info(
    `Seeded ${email}: ${totals.projects} projects, ${totals.cards} cards, ${totals.documents} documents, ${totals.commits} progress commits.`,
  );
} finally {
  await proxy.dispose();
}
