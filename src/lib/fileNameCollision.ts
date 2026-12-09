export interface NoteFileRef {
  id: string;
  folderPath?: string;
  fileName?: string;
}

export function splitFileName(fileName: string): { base: string; ext: string } {
  const dotIndex = fileName.lastIndexOf(".");
  if (dotIndex > 0) {
    return {
      base: fileName.slice(0, dotIndex),
      ext: fileName.slice(dotIndex),
    };
  }
  return { base: fileName, ext: "" };
}

export function getExistingFileNamesInFolder(
  targetFolderPath: string,
  currentNotes: NoteFileRef[],
  excludeNoteId?: string
): Set<string> {
  const normalizedTarget = targetFolderPath || "";
  const names = new Set<string>();
  for (const note of currentNotes) {
    if (excludeNoteId && note.id === excludeNoteId) continue;
    if ((note.folderPath || "") === normalizedTarget && note.fileName) {
      names.add(note.fileName.toLowerCase());
    }
  }
  return names;
}

export function hasFileNameCollision(
  targetFolderPath: string,
  desiredFileName: string,
  currentNotes: NoteFileRef[],
  excludeNoteId?: string
): boolean {
  const trimmed = desiredFileName.trim();
  if (!trimmed) return false;
  const existing = getExistingFileNamesInFolder(targetFolderPath, currentNotes, excludeNoteId);
  return existing.has(trimmed.toLowerCase());
}

export function hasFolderNameCollision(
  parentFolderPath: string,
  desiredFolderName: string,
  existingFolderPaths: string[],
  excludeFolderPath?: string
): boolean {
  const trimmed = desiredFolderName.trim();
  if (!trimmed) return false;
  const normalizedTarget = parentFolderPath ? `${parentFolderPath}/${trimmed}` : trimmed;
  const targetLower = normalizedTarget.toLowerCase();
  const excludeLower = excludeFolderPath?.toLowerCase();
  for (const folderPath of existingFolderPaths) {
    const folderLower = folderPath.toLowerCase();
    if (excludeLower && folderLower === excludeLower) continue;
    if (folderLower === targetLower) return true;
  }
  return false;
}

export function resolveUniqueFileNameInSet(
  desiredFileName: string,
  existingNamesLower: Set<string>
): string {
  if (!existingNamesLower.has(desiredFileName.toLowerCase())) {
    return desiredFileName;
  }
  const { base, ext } = splitFileName(desiredFileName);
  let index = 1;
  while (true) {
    const candidate = `${base}-${index}${ext}`;
    if (!existingNamesLower.has(candidate.toLowerCase())) {
      return candidate;
    }
    index += 1;
  }
}

export async function resolveUniqueFileNameAsync(
  desiredFileName: string,
  exists: (candidate: string) => Promise<boolean> | boolean
): Promise<string> {
  if (!(await exists(desiredFileName))) {
    return desiredFileName;
  }
  const { base, ext } = splitFileName(desiredFileName);
  let index = 1;
  while (true) {
    const candidate = `${base}-${index}${ext}`;
    if (!(await exists(candidate))) {
      return candidate;
    }
    index += 1;
  }
}

export async function resolveUniqueFolderNameAsync(
  desiredFolderName: string,
  exists: (candidate: string) => Promise<boolean> | boolean
): Promise<string> {
  if (!(await exists(desiredFolderName))) {
    return desiredFolderName;
  }
  let index = 1;
  while (true) {
    const candidate = `${desiredFolderName}-${index}`;
    if (!(await exists(candidate))) {
      return candidate;
    }
    index += 1;
  }
}

/**
 * Returns true when `currentFileName` is already an auto-numbered collision variant
 * of `desiredFileName` (e.g. `Meeting-1.md` or `Meeting-copy.md` for `Meeting.md`).
 * Used by H1 auto-rename in Editor so typing in the body does not re-trigger renames.
 */
export function isNumberedCollisionVariant(
  currentFileName: string,
  desiredFileName: string
): boolean {
  const current = splitFileName(currentFileName);
  const desired = splitFileName(desiredFileName);
  if (current.ext.toLowerCase() !== desired.ext.toLowerCase()) {
    return false;
  }
  const currentBaseLower = current.base.toLowerCase();
  const desiredBaseLower = desired.base.toLowerCase();
  if (!desiredBaseLower || !currentBaseLower.startsWith(`${desiredBaseLower}-`)) {
    return false;
  }
  const suffix = currentBaseLower.slice(desiredBaseLower.length + 1);
  return /^\d+$/.test(suffix) || /^copy(-\d+)?$/.test(suffix);
}
