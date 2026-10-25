/**
 * Generates a unique folder name following Windows-style copy naming:
 * - If "name" doesn't exist: "name"
 * - 1st duplicate / copy: "name - copy"
 * - Subsequent duplicates: "name - copy 2", "name - copy 3", etc.
 *
 * If the input already has a "- copy" or "- copy N" suffix, it strips it to find
 * the base name so you don't end up with "name - copy - copy".
 */
export function getUniqueFolderName(desiredName: string, existingNames: Iterable<string>): string {
  const existingSet = new Set(
    Array.from(existingNames)
      .map((n) => n?.trim().toLowerCase())
      .filter(Boolean),
  );

  const trimmed = desiredName.trim() || "Nouveau dossier";

  // If the desired name is not taken, use it directly
  if (!existingSet.has(trimmed.toLowerCase())) {
    return trimmed;
  }

  // Extract base name if it already ends in "- copy", "- copy N", or "- copy (N)"
  const copyMatch = trimmed.match(/^(.*?)(?:\s*-\s*cop(?:y|ie)(?:\s*\(?\d+\)?)?)$/i);
  const base = copyMatch?.[1]?.trim() ? copyMatch[1].trim() : trimmed;

  // First candidate: "<base> - copy"
  const firstCopy = `${base} - copy`;
  if (!existingSet.has(firstCopy.toLowerCase())) {
    return firstCopy;
  }

  // Subsequent candidates: "<base> - copy 2", "<base> - copy 3", ...
  let counter = 2;
  while (
    existingSet.has(`${base} - copy ${counter}`.toLowerCase()) ||
    existingSet.has(`${base} - copy (${counter})`.toLowerCase())
  ) {
    counter++;
  }

  return `${base} - copy ${counter}`;
}
