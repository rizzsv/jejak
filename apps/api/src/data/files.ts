/**
 * R2 object keys. Every key starts with the owner's id so isolation is visible in the key itself
 * and a listing can be scoped with a prefix: `u/{userId}/p/{projectId}/{fileId}.{ext}` (RIZ-66).
 * The bucket is private; objects are only ever read through the Worker after an ownership check.
 */
const ID_PATTERN = /^[0-9A-Za-z_-]{1,64}$/;
const EXT_PATTERN = /^[a-z0-9]{1,8}$/;

export interface FileKeyParts {
  userId: string;
  projectId: string;
  fileId: string;
  ext: string;
}

export function fileKey({ userId, projectId, fileId, ext }: FileKeyParts): string {
  for (const [name, value] of Object.entries({ userId, projectId, fileId })) {
    if (!ID_PATTERN.test(value)) throw new Error(`Invalid ${name} for an R2 key.`);
  }
  const extension = ext.toLowerCase();
  if (!EXT_PATTERN.test(extension)) throw new Error("Invalid file extension for an R2 key.");
  return `u/${userId}/p/${projectId}/${fileId}.${extension}`;
}

/** Prefix that matches every object of one project, for project deletion (RIZ-92). */
export function projectFilePrefix(userId: string, projectId: string): string {
  if (!ID_PATTERN.test(projectId)) throw new Error("Invalid projectId for an R2 key.");
  return `${userFilePrefix(userId)}p/${projectId}/`;
}

/** Prefix that matches every object of one user, for listing or account deletion. */
export function userFilePrefix(userId: string): string {
  if (!ID_PATTERN.test(userId)) throw new Error("Invalid userId for an R2 key.");
  return `u/${userId}/`;
}
