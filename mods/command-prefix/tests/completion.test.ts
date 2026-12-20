import { describe, expect, test, tier } from 'claude-code/testing'
import { suffixOf } from '../hooks/completion.js'

tier('user')

const commands = ['commit-message', 'commit-staged', 'compare'].map(name => ({
  name,
}))

function suffix(text: string, cursor = text.length) {
  return suffixOf({ text, cursor }, commands)
}

describe('completion', () => {
  test('extends to the shared prefix, leaving the second Tab to the menu', () => {
    expect(suffix('/commi')).toBe('t-')
    expect(suffix('/commit-')).toBe('')
  })

  test('uses every exact prefix match, independent of order', () => {
    const box = { text: '/co', cursor: 3 }
    expect(suffixOf(box, commands)).toBe('m')
    expect(suffixOf(box, [...commands].reverse())).toBe('m')
  })

  test('leaves unique, missing and already complete names alone', () => {
    for (const text of ['/compare', '/commit-s', '/not-here', '/com'])
      expect(suffix(text)).toBe('')
  })

  test('ignores arguments, file paths, ordinary text and a bare slash', () => {
    for (const text of [
      '/',
      'commi',
      'try /commi',
      '/commi x',
      '/commi\n',
      '/commi/other',
      '@commi',
    ])
      expect(suffix(text)).toBe('')
  })

  test('does not insert into the middle of an existing token', () => {
    expect(suffix('/commi', 3)).toBe('')
  })

  test('a duplicate command is still only one choice', () => {
    expect(
      suffixOf({ text: '/commi', cursor: 6 }, [
        { name: 'commit' },
        { name: 'commit' },
      ]),
    ).toBe('')
  })

  test('an exact command takes precedence over longer commands', () => {
    expect(
      suffixOf({ text: '/commi', cursor: 6 }, [...commands, { name: 'commi' }]),
    ).toBe('')
  })

  test('completes a namespace without splitting a Unicode character', () => {
    const names = ['tools:😀one', 'tools:😃two']
    expect(
      suffixOf(
        { text: '/too', cursor: 4 },
        names.map(name => ({ name })),
      ),
    ).toBe('ls:')
  })
})
