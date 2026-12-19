import { describe, expect, test, tier } from 'claude-code/testing'

import PaneState from '../../hooks/pane-state'
import Views from '../../hooks/views'
import Fixtures from '../fixtures'

tier('builtin')

const patch = ' \tkeep\n-\t\told\n+\t\t\tnew\t'
const header = '@@ -1,2 +1,2 @@\n'
const files = Fixtures.answersOf('1\t1\tapp.ts\0', {
  'app.ts': header + patch + '\n',
})
const narrow = { options: { tabWidth: 2 } }

describe('terminal tab width', () => {
  test('the default keeps the original tabs', async ($, on) => {
    const world = Fixtures.inRepository(on, files)
    await $.session.start(Fixtures.SESSION)
    await $.command.run(Fixtures.DIFF)
    await world.clock.advance(Fixtures.SETTLE_MS)

    expect(Fixtures.textOf(await $.ui.render(Fixtures.PANE))).toContain(
      header + patch,
    )
  })

  test(
    'docked changes leave desktop and Ask untouched',
    narrow,
    async ($, on) => {
      const world = Fixtures.inRepository(on, files)
      on('fs.list', () => ({ value: [] }))
      on('prompt.submit', ($, e) => ({ text: e.text, context: e.context }))
      await $.session.start(Fixtures.SESSION)
      await $.command.run(Fixtures.DIFF)
      await world.clock.advance(Fixtures.SETTLE_MS)

      const dock = await $.ui.render(Fixtures.PANE)
      expect(Fixtures.textOf(dock)).toContain(
        header + patch.replaceAll('\t', '  '),
      )
      const desktop = await $.ui.render({
        ...Fixtures.PANE,
        surface: 'desktop',
      })
      expect(Fixtures.textOf(desktop)).toContain(header + patch)

      await $.ui.press({
        plugin: 'diff',
        surface: 'terminal',
        key: 'ask:app.ts',
      })
      await world.clock.settle()
      const sent = await $.prompt.submit(Fixtures.typedPromptOf('why?'))
      expect(sent.context?.[0]).toContain('@@ -1 +1 @@\n' + patch)
    },
  )

  test(
    'inline draws three tabs as twelve spaces at width four',
    { options: { tabWidth: 4 } },
    async ($, on) => {
      const world = Fixtures.inRepository(on, files)
      await $.session.start(Fixtures.SESSION)
      await $.command.run(Fixtures.DIALOG_DIFF)
      await world.clock.advance(Fixtures.SETTLE_MS)
      await $.ui.render(Fixtures.INLINE_PANE)
      await $.ui.press({ plugin: 'diff', key: 'file:app.ts' })
      expect(
        Fixtures.textOf(await $.ui.render(Fixtures.INLINE_PANE)),
      ).toContain(header + patch.replaceAll('\t', '    '))
    },
  )

  test('the dock measures the expanded indentation before wrapping', () => {
    const entry = {
      ...Fixtures.rowOf('app.ts'),
      displayPath: 'app.ts',
      body: {
        ...Fixtures.SMALL_BODY,
        hunks: [{ oldStart: 1, newStart: 1, lines: ['+\t\t\tabc'] }],
      },
    }
    const rows = (tabExpansion: string) => {
      const model = {
        ...PaneState.INITIAL_MODEL,
        tabExpansion,
        place: { ...Fixtures.WHOLE_PLACE, columns: 14 },
      }
      const plan = { ...Views.dockPlanOf(model), message: [], rows: [entry] }
      return Views.segmentsOf(model, plan).find(
        segment => segment.kind === 'hunk',
      )?.rows
    }
    expect(rows('  ')).toBe(1)
    expect(rows('    ')).toBe(2)
    expect(entry.body.hunks[0]?.lines).toEqual(['+\t\t\tabc'])
  })

  test('expanded lines still respect the Code budget', () => {
    const line = '+' + '\t'.repeat(Views.MAX_CODE_CHARS / 8)
    const entry = {
      ...Fixtures.rowOf('app.ts'),
      displayPath: 'app.ts',
      body: {
        ...Fixtures.SMALL_BODY,
        hunks: [{ oldStart: 1, newStart: 1, lines: [line, '+next'] }],
      },
    }
    const detail = Views.detailModelOf(entry, {
      ...PaneState.INITIAL_MODEL,
      tabExpansion: ' '.repeat(8),
    })
    const body = Views.codeBlocksOf(detail.body?.hunks ?? [], Views.BODY_BUDGET)
    expect(body.isTruncated).toBe(true)
    expect(body.sources.every(Fixtures.isWithinCodeCap)).toBe(true)
    expect(body.sources.at(-1)).toContain('+next')
  })

  test(
    'edit hunks expand only in the terminal preview',
    narrow,
    async ($, on) => {
      const seen: unknown[] = []
      on('ui.render', { component: 'ToolResult' }, ($, e) => {
        seen.push(e.props.output)
        return { type: 'Text', props: {}, children: ['preview'] }
      })
      const hunk = { oldStart: 1, newStart: 1, lines: patch.split('\n') }
      const output = { filePath: 'app.ts', structuredPatch: [hunk] }
      const props = {
        tool_use_id: 'edit',
        tool: 'Edit',
        output,
        isErrored: false,
      }
      for (const surface of ['terminal', 'desktop'] as const) {
        await $.ui.render({
          component: 'ToolResult',
          surface,
          requestId: 'edit',
          props,
        })
      }
      expect(seen).toEqual([
        {
          ...output,
          structuredPatch: [
            { ...hunk, lines: patch.replaceAll('\t', '  ').split('\n') },
          ],
        },
        output,
      ])
      expect(hunk.lines.join('\n')).toBe(patch)
    },
  )

  test(
    'file previews and closed code blocks use the same width',
    narrow,
    async ($, on) => {
      const seen: unknown[] = []
      on('ui.render', { component: 'ToolUse' }, ($, e) => {
        seen.push(e.props.output)
        return { type: 'Text', props: {}, children: ['preview'] }
      })
      on('ui.render', { component: 'CodeBlock' }, ($, e) => {
        seen.push(e.props.source)
        return { type: 'Text', props: {}, children: ['code'] }
      })
      for (const [tool, output] of [
        ['Write', { type: 'create', content: '\tx' }],
        ['Read', { type: 'text', file: { content: '\tx' } }],
        ['Bash', { content: '\tx' }],
      ] as const) {
        await $.ui.render({
          component: 'ToolUse',
          surface: 'terminal',
          requestId: tool,
          props: {
            tool,
            tool_use_id: tool,
            input: {},
            output,
            isRunning: false,
            isErrored: false,
            isInterrupted: false,
          },
        })
      }
      await $.ui.render({
        component: 'CodeBlock',
        surface: 'terminal',
        requestId: 'code',
        props: {
          language: 'ts',
          source: '\tx',
          isClosed: true,
        },
      })
      expect(seen).toEqual([
        { type: 'create', content: '  x' },
        { type: 'text', file: { content: '  x' } },
        { content: '\tx' },
        '  x',
      ])
    },
  )
})
