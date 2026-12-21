import type { UiKeyInput } from 'claude-code'
import { describe, expect, test, tier } from 'claude-code/testing'
import { directionOf, Navigation } from '../hooks/navigation.js'

tier('user')

function history() {
  const nav = new Navigation()
  for (const id of ['p1', 'reply', 'notification', 'p2', 'tool', 'p3', 'end'])
    nav.observe(id, id.startsWith('p') ? 'prompt' : 'other', undefined)
  return nav
}

describe('navigation', () => {
  test('previous from inside a reply reveals its prompt', () => {
    const nav = history()
    nav.observe('reply', 'other', 10)
    expect(nav.move(-1)).toBe('p1')
  })
  test('consecutive presses before redraw move one prompt each', () => {
    const nav = history()
    nav.observe('end', 'other', 2)
    expect([nav.move(-1), nav.move(-1), nav.move(-1), nav.move(-1)]).toEqual([
      'p3',
      'p2',
      'p1',
      undefined,
    ])
    expect([nav.move(1), nav.move(1), nav.move(1)]).toEqual(['p2', 'p3', null])
  })
  test('uses the top visible row even when visibility arrives out of order', () => {
    const nav = history()
    nav.observe('p3', 'prompt', 0)
    nav.observe('tool', 'other', 3)
    expect(nav.move(-1)).toBe('p2')
    nav.cancel()
    expect(nav.move(1)).toBe('p3')
  })
  test('reveals a clipped prompt first and ignores repeated renders', () => {
    const nav = history()
    nav.observe('p2', 'prompt', 3)
    expect(nav.move(-1)).toBe('p2')
    nav.observe('p2', 'prompt', 0)
    nav.observe('p2', 'prompt', 0)
    expect(nav.move(-1)).toBe('p1')
    expect(nav.move(1)).toBe('p2')
    expect(nav.move(1)).toBe('p3')
  })
  test('manual scrolling replaces an earlier target', () => {
    const nav = history()
    nav.observe('end', 'other', 1)
    expect(nav.move(-1)).toBe('p3')
    nav.observe('end', 'other', undefined)
    nav.observe('notification', 'other', 0)
    expect(nav.move(1)).toBe('p2')
  })
  test('a failed move does not skip the intended prompt on retry', () => {
    const nav = history()
    nav.observe('end', 'other', 0)
    expect(nav.move(-1)).toBe('p3')
    nav.cancel()
    expect(nav.move(-1)).toBe('p3')
  })
  test('no move without prompts or without a reported viewport', () => {
    const nav = new Navigation()
    nav.observe('notification', 'other', 0)
    expect(nav.move(1)).toBeUndefined()
    expect(history().move(-1)).toBeUndefined()
  })
  test('last jumps across older turns and stays on the latest prompt', () => {
    const nav = history()
    nav.observe('p1', 'prompt', 0)
    expect(nav.move('last')).toBe('p3')
    expect(nav.move('last')).toBe('p3')
    expect(nav.move(-1)).toBe('p2')
    expect(nav.move('last')).toBe('p3')
    expect(nav.move(1)).toBeNull()
  })
  test('rerendering an older prompt or a notification does not change the last prompt', () => {
    const nav = history()
    nav.observe('p2', 'prompt', 0)
    nav.observe('message', 'other', 0)
    expect(nav.move('last')).toBe('p3')
    nav.observe('p4', 'prompt', 0)
    nav.observe('p1', 'prompt', 0)
    expect(nav.move('last')).toBe('p4')
  })
  test('last needs a prompt but no visible row or previous move', () => {
    const nav = new Navigation()
    expect(nav.move('last')).toBeUndefined()
    nav.observe('p1', 'prompt', undefined)
    expect(nav.move('last')).toBe('p1')
  })
  test('the last prompt shortcut is independent and respects existing bindings', () => {
    const key: UiKeyInput = {
      key: 'f6',
      component: 'Prompt',
      requestId: 'site:prompt',
    }
    expect(directionOf('off', key, 'f6')).toBe('last')
    expect(directionOf('function-keys', key)).toBeUndefined()
    expect(directionOf('off', { ...key, key: 'f7' }, 'f6')).toBeUndefined()
    expect(directionOf('off', { ...key, ctrl: true }, 'f6')).toBeUndefined()
    expect(directionOf('off', { ...key, meta: true }, 'f6')).toBeUndefined()
    expect(
      directionOf('off', { ...key, action: 'history:search' }, 'f6'),
    ).toBeUndefined()
    expect(
      directionOf('off', { ...key, key: 'end' }, 'alt-end'),
    ).toBeUndefined()
    expect(
      directionOf('off', { ...key, key: 'end', meta: true }, 'alt-end'),
    ).toBe('last')
  })
  test('only takes the configured keys and preserves existing bindings', () => {
    const key: UiKeyInput = {
      key: 'f7',
      component: 'Prompt',
      requestId: 'site:prompt',
    }
    expect(directionOf('function-keys', key)).toBe(-1)
    expect(directionOf('function-keys', { ...key, key: 'f8' })).toBe(1)
    expect(
      directionOf('function-keys', { ...key, action: 'history:search' }),
    ).toBeUndefined()
    expect(
      directionOf('function-keys', { ...key, shift: true }),
    ).toBeUndefined()
    expect(directionOf('function-keys', { ...key, meta: true })).toBeUndefined()
    expect(directionOf('alt-page', key)).toBeUndefined()
    expect(directionOf('alt-page', { ...key, key: 'pageup' })).toBeUndefined()
    expect(directionOf('alt-page', { ...key, key: 'pageup', meta: true })).toBe(
      -1,
    )
    expect(
      directionOf('alt-page', { ...key, key: 'pagedown', meta: true }),
    ).toBe(1)
    expect(
      directionOf('alt-page', {
        ...key,
        key: 'pagedown',
        meta: true,
        ctrl: true,
      }),
    ).toBeUndefined()
  })

  test('response keys are opt-in and respect existing actions and modifiers', () => {
    const key: UiKeyInput = {
      key: 'f9',
      component: 'Prompt',
      requestId: 'site:prompt',
    }
    expect(directionOf('function-keys', key)).toBeUndefined()
    expect(directionOf('off', key, 'off', true)).toBe('previousResponse')
    expect(directionOf('off', { ...key, key: 'f10' }, 'off', true)).toBe(
      'nextResponse',
    )
    for (const extra of [
      { action: 'history:search' },
      { shift: true },
      { ctrl: true },
      { meta: true },
    ] as const) {
      expect(
        directionOf('off', { ...key, ...extra }, 'off', true),
      ).toBeUndefined()
    }
    expect(
      directionOf('off', { ...key, key: 'f7' }, 'off', true),
    ).toBeUndefined()
  })

  test('a clipped reply comes first, followed by earlier replies and back to bottom', () => {
    const nav = new Navigation()
    nav.observe('p1', 'prompt', undefined)
    nav.observe('r1', 'response', undefined)
    nav.observe('p2', 'prompt', undefined)
    nav.observe('r2', 'response', 12)
    expect(nav.move('previousResponse')).toBe('r2')
    nav.observe('r2', 'response', 0)
    expect(nav.move('previousResponse')).toBe('r1')
    expect(nav.move('previousResponse')).toBeUndefined()
    expect(nav.move('nextResponse')).toBe('r2')
    expect(nav.move('nextResponse')).toBeNull()
  })

  test('tool rows and continuation blocks are not response destinations', () => {
    const nav = new Navigation()
    nav.observe('r1', 'response', undefined)
    nav.observe('tool', 'other', undefined)
    nav.observe('continuation', 'other', 3)
    nav.observe('p2', 'prompt', 0)
    nav.observe('r2', 'response', 0)
    nav.observe('r1', 'response', undefined)
    expect(nav.move('previousResponse')).toBe('r1')
    expect(nav.move('nextResponse')).toBe('r2')
  })

  test('switches between prompt and reply keys before redraw', () => {
    const nav = new Navigation()
    nav.observe('p1', 'prompt', undefined)
    nav.observe('r1', 'response', undefined)
    nav.observe('p2', 'prompt', undefined)
    nav.observe('r2', 'response', 5)
    expect(nav.move('last')).toBe('p2')
    expect(nav.move('previousResponse')).toBe('r1')
    expect(nav.move(1)).toBe('p2')
    expect(nav.move('nextResponse')).toBe('r2')
    expect(nav.move(-1)).toBe('p2')
  })

  test('without any replies both response keys fall through', () => {
    const nav = new Navigation()
    nav.observe('p1', 'prompt', 0)
    expect(nav.move('nextResponse')).toBeUndefined()
    expect(nav.move('previousResponse')).toBeUndefined()
  })

  test('a denied response jump can be retried and scrolling resets its target', () => {
    const nav = new Navigation()
    nav.observe('r1', 'response', undefined)
    nav.observe('p2', 'prompt', undefined)
    nav.observe('r2', 'response', 4)
    expect(nav.move('previousResponse')).toBe('r2')
    nav.cancel()
    expect(nav.move('previousResponse')).toBe('r2')
    nav.observe('r2', 'response', undefined)
    nav.observe('r1', 'response', 0)
    expect(nav.move('nextResponse')).toBe('r2')
  })

  test('multiple reply bullets in one turn give one stop, even after a redraw', () => {
    const nav = new Navigation()
    nav.observe('p1', 'prompt', undefined)
    nav.observe('start', 'response', undefined)
    nav.observe('tool', 'other', undefined)
    nav.observe('p1', 'prompt', undefined)
    nav.observe('second', 'response', 8)
    expect(nav.move('previousResponse')).toBe('start')
    expect(nav.move('nextResponse')).toBeNull()
    nav.observe('p2', 'prompt', undefined)
    nav.observe('next', 'response', undefined)
    expect(nav.move('nextResponse')).toBe('next')
  })
})
