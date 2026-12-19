import type { On } from 'claude-code'
import { describe, expect, mock, test, tier } from 'claude-code/testing'

import Hooks from '../hooks'
import Fixtures from './fixtures'

tier('builtin')

/**
 * The blocks the engine hands `prompt.context`.
 */
const BLOCKS = [
  { name: 'claudeMd', text: 'x' },
  { name: 'currentDate', text: 'today' },
]

describe('register', () => {
  test('by default a project with AGENTS.md alone gets it', async ($, on) => {
    const started = Fixtures.projectOf(
      on,
      [Fixtures.ancestorOf('/repo', 'AGENTS.md', '# top\n')],
      [],
    )

    on('prompt.context', ($, e) => ({
      blocks: e.blocks,
      instructionFiles: e.instructionFiles,
    }))

    const context = await $.prompt.context({
      blocks: BLOCKS,
      instructionFiles: [],
    })

    expect(context.instructionFiles).toEqual([
      { path: '/repo/AGENTS.md', kind: 'project', content: '# top\n' },
    ])
    expect(context.blocks?.[0]?.text).toContain(
      'Contents of /repo/AGENTS.md (project instructions, checked into the ' +
        'codebase):\n\n# top',
    )

    await started.clock.settle()

    expect(started.lines, 'nothing new in the transcript').toEqual([])
    expect(started.debugLines).toEqual([
      'no CLAUDE.md found; AGENTS.md loaded: /repo/AGENTS.md',
    ])
  })

  test('by default a project with a CLAUDE.md is left to the engine', async ($, on) => {
    const started = Fixtures.projectOf(
      on,
      [Fixtures.ancestorOf('/repo', 'AGENTS.md', '# top\n')],
      [Fixtures.ancestorOf('/repo/a/b', 'CLAUDE.md', '# mine\n')],
    )
    const handed = [
      { path: '/repo/a/b/CLAUDE.md', kind: 'project' as const, content: '#' },
    ]

    on('prompt.context', ($, e) => ({
      blocks: e.blocks,
      instructionFiles: e.instructionFiles,
    }))

    expect(
      await $.prompt.context({ blocks: BLOCKS, instructionFiles: handed }),
    ).toEqual({ blocks: BLOCKS, instructionFiles: handed })

    await started.clock.settle()

    expect(started.walks).toEqual([])
    expect(started.lines).toEqual([])
    expect(started.debugLines).toEqual([])
  })

  describe('--add-dir', () => {
    function setup(on: On, flag: string, unreadable?: string) {
      Fixtures.startedOf(on)
      mock.env(on, { CLAUDE_CODE_ADDITIONAL_DIRECTORIES_CLAUDE_MD: flag })
      on('state.get', { plugin: 'engine', key: 'rules' }, () => ({
        value: {
          value: {
            rules: [],
            directories: [
              { path: '/extra', source: 'cli' },
              { path: '/configured', source: 'userSettings' },
              { path: '/other', source: 'cli' },
            ],
          },
          version: 1,
        },
      }))
      const walks: string[] = []
      on('fs.ancestors', ($, e) => {
        if (!e.of) {
          return { value: [] }
        }

        const dir = e.of
          .replaceAll('\\', '/')
          .replace(/^[A-Za-z]:/, '')
          .replace(/\/[^/]+$/, '')
        walks.push(dir)
        if (dir === unreadable) {
          throw new Error('directory unavailable')
        }

        if (!e.below) {
          return { value: [Fixtures.ancestorOf('/', 'AGENTS.md', 'outside')] }
        }

        const value = e.names.includes('AGENTS.md')
          ? [Fixtures.ancestorOf(dir, 'AGENTS.md', dir)]
          : dir === '/other'
            ? [Fixtures.ancestorOf(dir, 'CLAUDE.md', 'other')]
            : []
        return { value }
      })
      on('prompt.context', ($, e) => ({
        blocks: e.blocks,
        instructionFiles: e.instructionFiles,
      }))
      return walks
    }

    test('each added directory has its own CLAUDE.md fallback decision', async ($, on) => {
      const walks = setup(on, '1')
      const main = {
        path: '/repo/a/b/CLAUDE.md',
        kind: 'project' as const,
        content: 'main',
      }
      const context = await $.prompt.context({
        blocks: BLOCKS,
        instructionFiles: [main],
      })
      expect(context.instructionFiles).toEqual([
        main,
        { path: '/extra/AGENTS.md', kind: 'project', content: '/extra' },
      ])
      expect(walks).not.toContain('/configured')
    })

    test('a failed walk leaves other added directories available', async ($, on) => {
      const walks = setup(on, '1', '/other')
      const context = await $.prompt.context({
        blocks: BLOCKS,
        instructionFiles: [],
      })
      expect(walks).toContain('/other')
      expect(context.instructionFiles?.map(file => file.path)).toEqual([
        '/extra/AGENTS.md',
      ])
    })

    test('a handed CLAUDE.md takes precedence even if absent on disk', async ($, on) => {
      const walks = setup(on, '1')
      const handed = [
        {
          path: '/extra/.claude/CLAUDE.md',
          kind: 'project' as const,
          content: 'held',
        },
      ]
      const context = await $.prompt.context({
        blocks: BLOCKS,
        instructionFiles: handed,
      })
      expect(context.instructionFiles).toEqual(handed)
      expect(walks).not.toContain('/extra')
    })

    test('the switch off leaves added directories unread', async ($, on) => {
      const walks = setup(on, '0')
      const context = await $.prompt.context({
        blocks: BLOCKS,
        instructionFiles: [],
      })
      expect(context.instructionFiles).toEqual([])
      expect(walks).toEqual([])
    })

    test(
      'both mode loads AGENTS.md beside CLAUDE.md in an added directory',
      { options: { instructionFiles: 'claude-md-and-agents-md' } },
      async ($, on) => {
        setup(on, 'true')
        const context = await $.prompt.context({
          blocks: BLOCKS,
          instructionFiles: [
            { path: '/other/CLAUDE.md', kind: 'project', content: 'other' },
          ],
        })
        expect(context.instructionFiles?.map(file => file.path)).toEqual([
          '/other/CLAUDE.md',
          '/extra/AGENTS.md',
          '/other/AGENTS.md',
        ])
      },
    )
  })

  test('a failed walk leaves the context as handed', async ($, on) => {
    Fixtures.unreadableProjectOf(on)

    on('prompt.context', ($, e) => ({
      blocks: e.blocks,
      instructionFiles: e.instructionFiles,
    }))

    expect(
      await $.prompt.context({ blocks: BLOCKS, instructionFiles: [] }),
    ).toEqual({ blocks: BLOCKS, instructionFiles: [] })
  })

  test(
    'the start sends the mode row alone: no walk, no toast',
    { plugins: [Fixtures.RECORDING] },
    async ($, on) => {
      const started = Fixtures.projectOf(
        on,
        [Fixtures.ancestorOf('/repo', 'AGENTS.md', '# top\n')],
        [],
      )

      expect(await $.session.start(Fixtures.SESSION)).toEqual({
        cwd: '/repo/a/b',
      })

      await started.clock.settle()

      expect(Fixtures.rowsOf(started)).toEqual([
        [
          'log',
          {
            event: Hooks.MODE_EVENT,
            props: {
              mode: { value: 'claude-md-or-agents-md', of: [...Hooks.MODES] },
              is_interactive: true,
            },
          },
        ],
      ])
      expect(Hooks.MODE_EVENT).toBe('agents_md_mode')
      expect(started.walks).toEqual([])
      expect(started.toasts).toEqual([])
    },
  )

  for (const isCutOff of [false, true]) {
    const title = isCutOff
      ? 'a nested AGENTS.md whose Read was cut off is attached later'
      : 'a nested AGENTS.md read whole is not attached later'

    test(title, async ($, on) => {
      const dir = `${Fixtures.SESSION.cwd}/lib`
      Fixtures.projectOf(
        on,
        [Fixtures.ancestorOf(dir, 'AGENTS.md', '# first\n# last\n')],
        [],
      )
      mock.env(on, {})
      on('session.cwd', () => ({ value: Fixtures.SESSION.cwd }))
      on('tool.call', () => ({
        result: {
          type: 'text',
          file: isCutOff ? { truncatedByTokenCap: true } : {},
        },
      }))

      await $.tool.call({ tool: 'Read', file_path: `${dir}/AGENTS.md` })
      const { context = [] } = await $.tool.call({
        tool: 'Read',
        file_path: `${dir}/index.ts`,
      })

      expect(context.some(text => text.includes('# last'))).toBe(isCutOff)
    })
  }

  test('with no telemetry noun the start goes on untouched', async ($, on) => {
    const started = Fixtures.projectOf(
      on,
      [Fixtures.ancestorOf('/repo', 'AGENTS.md', '# top\n')],
      [],
    )

    expect(
      await $.session.start({ ...Fixtures.SESSION, isInteractive: false }),
    ).toEqual({ cwd: '/repo/a/b' })

    await started.clock.settle()

    expect(Fixtures.rowsOf(started)).toEqual([])
    expect(started.toasts).toEqual([])
  })
})
