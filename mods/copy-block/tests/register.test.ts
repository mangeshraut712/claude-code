import type {
  CommandRunInput,
  RenderInput,
  SessionMessage,
  UiCopyArgs,
} from 'claude-code'
import { describe, expect, test, tier } from 'claude-code/testing'

tier('user')

function render(
  source: string,
  isClosed = true,
): RenderInput<'CodeBlock', 'terminal'> {
  return {
    component: 'CodeBlock',
    surface: 'terminal',
    requestId: 'sample',
    props: { isClosed, source, language: 'sh' },
  }
}

function command(args: string): CommandRunInput {
  return {
    command: 'copy-block',
    args,
    origin: { kind: 'composer' },
    presentation: { isFullscreen: true, columns: 90 },
  }
}

function reply(text: string): SessionMessage {
  return { role: 'assistant', text, toolUses: [] }
}

describe('register', () => {
  test('only the press copies, including tabs, padding and a blank line', async ($, on) => {
    const source = '  printf "two"  \n\t  echo "done"\n'
    const copies: UiCopyArgs[] = []
    on('ui.copy', ($, e) => {
      copies.push(e)
      return { value: { isCopied: true } }
    })
    const tree = await $.ui.render(render(source))
    expect(tree).toMatchObject({
      type: 'Box',
      children: [{ type: 'engine' }, { type: 'Button' }],
    })
    expect(copies).toEqual([])
    await $.ui.press({ plugin: 'copy-block', key: 'copy' })
    expect(copies).toEqual([{ text: source, surface: 'terminal' }])
  })

  test('leaves streaming, empty and control-bearing blocks alone', async $ => {
    for (const input of [
      render('', false),
      render(''),
      render('echo \u001b[31mx'),
      render('cmd\u202ex'),
    ]) {
      expect((await $.ui.render(input)).type).toBe('engine')
    }
  })

  test('preserves a custom drawing from another mod', async ($, on) => {
    on('ui.render', { component: 'CodeBlock' }, () => ({
      type: 'Text',
      props: {},
      children: ['diagram'],
    }))
    expect(await $.ui.render(render('graph LR'))).toMatchObject({
      type: 'Text',
      children: ['diagram'],
    })
  })

  test('registers a separate terminal command', async ($, on) => {
    const names: string[] = []
    on('session.start', ($, e) => ({ cwd: e.cwd }))
    on('command.register', ($, e) => {
      names.push(e.name)
      return { value: { command: e.name } }
    })
    await $.session.start({
      cwd: '/work',
      surface: 'terminal',
      isInteractive: true,
    })
    expect(names).toEqual(['copy-block'])
  })

  test('copies block two from the latest reply without its fences or an added newline', async ($, on) => {
    const text = '  printf "two"  \n\t  echo "done"'
    const copies: UiCopyArgs[] = []
    on('session.messages', () => ({
      value: [
        reply(
          'First\n```sh\necho one\n```\nThen\n~~~bash\n' +
            text +
            '\n~~~~\nDone',
        ),
      ],
    }))
    on('ui.copy', ($, e) => {
      copies.push(e)
      return { value: { isCopied: true } }
    })
    expect(await $.command.run(command('2'))).toMatchObject({
      text: 'Copied code',
      isTextDisplayOnly: true,
    })
    expect(copies).toEqual([{ text, surface: 'terminal' }])
  })

  test('lists repeated blocks separately without copying or printing the code', async ($, on) => {
    const code = '~~~sh\nprivate example\n~~~\n'
    on('session.messages', () => ({
      value: [reply(code + code + '~~~\nunfinished')],
    }))
    expect(await $.command.run(command(''))).toMatchObject({
      text: '/copy-block 1 — 1 line\n/copy-block 2 — 1 line',
      isTextDisplayOnly: true,
    })
  })

  test('a longer outer fence preserves shorter fences, blank lines and other markers', async ($, on) => {
    const body = '\n```sh\ncmd\n```\n~~~\n```` more\n'
    on('session.messages', () => ({
      value: [reply('````markdown\n' + body + '\n`````   ')],
    }))
    const copies: string[] = []
    on('ui.copy', ($, e) => {
      copies.push(e.text)
      return { value: { isCopied: true } }
    })
    await $.command.run(command('1'))
    expect(copies).toEqual([body])
  })

  test('does not read the transcript for invalid arguments or a command from another plugin', async $ => {
    for (const arg of ['0', '-1', '1.5', '2text', '1 2']) {
      expect((await $.command.run(command(arg))).text).toBe(
        'Usage: /copy-block [number]',
      )
    }
    expect(
      (
        await $.command.run({
          ...command('1'),
          origin: { kind: 'plugin', name: 'other' },
        })
      ).text,
    ).toBe('Run /copy-block at the terminal prompt.')
  })

  test('missing, empty, unsafe and unclosed blocks never copy a different block', async ($, on) => {
    const text =
      '~~~\n~~~\n~~~\nx\u001b[31m\n~~~\n~~~\nok\n~~~\n~~~\nunfinished'
    on('session.messages', () => ({ value: [reply(text)] }))
    for (const arg of ['1', '2', '4', '999']) {
      const result = await $.command.run(command(arg))
      expect(result.text).toMatch(/^(Cannot copy|No such block)/)
    }
  })

  for (const row of [
    reply('no code'),
    { ...reply('~~~\nuser code\n~~~'), role: 'user' as const },
  ]) {
    test(
      'does not look past a newer ' + row.role + ' message',
      async ($, on) => {
        const limits: (number | undefined)[] = []
        on('session.messages', ($, e) => {
          limits.push(e.last)
          return { value: [row] }
        })
        expect((await $.command.run(command('1'))).text).toBe(
          'No complete code blocks in the latest reply.',
        )
        expect(limits).toEqual([1])
      },
    )
  }

  test('handles a denied transcript read', async ($, on) => {
    on('session.messages', () => ({ deny: 'unavailable' }))
    expect((await $.command.run(command('1'))).text).toBe(
      'Cannot read the latest reply.',
    )
  })

  test('reports when the clipboard refused the copy', async ($, on) => {
    on('session.messages', () => ({ value: [reply('~~~\nhello\n~~~')] }))
    on('ui.copy', () => ({ value: { isCopied: false, reason: 'refused' } }))
    expect((await $.command.run(command('1'))).text).toBe('Could not copy code')
  })

  test('reports a denied clipboard request without leaking the reason', async ($, on) => {
    on('session.messages', () => ({ value: [reply('~~~\nhello\n~~~')] }))
    on('ui.copy', () => ({ deny: 'private reason' }))
    expect((await $.command.run(command('1'))).text).toBe('Could not copy code')
  })

  test('preserves internal CRLF without appending a final newline', async ($, on) => {
    const copies: string[] = []
    on('session.messages', () => ({
      value: [reply('~~~\r\nhello\r\nworld\r\n~~~')],
    }))
    on('ui.copy', ($, e) => {
      copies.push(e.text)
      return { value: { isCopied: true } }
    })
    await $.command.run(command('1'))
    expect(copies).toEqual(['hello\r\nworld'])
  })
})
