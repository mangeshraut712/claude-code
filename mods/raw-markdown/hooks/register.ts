import type { On, PluginOptions } from 'claude-code'

export function register(on: On, options: PluginOptions): void {
  const settings = {
    rawMarkdown: options.rawMarkdown !== false,
    promptsOnly: options.promptsOnly === true,
  }

  // The host persists the option. Follow the value it actually accepted,
  // including a change made while this transcript is already on screen.
  on(
    'config.set',
    {
      key: [
        'raw-markdown.rawMarkdown',
        'raw-markdown@inline.rawMarkdown',
        'raw-markdown.promptsOnly',
        'raw-markdown@inline.promptsOnly',
      ],
    },
    async ($, e, next) => {
      const result = await next(e)
      const key = e.key.endsWith('.promptsOnly') ? 'promptsOnly' : 'rawMarkdown'
      if (typeof result.value === 'boolean' && settings[key] !== result.value) {
        settings[key] = result.value
        $.ui.invalidate('ui.render')
      }
      return result
    },
  )

  on(
    'ui.render',
    { component: ['UserMessage', 'AssistantMessage'], surface: 'terminal' },
    async ($, e, next) => {
      const drawing = await next(e)
      if (!settings.rawMarkdown || drawing.type !== 'engine') return drawing
      // Preserve the host's sender information for other agents, notifications
      // and summaries. Their text alone does not identify its source.
      const user = e.component === 'UserMessage'
      if (!user && settings.promptsOnly) return drawing
      if (user ? e.props.origin.kind !== 'composer' : e.props.isSummary)
        return drawing
      // Text accepts tabs and newlines. Leave other terminal controls to the host.
      const text = e.props.text.replace(/\r\n/g, '\n')
      if (!text || /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u.test(text))
        return drawing

      const { Box, Text } = await $.ui.resolve(e)
      // Keep the speaker outside the source, including on a braille display.
      const body = Text({ children: [text] })
      if (!user && !e.props.isFirstOfReply) return body
      return Box({
        flexDirection: 'column',
        marginTop: 1,
        children: [
          Text({ bold: true, children: [user ? 'You' : 'Claude'] }),
          body,
        ],
      })
    },
  )
}
