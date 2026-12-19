import type { On } from 'claude-code'
import { describe, expect, test, tier } from 'claude-code/testing'

tier('user')

const call = { tool: 'Bash', command: 'git -C wt fetch' } as const
const standard = {
  stdout: 'HEAD -> FETCH_HEAD',
  stderr: '',
  interrupted: false,
}
const metadata = '/work/.bare/worktrees/wt/FETCH_HEAD'
const source = '/work/sample.txt'

function diffOf(...paths: string[]) {
  return {
    files: paths.map(filePath => ({
      filePath,
      hunks: [
        {
          oldStart: 0,
          oldLines: 0,
          newStart: 1,
          newLines: 1,
          lines: ['+real edit'],
        },
      ],
    })),
    moreFiles: 0,
    changedFiles: paths,
  }
}

function setup(
  on: On,
  diff: unknown,
  pointer: string | null = 'gitdir: ./.bare\n',
  withObjects = true,
) {
  const calls: string[] = []
  const result = { ...standard, bashEditDiff: diff }
  on('tool.call', { tool: 'Bash' }, () => {
    calls.push('Bash')
    return { result }
  })
  on('session.root', () => ({ value: '/work' }))
  on('fs.stat', ($, e) => {
    const file =
      (e.path === '/work/.git' && pointer !== null) || e.path.endsWith('/HEAD')
    if (!withObjects && e.path.endsWith('/objects'))
      return { deny: 'not available' }
    return {
      value: {
        kind: file ? 'file' : 'dir',
        isLink: false,
        size: 18,
        mtimeMs: 1,
        realPath: e.path,
      },
    }
  })
  on('fs.read', ($, e) => {
    expect(e.path).toBe('/work/.git')
    return { value: pointer ?? '' }
  })
  return { calls, result }
}

describe('register', () => {
  test('a fetch keeps its own output but no Git housekeeping diff', async ($, on) => {
    const { calls } = setup(on, {
      ...diffOf(metadata),
      createdFiles: [metadata],
    })
    const answer = await $.tool.call(call)
    expect(answer.result).toEqual(standard)
    expect(calls).toEqual(['Bash'])
  })

  test('a mixed result keeps the real hunk and aligns paths and counts', async ($, on) => {
    const sibling = '/work/.bare-copy/HEAD'
    const stats = { added: 1, removed: 0 }
    setup(on, {
      ...diffOf(metadata, source, sibling),
      createdFiles: [metadata, source],
      deletedFiles: [sibling],
      changedLines: [{ added: 52, removed: 0 }, stats, null],
      shared: true,
    })
    expect((await $.tool.call(call)).result).toEqual({
      ...standard,
      bashEditDiff: {
        ...diffOf(source, sibling),
        createdFiles: [source],
        deletedFiles: [sibling],
        changedLines: [stats, null],
        shared: true,
      },
    })
  })

  for (const pointer of [
    'gitdir: storage/repo.git\n',
    'gitdir: /work/storage/repo.git\r\n',
  ]) {
    test('uses the actual target ' + pointer.trim(), async ($, on) => {
      setup(
        on,
        diffOf('/work/storage/repo.git/objects/pack/index', metadata),
        pointer,
      )
      expect((await $.tool.call(call)).result).toEqual({
        ...standard,
        bashEditDiff: diffOf(metadata),
      })
    })
  }

  test('removes a known omitted metadata path and keeps unknown ones in the count', async ($, on) => {
    setup(on, {
      ...diffOf(source),
      changedFiles: [source, metadata],
      moreFiles: 3,
      changedLines: [null, { added: 1, removed: 0 }],
    })
    expect((await $.tool.call(call)).result).toEqual({
      ...standard,
      bashEditDiff: { ...diffOf(source), moreFiles: 2, changedLines: [null] },
    })
  })

  test('keeps the count of unlisted files when the last visible hunk is removed', async ($, on) => {
    setup(on, { ...diffOf(metadata), moreFiles: 2 })
    expect((await $.tool.call(call)).result).toEqual({
      ...standard,
      bashEditDiff: { ...diffOf(), moreFiles: 2 },
    })
  })

  test('filters the preview when the host omits path lists', async ($, on) => {
    setup(on, { files: diffOf(metadata).files, moreFiles: 0 })
    expect((await $.tool.call(call)).result).toEqual(standard)
  })

  for (const [what, pointer] of [
    ['an ordinary .git directory', null],
    ['a missing gitdir prefix', './.bare'],
    ['a pointer outside the root', 'gitdir: /work-neighbor/.bare'],
    ['a traversal', 'gitdir: ../work/.bare'],
    ['a pointer to the workspace', 'gitdir: ./'],
    ['a multiline pointer', 'gitdir: ./.bare\nextra'],
  ] as const) {
    test('keeps .bare files for ' + what, async ($, on) => {
      const { result } = setup(on, diffOf(metadata), pointer)
      expect((await $.tool.call(call)).result).toEqual(result)
    })
  }

  test('keeps the diff if the target cannot be verified', async ($, on) => {
    const { result } = setup(on, diffOf(metadata), 'gitdir: .bare', false)
    expect((await $.tool.call(call)).result).toEqual(result)
  })

  test('keeps a non-Git edit in the same checkout', async ($, on) => {
    const { result } = setup(
      on,
      diffOf(source, '/work/.bare/../sample.txt', '/work/.barely/x'),
    )
    expect((await $.tool.call(call)).result).toEqual(result)
  })

  test('does not guess how to align mismatched path and line lists', async ($, on) => {
    const { result } = setup(on, {
      ...diffOf(metadata, source),
      changedLines: [null],
    })
    expect((await $.tool.call(call)).result).toEqual(result)
  })

  test('leaves commands without diff data alone', async ($, on) => {
    on('tool.call', () => ({ result: standard }))
    expect((await $.tool.call(call)).result).toEqual(standard)
  })

  test('does not retry a denied command', async ($, on) => {
    let attempts = 0
    on('tool.call', () => {
      attempts++
      return { deny: 'denied' }
    })
    expect((await $.tool.call(call)).deny).toBe('denied')
    expect(attempts).toBe(1)
  })

  test('a truncated list can omit one preview entry and include another Git file', async ($, on) => {
    setup(on, {
      ...diffOf(metadata, source),
      changedFiles: [source, '/work/.bare/logs/HEAD'],
      moreFiles: 1,
    })
    expect((await $.tool.call(call)).result).toEqual({
      ...standard,
      bashEditDiff: diffOf(source),
    })
  })

  test('a symlinked target cannot filter the directory it points at', async ($, on) => {
    const result = { ...standard, bashEditDiff: diffOf(metadata) }
    on('tool.call', () => ({ result }))
    on('session.root', () => ({ value: '/work' }))
    on('fs.read', () => ({ value: 'gitdir: ./.bare' }))
    on('fs.stat', ($, e) => ({
      value: {
        kind:
          e.path.endsWith('/.git') || e.path.endsWith('/HEAD') ? 'file' : 'dir',
        size: 16,
        isLink: e.path.endsWith('/.bare'),
        mtimeMs: 1,
        realPath: '/work/other',
      },
    }))
    expect((await $.tool.call(call)).result).toEqual(result)
  })
})
