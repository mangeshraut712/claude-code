import { describe, expect, test, tier } from 'claude-code/testing'

import Names from '../hooks/names'
import Fixtures from './fixtures'

tier('builtin')

describe('autoOpen', () => {
  test(
    'off: the first edit leaves the pane closed and /diff still toggles it',
    { options: { autoOpen: false } },
    async ($, on) => {
      const world = Fixtures.inRepository(on, Fixtures.REPOSITORY)
      on('tool.call', () => ({ result: 'edited' }))

      await $.session.start(Fixtures.SESSION)
      await $.ui.render(Fixtures.HINT)
      await $.tool.call({
        tool: 'Edit',
        file_path: '/work/app.ts',
        old_string: '1',
        new_string: '2',
      })
      await world.clock.advance(Fixtures.SETTLE_MS)

      expect(world.opened.map(pane => pane.id)).toEqual([])
      expect(world.runs).toEqual([])
      expect(await $.command.run(Fixtures.DIFF)).toEqual({
        text: 'Diff panel shown',
      })
      expect(await $.command.run(Fixtures.DIFF)).toEqual({
        text: 'Diff panel hidden',
      })
    },
  )

  test(
    'off: resuming edited turns stays closed even when last left open',
    { options: { autoOpen: false } },
    async ($, on) => {
      const world = Fixtures.inRepository(on, Fixtures.REPOSITORY, {
        messages: () => Fixtures.EDITED_TRANSCRIPT,
        stored: { [Names.STORE_OPEN_KEY]: true },
      })

      await $.session.start(Fixtures.SESSION)
      await $.ui.render(Fixtures.HINT)
      await world.clock.advance(Fixtures.SETTLE_MS)

      expect(world.opened.map(pane => pane.id)).toEqual([])
      expect(world.runs).toEqual([])
    },
  )
})
