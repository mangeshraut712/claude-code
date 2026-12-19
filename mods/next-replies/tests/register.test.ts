import type { On, RenderInput, RenderSurface } from 'claude-code'
import { describe, expect, test, tier } from 'claude-code/testing'
import type { Engine, EngineCall } from 'claude-code/testing'

tier('user')

// The test engine dispatches both events, but EventCalls.prompt omits them.
type Composer = Engine['prompt'] & {
  edit: EngineCall<'prompt.edit'>
  change: EngineCall<'prompt.change'>
}

const tool = 'mcp__next-replies__suggest_replies'
const session = {
  cwd: '/project',
  isInteractive: true,
  surface: 'terminal',
} as const
const call = { tool, replies: ['Show the diff', 'Run tests'] } as const
const answer = {
  turnId: 'main',
  answer: 'Done',
  durationMs: 1,
  isAborted: false,
  reason: 'answer',
} as const

function band(
  surface: RenderSurface = 'terminal',
): RenderInput<'AbovePrompt'> & { plugin: string } {
  return {
    component: 'AbovePrompt',
    plugin: 'next-replies',
    requestId: 'band',
    surface,
    props: {
      isWorking: false,
      hasSurvey: false,
      isCollapsed: false,
      maxRows: 10,
      bodyColumns: 80,
      scroll: { offset: 0, bodyRows: 10 },
      view: {},
    },
  }
}

function host(on: On) {
  const writes: string[] = []
  const tools: string[] = []
  const box = { text: '', cursor: 0 }
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.attach', ($, e) => ({ clientId: e.clientId }))
  on('tool.register', ($, e) => {
    tools.push(e.name)
    return { value: { tool } }
  })
  on('ui.invalidate', () => ({ value: undefined }))
  on('prompt.read', () => ({ value: box }))
  on('prompt.fill', ($, e) => {
    expect(e.mode).toBe('insert')
    writes.push(e.text)
    return { isFilled: true }
  })
  on('turn.start', ($, e) => ({ turnId: e.turnId }))
  on('turn.complete', ($, e) => ({ text: e.answer }))
  return { writes, tools, box }
}

async function suggest($: Engine) {
  await $.session.start(session)
  await $.tool.call(call)
  await $.turn.complete(answer)
}

describe('register', () => {
  test('waits for an answer and a click, then fills once without submitting', async ($, on) => {
    const { writes, tools } = host(on)
    await $.session.start(session)
    expect(tools).toEqual(['suggest_replies'])
    expect((await $.tool.call(call)).result).toBeDefined()
    expect((await $.ui.render(band())).type).toBe('engine')
    await $.turn.complete(answer)
    expect(await $.ui.render(band())).toMatchObject({
      type: 'Box',
      children: [
        { type: 'Text' },
        { type: 'Button', props: { label: 'Show the diff' } },
        { type: 'Button', props: { label: 'Run tests' } },
      ],
    })
    expect(writes).toEqual([])
    await $.ui.press({ plugin: 'next-replies', key: 'reply-1' })
    await $.ui.press({ plugin: 'next-replies', key: 'reply-0' })
    expect(writes).toEqual(['Run tests'])
    expect((await $.ui.render(band())).type).toBe('engine')
  })

  test('a draft started between render and click survives', async ($, on) => {
    const { box, writes } = host(on)
    await suggest($)
    await $.ui.render(band())
    box.text = 'Mine'
    await $.ui.press({ plugin: 'next-replies', key: 'reply-0' })
    expect(writes).toEqual([])
    expect((await $.ui.render(band())).type).toBe('engine')
  })

  test('typing dismisses suggestions and passes through unchanged', async ($, on) => {
    host(on)
    on('prompt.edit', ($, e) => ({
      text: e.inputText,
      cursor: e.inputText.length,
    }))
    await suggest($)
    expect(
      await ($.prompt as Composer).edit({
        origin: { kind: 'composer' },
        text: '',
        cursor: 0,
        start: 0,
        end: 0,
        inputText: '2',
      }),
    ).toMatchObject({ text: '2', cursor: 1 })
    expect((await $.ui.render(band())).type).toBe('engine')
  })

  test('history recall dismisses suggestions', async ($, on) => {
    host(on)
    on('prompt.change', ($, e) => ({ text: e.text }))
    await suggest($)
    await ($.prompt as Composer).change({
      origin: { kind: 'history' },
      text: 'earlier',
      cursor: 7,
    })
    expect((await $.ui.render(band())).type).toBe('engine')
  })

  test('an incoming turn clears stale actions, a subagent cannot change them', async ($, on) => {
    const { writes } = host(on)
    await suggest($)
    await $.turn.start({ turnId: 'child', agentId: 'child', text: '' })
    expect(
      (await $.tool.call({ ...call, agentId: 'child' })).deny,
    ).toBeDefined()
    expect((await $.ui.render(band())).type).toBe('Box')
    await $.turn.start({ turnId: 'next', text: '' })
    await $.ui.press({ plugin: 'next-replies', key: 'reply-0' })
    expect(writes).toEqual([])
    expect((await $.ui.render(band())).type).toBe('engine')
  })

  test('cancelled and failed turns leave no buttons', async ($, on) => {
    host(on)
    await $.session.start(session)
    for (const reason of ['aborted', 'error'] as const) {
      await $.tool.call(call)
      await $.turn.complete({
        ...answer,
        reason,
        isAborted: reason === 'aborted',
      })
      expect((await $.ui.render(band())).type).toBe('engine')
    }
  })

  test('rejects malformed, ambiguous and command-like replies', async ($, on) => {
    host(on)
    await $.session.start(session)
    for (const replies of [
      null,
      [],
      [1],
      [''],
      ['  '],
      ['a', 'a'],
      ['a', 'b', 'c', 'd', 'e'],
      ['a'.repeat(81)],
      ['yes\nno'],
      ['\x1b[31m'],
      ['ab\u202ecd'],
      ['/clear'],
      ['!echo x'],
    ]) {
      expect((await $.tool.call({ tool, replies })).deny).toBeDefined()
    }
    await $.turn.complete(answer)
    expect((await $.ui.render(band())).type).toBe('engine')
  })

  test('yields to surveys, active work and agent views', async ($, on) => {
    host(on)
    await suggest($)
    for (const props of [
      { hasSurvey: true },
      { isWorking: true },
      { view: { agentId: 'child' } },
    ]) {
      const input = band()
      Object.assign(input.props, props)
      expect((await $.ui.render(input)).type).toBe('engine')
    }
  })

  test('waits for a surface and registers once across attached clients', async ($, on) => {
    const { tools, writes } = host(on)
    await $.session.start({ ...session, surface: null, isInteractive: false })
    expect(tools).toEqual([])
    expect((await $.tool.call(call)).deny).toBeDefined()
    for (const surface of ['mobile', 'desktop', 'vscode'] as const)
      await $.session.attach({ surface, clientId: surface })
    expect(tools).toEqual(['suggest_replies'])
    await $.tool.call({ tool, replies: ['Oui', '続けて', 'Café', 'No'] })
    await $.turn.complete(answer)
    for (const surface of ['desktop', 'vscode', 'mobile'] as const) {
      const ui = await $.ui.mount(band(surface))
      expect(await ui.findAll({ type: 'Button' })).toHaveLength(4)
      if (surface === 'mobile') await ui.press({ key: 'reply-1' })
    }
    expect(writes).toEqual(['続けて'])
  })

  test('the latest offer replaces earlier choices and never implies acceptance', async ($, on) => {
    const { writes } = host(on)
    await $.session.start(session)
    await $.tool.call(call)
    await $.tool.call({ tool, replies: ['Tell me more'] })
    await $.turn.complete(answer)
    const ui = await $.ui.mount(band())
    expect(await ui.findAll({ type: 'Button' })).toHaveLength(1)
    await ui.press({ key: 'reply-0' })
    expect(writes).toEqual(['Tell me more'])
  })

  test('recalling history during the response also discards a pending offer', async ($, on) => {
    host(on)
    on('prompt.change', ($, e) => ({ text: e.text }))
    await $.session.start(session)
    await $.tool.call(call)
    await ($.prompt as Composer).change({
      origin: { kind: 'history' },
      text: 'my draft',
      cursor: 8,
    })
    await $.turn.complete(answer)
    expect((await $.ui.render(band())).type).toBe('engine')
  })

  test(
    'disabled mode registers no tool',
    { options: { enabled: false } },
    async ($, on) => {
      const { tools } = host(on)
      await $.session.start(session)
      await $.session.attach({ surface: 'mobile', clientId: 'phone' })
      expect(tools).toEqual([])
    },
  )
})
