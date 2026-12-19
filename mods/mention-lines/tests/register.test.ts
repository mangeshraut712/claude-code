import type { Engine, EngineCall } from 'claude-code/testing'
import { describe, expect, test, tier } from 'claude-code/testing'

tier('user')

// The test engine dispatches prompt.autocomplete but EventCalls.prompt omits it.
function complete($: Engine, token: string, rest = '') {
  const prefix = 'Explain '
  const start = prefix.length
  const prompt = $.prompt as Engine['prompt'] & {
    autocomplete: EngineCall<'prompt.autocomplete'>
  }
  return prompt.autocomplete({
    text: prefix + token + rest,
    token,
    start,
    cursor: start + token.length,
  })
}

describe('register', () => {
  test('offers the line prefix without choosing a line or dropping existing rows', async ($, on) => {
    const first = { text: '@src/auth.ts#other' }
    on('prompt.autocomplete', () => ({ suggestions: [first] }))
    const result = await complete($, '@src/auth.ts#', ' please')
    expect(result.suggestions.map(row => row.text)).toEqual([
      first.text,
      '@src/auth.ts#L',
    ])
  })

  test('preserves the exact spelling of the path', async ($, on) => {
    on('prompt.autocomplete', () => ({ suggestions: [] }))
    for (const token of [
      '@README#',
      '@./src/名前.ts#',
      '@../my-file.py#',
      '@.\\src\\auth.ts#',
      '@C:\\src\\auth.ts#',
    ]) {
      expect((await complete($, token)).suggestions).toMatchObject([
        { text: token + 'L' },
      ])
    }
  })

  test('does not replace a suffix after the cursor', async ($, on) => {
    on('prompt.autocomplete', () => ({ suggestions: [] }))
    for (const rest of ['L42', 'L20-45', 'other']) {
      expect((await complete($, '@src/auth.ts#', rest)).suggestions).toEqual([])
    }
  })

  test('leaves other tokens and completed selectors alone', async ($, on) => {
    const other = { text: 'other' }
    on('prompt.autocomplete', () => ({ suggestions: [other] }))
    for (const token of [
      '#',
      '@#',
      '@src/adj.ts',
      '@dir/#',
      '@dir\\#',
      '@server:resource#',
      '@"multi word"#',
      '@file##',
      '@file#L',
      '@file#L42',
      '@file#L20-45',
      'https://example.org/#',
      'name@host#',
    ]) {
      expect((await complete($, token)).suggestions).toEqual([other])
    }
  })

  test('does not duplicate another plugin’s suggestion', async ($, on) => {
    const other = { text: '@file#L', description: 'existing' }
    on('prompt.autocomplete', () => ({ suggestions: [other] }))
    expect((await complete($, '@file#')).suggestions).toEqual([other])
  })
})
