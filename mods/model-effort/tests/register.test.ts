import type { CommandRunInput, ConfigRow } from 'claude-code'
import { describe, expect, mock, test, tier } from 'claude-code/testing'

tier('user')

const command: CommandRunInput = {
  command: 'model',
  args: 'opus high',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: true, columns: 100 },
}

const model: ConfigRow = {
  key: 'model',
  label: 'Model',
  options: ['default', 'opus', 'sonnet'],
  kind: 'choice',
  value: 'opus',
  provider: { plugin: 'engine', tier: 'core' },
  isLocked: false,
}

describe('register', () => {
  test('runs the model first and preserves its native result', async ($, on) => {
    const clock = mock.clock(on)
    const calls: string[] = []
    on('command.run', ($, e) => {
      calls.push(e.command + ' ' + e.args)
      return { ref: 1 }
    })
    on('config.list', () => ({ value: [model] }))
    expect(await $.command.run(command)).toEqual({ ref: 1 })
    await clock.settle()
    expect(calls).toEqual(['model opus', 'effort high'])
  })

  test('supports all levels and the explicit flag', async ($, on) => {
    const clock = mock.clock(on)
    const calls: string[] = []
    on('command.run', ($, e) => {
      calls.push(e.command + ' ' + e.args)
      return { ref: 1 }
    })
    on('config.list', () => ({ value: [{ ...model, value: 'sonnet' }] }))
    for (const level of ['low', 'medium', 'high', 'xhigh', 'max', 'auto']) {
      calls.length = 0
      await $.command.run({ ...command, args: 'sonnet  --effort ' + level })
      await clock.settle()
      expect(calls).toEqual(['model sonnet', 'effort ' + level])
    }
  })

  test('leaves the picker, single names and other origins alone', async ($, on) => {
    const calls: string[] = []
    on('command.run', ($, e) => {
      calls.push(e.args)
      return { text: 'native' }
    })
    for (const args of ['', 'opus', 'claude-sonnet-4-6', 'high']) {
      expect(await $.command.run({ ...command, args })).toEqual({
        text: 'native',
      })
    }
    await $.command.run({ ...command, origin: { kind: 'sdk' } })
    await $.command.run({
      ...command,
      origin: { kind: 'plugin', name: 'other' },
    })
    expect(calls).toEqual([
      '',
      'opus',
      'claude-sonnet-4-6',
      'high',
      'opus high',
      'opus high',
    ])
  })

  test('a typo never becomes a saved model name', async ($, on) => {
    const calls: string[] = []
    on('command.run', ($, e) => {
      calls.push(e.args)
      return {}
    })
    for (const args of [
      'opus hgh',
      'opus --effort',
      'opus high extra',
      'opus high\n/clear',
    ]) {
      const result = await $.command.run({ ...command, args })
      expect(result.text).toContain('Usage')
    }
    expect(calls).toEqual([])
  })

  test('does not change effort when the requested model is inactive', async ($, on) => {
    const clock = mock.clock(on)
    const calls: string[] = []
    const notes: string[] = []
    on('command.run', ($, e) => {
      calls.push(e.command + ' ' + e.args)
      return { ref: 1 }
    })
    on('config.list', () => ({ value: [{ ...model, value: 'sonnet' }] }))
    on('ui.log', ($, e) => {
      notes.push(e.text)
      return { value: undefined }
    })
    await $.command.run(command)
    await clock.settle()
    expect(calls).toEqual(['model opus'])
    expect(notes.length).toBe(1)
  })

  test('accepts normalized aliases and the default choice label', async ($, on) => {
    const clock = mock.clock(on)
    const calls: string[] = []
    let value = 'opus'
    on('config.list', () => ({ value: [{ ...model, value }] }))
    on('command.run', ($, e) => {
      calls.push(e.command + ' ' + e.args)
      return { ref: 1 }
    })
    await $.command.run({ ...command, args: 'Opus max' })
    await clock.settle()
    value = 'Default (recommended)'
    await $.command.run({ ...command, args: 'default auto' })
    await clock.settle()
    expect(calls).toEqual([
      'model Opus',
      'effort max',
      'model default',
      'effort auto',
    ])
  })

  test('a command answered by another hook never triggers effort', async ($, on) => {
    const clock = mock.clock(on)
    const calls: string[] = []
    on('command.run', ($, e) => {
      calls.push(e.command + ' ' + e.args)
      return { text: 'Model change refused' }
    })
    on('config.list', () => ({ value: [model] }))
    expect(await $.command.run(command)).toEqual({
      text: 'Model change refused',
    })
    await clock.settle()
    expect(calls).toEqual(['model opus'])
  })

  test('reports when queuing the effort command fails', async ($, on) => {
    const clock = mock.clock(on)
    const notes: string[] = []
    on('command.run', ($, e) => {
      if (e.command === 'effort') throw new Error('command unavailable')
      return { ref: 1 }
    })
    on('config.list', () => ({ value: [model] }))
    on('ui.log', ($, e) => {
      notes.push(e.text)
      return { value: undefined }
    })
    await $.command.run(command)
    await clock.settle()
    expect(notes.join('')).toContain('/effort status')
  })
})
