import { describe, expect, test, tier } from 'claude-code/testing'
tier('user')
describe('register', () => {
  test(
    'leaves the native prompt intact',
    { options: { shortcuts: 'function-keys' } },
    async $ => {
      const row = await $.ui.render({
        component: 'UserMessage',
        surface: 'terminal',
        requestId: 'one',
        viewport: { columns: 80, rows: 20, isFullscreen: true },
        props: {
          text: 'hello',
          origin: { kind: 'composer' },
          isExpanded: false,
          onScreen: { first: 0, last: 1, of: 2 },
        },
      })
      expect(row.type).toBe('engine')
    },
  )
})
