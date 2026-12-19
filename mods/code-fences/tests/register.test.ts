import type { RenderInput } from 'claude-code'
import { describe, expect, test, tier } from 'claude-code/testing'

tier('user')

function block(
  language: string,
  source: string,
  isClosed = true,
): RenderInput<'CodeBlock', 'terminal'> {
  return {
    component: 'CodeBlock',
    surface: 'terminal',
    requestId: 'example',
    props: { language, source, isClosed },
  }
}

describe('register', () => {
  for (const [language, source] of [
    ['dafny', 'var x := 1;'],
    ['promela', 'int x = 1;'],
    ['python', 'x = 1'],
    ['custom', 'custom\n\tsecond line  \n'],
  ] as const) {
    test(`keeps the ${language} tag out of the source`, async $ => {
      expect(await $.ui.render(block(language, source))).toMatchObject({
        type: 'Code',
        props: { language, source },
      })
    })
  }

  test('leaves streaming, untagged and empty fences to the engine', async $ => {
    for (const input of [
      block('dafny', '', false),
      block('', 'plain text'),
      block('python', ''),
    ]) {
      expect((await $.ui.render(input)).type).toBe('engine')
    }
  })

  test('keeps a custom drawing from another plugin', async ($, on) => {
    on('ui.render', { component: 'CodeBlock' }, () => ({
      type: 'Text',
      props: {},
      children: ['diagram'],
    }))
    expect(await $.ui.render(block('mermaid', 'graph LR'))).toMatchObject({
      type: 'Text',
      children: ['diagram'],
    })
  })

  test('a long block keeps the last line', async $ => {
    const source = 'x'.repeat(10000) + '\nend'
    const tree = await $.ui.render(block('dafny', source))
    expect(tree).toMatchObject({ type: 'Code', props: { source } })
  })

  test('a block with a control character stays with the engine', async $ => {
    expect(
      (await $.ui.render(block('dafny', 'var\u001b[0m x := 1;'))).type,
    ).toBe('engine')
  })
})
