import type { UiKeyInput } from 'claude-code'
import { describe, expect, test, tier } from 'claude-code/testing'
import { directionOf, Navigation } from '../hooks/navigation.js'

tier('user')

function history() {
  const nav = new Navigation()
  for (const id of ['p1', 'reply', 'notification', 'p2', 'tool', 'p3', 'end'])
    nav.observe(id, id.startsWith('p'), undefined)
  return nav
}

describe('navigation', () => {
  test('previous from inside a reply reveals its prompt', () => {
    const nav = history()
    nav.observe('reply', false, 10)
    expect(nav.move(-1)).toBe('p1')
  })
  test('consecutive presses before redraw move one prompt each', () => {
    const nav = history()
    nav.observe('end', false, 2)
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
    nav.observe('p3', true, 0)
    nav.observe('tool', false, 3)
    expect(nav.move(-1)).toBe('p2')
    nav.cancel()
    expect(nav.move(1)).toBe('p3')
  })
  test('reveals a clipped prompt first and ignores repeated renders', () => {
    const nav = history()
    nav.observe('p2', true, 3)
    expect(nav.move(-1)).toBe('p2')
    nav.observe('p2', true, 0)
    nav.observe('p2', true, 0)
    expect(nav.move(-1)).toBe('p1')
    expect(nav.move(1)).toBe('p2')
    expect(nav.move(1)).toBe('p3')
  })
  test('manual scrolling replaces an earlier target', () => {
    const nav = history()
    nav.observe('end', false, 1)
    expect(nav.move(-1)).toBe('p3')
    nav.observe('end', false, undefined)
    nav.observe('notification', false, 0)
    expect(nav.move(1)).toBe('p2')
  })
  test('a failed move does not skip the intended prompt on retry', () => {
    const nav = history()
    nav.observe('end', false, 0)
    expect(nav.move(-1)).toBe('p3')
    nav.cancel()
    expect(nav.move(-1)).toBe('p3')
  })
  test('no move without prompts or without a reported viewport', () => {
    const nav = new Navigation()
    nav.observe('notification', false, 0)
    expect(nav.move(1)).toBeUndefined()
    expect(history().move(-1)).toBeUndefined()
  })
  test('last jumps across older turns and stays on the latest prompt', () => {
    const nav = history()
    nav.observe('p1', true, 0)
    expect(nav.move('last')).toBe('p3')
    expect(nav.move('last')).toBe('p3')
    expect(nav.move(-1)).toBe('p2')
    expect(nav.move('last')).toBe('p3')
    expect(nav.move(1)).toBeNull()
  })
  test('rerendering an older prompt or a notification does not change the last prompt', () => {
    const nav = history()
    nav.observe('p2', true, 0)
    nav.observe('message', false, 0)
    expect(nav.move('last')).toBe('p3')
    nav.observe('p4', true, 0)
    nav.observe('p1', true, 0)
    expect(nav.move('last')).toBe('p4')
  })
  test('last needs a prompt but no visible row or previous move', () => {
    const nav = new Navigation()
    expect(nav.move('last')).toBeUndefined()
    nav.observe('p1', true, undefined)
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
})
