import type { On, PromptDecoration, PromptPaintArgs } from 'claude-code'
import type { Engine, EngineCall } from 'claude-code/testing'

export async function terminal(
  $: Engine,
  on: On,
  options: {
    theme?: string
    file?: string | null
    dir?: string
    interactive?: boolean
    decorations?: PromptDecoration[]
  } = {},
) {
  const reads: string[] = []
  const paints: PromptPaintArgs[] = []
  const provider = { plugin: 'engine', tier: 'core' } as const
  const theme = options.theme ?? 'custom:spring'
  const file =
    options.file === undefined
      ? '{"overrides":{"promptText":"#00ff7f"}}'
      : options.file
  // The test engine dispatches these two events but EventCalls.prompt omits them.
  const prompt = $.prompt as Engine['prompt'] & {
    edit: EngineCall<'prompt.edit'>
    change: EngineCall<'prompt.change'>
  }
  let current = ''
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('config.list', () => ({
    value: [
      {
        key: 'theme',
        label: 'Theme',
        kind: 'choice',
        value: theme,
        provider,
        isLocked: false,
      },
    ],
  }))
  on('config.set', ($, e) =>
    e.value === 'locked' ? { deny: 'Managed' } : { value: e.value },
  )
  on('env.get', ($, e) => ({
    value:
      e.name === 'HOME'
        ? '/home/me'
        : e.name === 'CLAUDE_CONFIG_DIR'
          ? options.dir
          : undefined,
  }))
  on('fs.read', ($, e) => {
    reads.push(e.path)
    return file === null ? { deny: 'Unavailable' } : { value: file }
  })
  on('prompt.edit', ($, e) => ({
    text: e.text.slice(0, e.start) + e.inputText + e.text.slice(e.end),
    cursor: e.start + e.inputText.length,
    ...(options.decorations && { decorations: options.decorations }),
  }))
  on('prompt.change', ($, e) => ({ text: e.text }))
  on('prompt.read', () => ({
    value: { text: current, cursor: current.length },
  }))
  on('prompt.paint', ($, e) => {
    paints.push(e)
    return { value: { isPainted: true, text: current, cursor: current.length } }
  })

  const isInteractive = options.interactive ?? true
  await $.session.start({
    cwd: '/repo',
    surface: isInteractive ? 'terminal' : null,
    isInteractive,
  })
  return {
    reads,
    paints,
    edit: (inputText: string, text = '', start = 0, end = start) =>
      prompt.edit({
        text,
        cursor: start,
        start,
        end,
        inputText,
        origin: { kind: 'composer' },
      }),
    recall(text: string, box = text) {
      current = box
      return prompt.change({
        text,
        cursor: text.length,
        origin: { kind: 'history' },
      })
    },
    set: (value: string) =>
      $.config.set({
        key: 'theme',
        value,
        previous: theme,
        provider,
        origin: { kind: 'composer' },
      }),
  }
}
