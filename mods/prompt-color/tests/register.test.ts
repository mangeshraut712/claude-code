import { describe, expect, test, tier } from 'claude-code/testing'
import { terminal } from './fixtures/terminal'

tier('user')

describe('register', () => {
  test('colors the edited draft without moving the caret or masking later styles', async ($, on) => {
    const accent = { start: 0, end: 1, color: 'warning' }
    const { edit, reads } = await terminal($, on, { decorations: [accent] })
    expect(await edit('🌱\n', 'ab', 1)).toEqual({
      text: 'a🌱\nb',
      cursor: 4,
      decorations: [{ start: 0, end: 5, color: '#00ff7f' }, accent],
    })
    await edit('next')
    expect(reads).toEqual(['/home/me/.claude/themes/spring.json'])
  })

  test('leaves command names alone and colors arguments and paths', async ($, on) => {
    const { edit } = await terminal($, on)
    expect(await edit('/help')).toEqual({ text: '/help', cursor: 5 })
    expect((await edit('/mod:go now')).decorations).toEqual([
      { start: 7, end: 11, color: '#00ff7f' },
    ])
    expect((await edit('/tmp/x')).decorations).toEqual([
      { start: 0, end: 6, color: '#00ff7f' },
    ])
    expect(await edit('', 'x', 0, 1)).toEqual({ text: '', cursor: 0 })
  })

  test('paints only the current nonempty history entry', async ($, on) => {
    const { recall, paints } = await terminal($, on)
    expect(await recall('draft')).toEqual({ text: 'draft' })
    await recall('stale', 'new draft')
    await recall('')
    await recall('/help')
    expect(paints).toEqual([
      { text: 'draft', decorations: [{ start: 0, end: 5, color: '#00ff7f' }] },
    ])
  })

  test('uses the configured directory and keeps the color until a theme change succeeds', async ($, on) => {
    const { set, edit, reads } = await terminal($, on, { dir: '/settings' })
    await set('locked')
    expect((await edit('a')).decorations).toEqual([
      { start: 0, end: 1, color: '#00ff7f' },
    ])
    await set('light')
    expect(await edit('a')).toEqual({ text: 'a', cursor: 1 })
    await set('custom:other-2')
    expect(reads).toEqual([
      '/settings/themes/spring.json',
      '/settings/themes/other-2.json',
    ])
  })

  test('does not read a file for a built-in or invalid theme', async ($, on) => {
    const { reads, set } = await terminal($, on, { theme: 'dark' })
    await set('custom:../outside')
    await set('custom:..\\outside')
    expect(reads).toEqual([])
  })

  test('does not read a theme for headless runs', async ($, on) => {
    const { reads } = await terminal($, on, { interactive: false })
    expect(reads).toEqual([])
  })

  for (const file of [
    null,
    '{',
    '{}',
    '{"overrides":{"promptText":"#00ff7f extra"}}',
  ]) {
    test(
      'keeps the native draft when the theme is unavailable or invalid: ' +
        file,
      async ($, on) => {
        const { edit, recall, paints } = await terminal($, on, { file })
        expect(await edit('hi')).toEqual({ text: 'hi', cursor: 2 })
        await recall('hi')
        expect(paints).toEqual([])
      },
    )
  }
})
