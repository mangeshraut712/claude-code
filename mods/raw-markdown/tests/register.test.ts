import type { ConfigSetInput, RenderInput } from 'claude-code'
import { describe, expect, test, tier } from 'claude-code/testing'

tier('user')

function reply(
  text: string,
  isFirstOfReply = true,
): RenderInput<'AssistantMessage', 'terminal'> {
  return {
    component: 'AssistantMessage',
    surface: 'terminal',
    requestId: 'reply',
    props: { text, isFirstOfReply },
  }
}

function prompt(text: string): RenderInput<'UserMessage', 'terminal'> {
  return {
    component: 'UserMessage',
    surface: 'terminal',
    requestId: 'prompt',
    props: { text, origin: { kind: 'composer' }, isExpanded: false },
  }
}

function toggle(value: boolean): ConfigSetInput {
  return {
    key: 'raw-markdown.rawMarkdown',
    provider: { plugin: 'raw-markdown', tier: 'user' },
    origin: { kind: 'composer' },
    value,
    previous: !value,
  }
}

describe('register', () => {
  for (const text of [
    'Run `git log --oneline -5`. [Home](https://example.org)',
    '## Setup\n\n> **Notice** this',
    '```sh\n\techo "hello"\n\n```',
    '| Item | Qty |\n| --- | ---: |\n| Tea | 2 |',
    '1. *Café*\n   - 你好  \n   - ⠃',
  ]) {
    test('keeps reply markup for ' + text.split('\n')[0], async $ => {
      expect(await $.ui.render(reply(text))).toMatchObject({
        type: 'Box',
        children: [
          { type: 'Text', children: ['Claude'] },
          { type: 'Text', children: [text] },
        ],
      })
    })
  }

  test('echoes the typed prompt as source with its own speaker label', async $ => {
    const text = 'Show **example** with `git log`'
    expect(await $.ui.render(prompt(text))).toMatchObject({
      type: 'Box',
      children: [
        { type: 'Text', children: ['You'] },
        { type: 'Text', children: [text] },
      ],
    })
  })

  test('does not repeat the speaker on a continuation and accepts CRLF', async $ => {
    expect(
      await $.ui.render(reply('## More\r\n\r\n> quote', false)),
    ).toMatchObject({ type: 'Text', children: ['## More\n\n> quote'] })
  })

  test('leaves other speakers, notifications and summaries with the host', async $ => {
    const input = prompt('**message**')
    for (const kind of ['task-notification', 'peer', 'unclassified'] as const) {
      expect(
        (
          await $.ui.render({
            ...input,
            props: { ...input.props, origin: { kind } },
          })
        ).type,
      ).toBe('engine')
    }
    const answer = reply('*short*')
    expect(
      (
        await $.ui.render({
          ...answer,
          props: { ...answer.props, isSummary: true },
        })
      ).type,
    ).toBe('engine')
  })

  test('passes through empty text, terminal controls and desktop rows', async $ => {
    for (const input of [
      reply(''),
      prompt('abc\u001b[31m'),
      reply('no\u0000'),
      { ...reply('**hi**'), surface: 'desktop' as const },
    ]) {
      expect((await $.ui.render(input)).type).toBe('engine')
    }
  })

  test('keeps another plugin’s custom drawing', async ($, on) => {
    on('ui.render', { component: 'AssistantMessage' }, () => ({
      type: 'Text',
      props: {},
      children: ['custom'],
    }))
    expect(await $.ui.render(reply('*original*'))).toMatchObject({
      type: 'Text',
      children: ['custom'],
    })
  })

  test(
    'honours a saved off setting for both roles',
    { options: { rawMarkdown: false } },
    async $ => {
      expect((await $.ui.render(reply('## Setup'))).type).toBe('engine')
      expect((await $.ui.render(prompt('**hello**'))).type).toBe('engine')
    },
  )

  test('changing the setting redraws both roles in the same session', async ($, on) => {
    let redraws = 0
    on('config.set', ($, e) => ({ value: e.value }))
    on('ui.invalidate', { event: 'ui.render' }, () => {
      redraws++
      return { value: undefined }
    })
    const inputs = [reply('## Setup'), prompt('**hello**')]
    for (const value of [false, true]) {
      expect(await $.config.set(toggle(value))).toMatchObject({ value })
      for (const input of inputs) {
        expect((await $.ui.render(input)).type).toBe(value ? 'Box' : 'engine')
      }
    }
    expect(redraws).toBe(2)
  })

  test('a declined config write keeps the current view', async ($, on) => {
    on('config.set', () => ({ deny: 'unchanged' }))
    expect(await $.config.set(toggle(false))).toMatchObject({
      deny: 'unchanged',
    })
    expect((await $.ui.render(reply('## Setup'))).type).toBe('Box')
  })
})
