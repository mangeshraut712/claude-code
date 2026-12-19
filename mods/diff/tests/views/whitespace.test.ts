import { describe, expect, test, tier } from 'claude-code/testing'

import Views from '../../hooks/views'
import Fixtures from '../fixtures'

tier('builtin')

const patch = '  keep\n-\told \n+    new\t'
const header = '@@ -1,2 +1,2 @@\n'
const files = Fixtures.answersOf('1\t1\tapp.ts\0', {
  'app.ts': header + patch + '\n',
})
const marked = ' ·keep\n-→   old·\n+····new→   '
const enabled = { options: { showWhitespace: true } }

describe('diff whitespace', () => {
  test('by default the pane keeps spaces and tabs', async ($, on) => {
    const world = Fixtures.inRepository(on, files)

    await $.session.start(Fixtures.SESSION)
    await $.command.run(Fixtures.DIFF)
    await world.clock.advance(Fixtures.SETTLE_MS)

    expect(Fixtures.textOf(await $.ui.render(Fixtures.PANE))).toContain(
      header + patch,
    )
  })

  test(
    'marks only the terminal drawing, leaving ask intact',
    enabled,
    async ($, on) => {
      const world = Fixtures.inRepository(on, files)

      on('fs.list', () => ({ value: [] }))
      on('prompt.submit', ($, e) => ({ text: e.text, context: e.context }))

      await $.session.start(Fixtures.SESSION)
      await $.command.run(Fixtures.DIFF)
      await world.clock.advance(Fixtures.SETTLE_MS)

      const desktop = await $.ui.render({
        ...Fixtures.PANE,
        surface: 'desktop',
      })
      expect(Fixtures.textOf(desktop)).toContain(header + patch)

      const dock = await $.ui.render(Fixtures.PANE)
      expect(Fixtures.textOf(dock)).toContain(header + marked)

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

  test('marks the same lines in the inline dialog', enabled, async ($, on) => {
    const world = Fixtures.inRepository(on, files)

    await $.session.start(Fixtures.SESSION)
    await $.command.run(Fixtures.DIALOG_DIFF)
    await world.clock.advance(Fixtures.SETTLE_MS)
    await $.ui.render(Fixtures.INLINE_PANE)
    await $.ui.press({ plugin: 'diff', key: 'file:app.ts' })

    expect(Fixtures.textOf(await $.ui.render(Fixtures.INLINE_PANE))).toContain(
      header + marked,
    )
  })

  test('fits expanded tabs to the code limit and still strips controls', () => {
    const line = '+' + '\t'.repeat(Views.MAX_CODE_CHARS / 4)
    const body = Views.codeBlocksOf(
      [{ oldStart: 1, newStart: 1, lines: [line, '+a \u202Eb\r'] }],
      Views.BODY_BUDGET,
      true,
    )

    expect(body.isTruncated).toBe(true)
    expect(body.sources.every(Fixtures.isWithinCodeCap)).toBe(true)
    expect(body.sources.at(-1)).toContain('+a·b')
  })
})
