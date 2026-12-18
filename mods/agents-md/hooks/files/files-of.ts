import type { FsAncestor, InstructionFile } from 'claude-code'

/**
 * The found AGENTS.md files as instruction files, one per file and
 * per file it `@`-imported, in walk and load order.
 *
 * An import names the file that brought it as its parent.
 *
 * @param found what `$.fs.ancestors` found, root first
 * @param kind the scope of the files and their imports
 * @returns the instruction files
 */
export const filesOf = (
  found: readonly FsAncestor[],
  kind: 'project' | 'user' = 'project',
): InstructionFile[] =>
  found.flatMap(entry =>
    entry.parts.map((part, index) => ({
      path: part.path,
      kind,
      content: part.content,
      ...(index > 0 && { parent: entry.parts[0]?.path ?? part.path }),
    })),
  )
