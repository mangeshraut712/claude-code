import type { EngineInterface, On } from 'claude-code'

// The public Bash result carries absolute paths in its preview and in the
// parallel changedFiles / changedLines lists, which can outlive the preview.
type EditDiff = {
  files: { filePath: string }[]
  moreFiles: number
  changedFiles?: string[]
  changedLines?: unknown[]
  createdFiles?: string[]
  deletedFiles?: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isDiff(value: unknown): value is EditDiff {
  return (
    isRecord(value) &&
    !value.skipped &&
    !value.unavailable &&
    Array.isArray(value.files) &&
    value.files.every(
      file => isRecord(file) && typeof file.filePath === 'string',
    ) &&
    typeof value.moreFiles === 'number' &&
    Number.isInteger(value.moreFiles) &&
    value.moreFiles >= 0 &&
    [value.changedFiles, value.createdFiles, value.deletedFiles].every(
      paths =>
        paths === undefined ||
        (Array.isArray(paths) && paths.every(path => typeof path === 'string')),
    ) &&
    (value.changedLines === undefined ||
      (Array.isArray(value.changedLines) &&
        Array.isArray(value.changedFiles) &&
        value.changedLines.length === value.changedFiles.length))
  )
}

// Only an in-tree Git directory can appear in the session's own edit diff.
// A directory named ".bare" alone is not evidence that it belongs to Git.
async function gitDirectory($: EngineInterface): Promise<string | undefined> {
  const root = await $.session.root()
  const pointer = root + '/.git'
  const info = await $.fs.stat(pointer)
  if (info.kind !== 'file' || info.isLink || info.size > 4096) return
  const text = await $.fs.read(pointer, { length: 4097 })
  if (text.length > 4096) return
  const target = /^gitdir: ([^\r\n\0]+)\r?\n?$/.exec(text)?.[1]
  if (!target) return
  const path = target.startsWith('/') ? target : root + '/' + target
  const dir = path.replace(/\/(?:\.\/)+/g, '/').replace(/\/+$/, '')
  if (!dir.startsWith(root + '/') || dir.split('/').includes('..')) return

  const stat = await $.fs.stat(dir, { resolve: true })
  if (stat.kind !== 'dir' || stat.realPath !== dir) return
  const head = await $.fs.stat(dir + '/HEAD')
  const objects = await $.fs.stat(dir + '/objects')
  const refs = await $.fs.stat(dir + '/refs')
  if (head.kind === 'file' && objects.kind === 'dir' && refs.kind === 'dir')
    return dir
}

function withoutMetadata<T extends EditDiff>(
  diff: T,
  dir: string,
): T | undefined {
  const keep = (path: string) =>
    !path.startsWith(dir + '/') || path.split('/').includes('..')
  const files = diff.files.filter(file => keep(file.filePath))
  const changedFiles = diff.changedFiles?.filter(keep)
  if (
    files.length === diff.files.length &&
    changedFiles?.length === diff.changedFiles?.length
  )
    return diff

  // Only subtract known Git paths outside the preview. A truncated path
  // list can omit a displayed file, so the counts alone are insufficient.
  let moreFiles = diff.moreFiles
  if (moreFiles && diff.changedFiles) {
    const preview = new Set(diff.files.map(file => file.filePath))
    for (const path of diff.changedFiles) {
      if (!keep(path) && !preview.has(path)) moreFiles--
      if (!moreFiles) break
    }
  }
  if (!files.length && !moreFiles && !changedFiles?.length) return
  const filtered = { ...diff, files, moreFiles }
  if (changedFiles) filtered.changedFiles = changedFiles
  if (diff.changedLines && diff.changedFiles) {
    const paths = diff.changedFiles
    filtered.changedLines = diff.changedLines.filter((_, i) => keep(paths[i]!))
  }
  if (diff.createdFiles) filtered.createdFiles = diff.createdFiles.filter(keep)
  if (diff.deletedFiles) filtered.deletedFiles = diff.deletedFiles.filter(keep)
  return filtered
}

export function register(on: On): void {
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const answer = await next(e)
    if (answer.isError || !isRecord(answer.result)) return answer
    const diff = answer.result.bashEditDiff
    if (!isDiff(diff) || (!diff.files.length && !diff.changedFiles?.length))
      return answer
    const dir = await gitDirectory($).catch(() => undefined)
    if (!dir) return answer
    const filtered = withoutMetadata(diff, dir)
    if (filtered === diff) return answer
    const result = { ...answer.result }
    if (filtered) result.bashEditDiff = filtered
    else delete result.bashEditDiff
    return { result, context: answer.context }
  })
}
