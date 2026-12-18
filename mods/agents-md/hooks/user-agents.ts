import type { EngineInterface, FsAncestor, InstructionFile } from 'claude-code'

import Files from './files'
import Frames from './frames'

const isUser = (file: InstructionFile): boolean => file.kind === 'user'

export async function configDirOf(
  $: EngineInterface,
): Promise<string | undefined> {
  const configured = await $.env.get('CLAUDE_CONFIG_DIR')
  const base =
    configured || (await $.env.get('HOME')) || (await $.env.get('USERPROFILE'))
  if (!base) return undefined

  const dir = Frames.normalSpellingOf(base)
  // A relative setting must never turn a project file into user instructions.
  if (!/^(?:[a-z]:)?\//i.test(dir)) return undefined
  return configured ? dir : dir.replace(/\/$/, '') + '/.claude'
}

export function outsideConfig(
  files: readonly FsAncestor[],
  dir: string | undefined,
  name: string,
) {
  if (!dir) return files
  return files.filter(
    entry =>
      Frames.normalSpellingOf(entry.parts[0]?.path ?? '') !== dir + '/' + name,
  )
}

/** Load user instructions independently of project fallback. */
export async function withUserAgents(
  $: EngineInterface,
  handed: readonly InstructionFile[],
  dir: string,
  isFallback: boolean,
) {
  const path = dir + '/AGENTS.md'
  const hasClaude = handed.some(
    file =>
      isUser(file) && !file.parent && Frames.isFileAt(file, dir + '/CLAUDE.md'),
  )
  if (isFallback && hasClaude) return handed

  // Restrict the engine's instruction walk to the config directory.
  const below = dir
    .slice(0, dir.lastIndexOf('/') + 1)
    .replace(/([^:])\/$/, '$1')
  const entries = await $.fs
    .ancestors({ names: ['AGENTS.md'], of: path, below })
    .catch(() => [])
  const candidates = Files.filesOf(
    entries.filter(
      entry => Frames.normalSpellingOf(entry.parts[0]?.path ?? '') === path,
    ),
    'user',
  )
  const added = Files.unseenFiles(candidates, handed, isUser)
  if (!added.length) return handed

  const files = [...handed]
  const index = files.findIndex(
    file => Files.isProjectOwn(file) || file.kind === 'memory',
  )
  files.splice(index < 0 ? files.length : index, 0, ...added)
  return files
}
