import type { EngineInterface, On } from 'claude-code'

// Reject terminal controls and bidirectional overrides. Never strip text
// to make an otherwise unsupported block look copyable.
function canCopy(source: string): boolean {
  return (
    source.length > 0 &&
    !/\r(?!\n)|[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(
      source,
    )
  )
}

// Render requests are cached by content, so counting them would lose repeated
// blocks and depend on scrolling. Count complete fences in the reply instead.
function blocksOf(text: string): string[] {
  const blocks: string[] = []
  const lines = text.split('\n')
  let fence = ''
  let start = 0
  for (const [i, line] of lines.entries()) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(
      line.endsWith('\r') ? line.slice(0, -1) : line,
    )
    if (!marker) continue
    const [, run = '', info = ''] = marker
    if (!fence) {
      if (run[0] === '`' && info.includes('`')) continue
      fence = run
      start = i + 1
    } else if (run.startsWith(fence) && !info.trim()) {
      // The newline introducing the closing fence is a delimiter. Keep
      // intentional blank lines and all indentation inside the fence.
      const body = lines.slice(start, i).join('\n')
      blocks.push(body.endsWith('\r') ? body.slice(0, -1) : body)
      fence = ''
    }
  }
  return blocks
}

async function copy($: EngineInterface, text: string): Promise<string> {
  const result = await $.ui
    .copy({ text, surface: 'terminal' })
    .catch(() => null)
  return result?.isCopied ? 'Copied code' : 'Could not copy code'
}

export function register(on: On): void {
  on(
    'ui.render',
    { component: 'CodeBlock', surface: 'terminal', props: { isClosed: true } },
    async ($, e, next) => {
      const { source } = e.props
      const drawing = await next(e)
      if (!canCopy(source) || drawing.type !== 'engine') return drawing
      const { Box, Button } = await $.ui.resolve(e)
      return Box({
        flexDirection: 'column',
        children: [
          drawing,
          Button({
            key: 'copy',
            label: 'Copy code',
            onPress: async () => {
              $.ui.toast(await copy($, source))
            },
          }),
        ],
      })
    },
  )

  on('session.start', async ($, e, next) => {
    if (e.surface === 'terminal') {
      await $.command.register({
        name: 'copy-block',
        description:
          'List code blocks in the latest reply or copy one by number',
        argumentHint: '[number]',
        isTerminalOnly: true,
      })
    }
    return next(e)
  })

  on('command.run', { command: 'copy-block' }, async ($, e) => {
    const show = (text: string) => ({ text, isTextDisplayOnly: true as const })
    if (e.origin.kind !== 'composer')
      return show('Run /copy-block at the terminal prompt.')
    const arg = e.args.trim()
    if (arg && !/^[1-9]\d*$/.test(arg))
      return show('Usage: /copy-block [number]')
    const rows = await $.session.messages({ last: 1 }).catch(() => null)
    if (!rows || 'deny' in rows) return show('Cannot read the latest reply.')
    const row = rows[0]
    const blocks = row?.role === 'assistant' ? blocksOf(row.text) : []
    if (!blocks.length)
      return show('No complete code blocks in the latest reply.')
    if (!arg) {
      return show(
        blocks
          .map((block, i) => {
            const lines = block.split('\n').length
            return `/copy-block ${i + 1} — ${canCopy(block) ? lines + (lines === 1 ? ' line' : ' lines') : 'unavailable'}`
          })
          .join('\n'),
      )
    }
    const block = blocks[Number(arg) - 1]
    if (block === undefined)
      return show('No such block. Run /copy-block to list blocks.')
    if (!canCopy(block))
      return show(
        'Cannot copy empty code or code containing control characters.',
      )
    return show(await copy($, block))
  })
}
