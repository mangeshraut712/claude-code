import type {
  On,
  PromptBox,
  PromptChangeInput,
  PromptPaintArgs,
} from 'claude-code'
import type { Engine, EngineCall } from 'claude-code/testing'
import { describe, expect, test, tier } from 'claude-code/testing'

tier('user')

function history($: Engine, on: On) {
  const paints: PromptPaintArgs[] = []
  const changes: PromptChangeInput[] = []
  let lists = 0
  let box: PromptBox = { text: '', cursor: 0 }
  // The test engine dispatches prompt.change, which EventCalls.prompt omits.
  const prompt = $.prompt as Engine['prompt'] & {
    change: EngineCall<'prompt.change'>
  }

  on('prompt.change', ($, e) => {
    changes.push(e)
    return { text: e.text }
  })
  on('command.list', () => {
    lists++
    return {
      value: [
        { name: 'help', description: 'Help', source: 'builtin' },
        { name: 'code-review', description: 'Review', source: 'user' },
        { name: 'tools:scan', description: 'Scan', source: 'plugin' },
      ],
    }
  })
  on('prompt.read', () => ({ value: box }))
  on('prompt.paint', ($, e) => {
    paints.push(e)
    return { value: { isPainted: true, ...box } }
  })

  return {
    paints,
    changes,
    listCalls: () => lists,
    async recall(text: string, cursor = 0, live = { text, cursor }) {
      box = live
      return prompt.change({ text, cursor, origin: { kind: 'history' } })
    },
    change: (e: PromptChangeInput) => prompt.change(e),
  }
}

describe('register', () => {
  test('restores the command color on Down and passes the recall through once', async ($, on) => {
    const { paints, recall, changes } = history($, on)
    expect(await recall('/help')).toEqual({ text: '/help' })
    expect(changes).toEqual([
      { text: '/help', cursor: 0, origin: { kind: 'history' } },
    ])
    expect(paints).toEqual([
      {
        text: '/help',
        decorations: [{ start: 0, end: 5, color: 'suggestion' }],
      },
    ])
  })

  test('colors only the name, including a plugin namespace', async ($, on) => {
    const { paints, recall } = history($, on)
    for (const text of [
      '/code-review PR 42',
      '/tools:scan\t資料',
      '/help\nsecond line',
    ]) {
      await recall(text)
      expect(paints.at(-1)).toEqual({
        text,
        decorations: [
          { start: 0, end: text.search(/\s/), color: 'suggestion' },
        ],
      })
    }
  })

  test('leaves upward recall and other caret positions to the editor', async ($, on) => {
    const { paints, recall, listCalls } = history($, on)
    await recall('/help', 5)
    await recall('/help', 1)
    expect(listCalls()).toBe(0)
    expect(paints).toEqual([])
  })

  test('ignores ordinary prompts, paths and empty command names', async ($, on) => {
    const { paints, recall, listCalls } = history($, on)
    for (const text of [
      '',
      'hello',
      'see /help',
      ' /help',
      '/',
      '//help',
      '/help/file',
      '/ help',
    ]) {
      await recall(text)
    }
    expect(listCalls()).toBe(0)
    expect(paints).toEqual([])
  })

  test('requires an exact match in the current command list', async ($, on) => {
    const { paints, recall } = history($, on)
    for (const text of ['/hel', '/helpful', '/unknown', '/help!'])
      await recall(text)
    expect(paints).toEqual([])
  })

  test('avoids stale paint after the text or caret changes', async ($, on) => {
    const { paints, recall } = history($, on)
    await recall('/help', 0, { text: 'world', cursor: 0 })
    await recall('/help', 0, { text: '/help', cursor: 5 })
    expect(paints).toEqual([])
  })

  test('leaves fills and undo alone', async ($, on) => {
    const { paints, change, listCalls } = history($, on)
    await change({
      text: '/help',
      cursor: 0,
      origin: { kind: 'plugin', name: 'example' },
    })
    await change({ text: '/help', cursor: 0, origin: { kind: 'undo' } })
    expect(listCalls()).toBe(0)
    expect(paints).toEqual([])
  })
})
