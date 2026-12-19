import type { On, PluginOptions } from 'claude-code'
import { directionOf, Navigation } from './navigation.js'

export function register(on: On, options: PluginOptions): void {
  const shortcuts = options.shortcuts
  if (shortcuts !== 'function-keys' && shortcuts !== 'alt-page') return
  let nav = new Navigation()

  on('session.load', async ($, e, next) => {
    const result = await next(e)
    if (result.id !== undefined) nav = new Navigation()
    return result
  })

  on(
    'ui.render',
    {
      component: [
        'UserMessage',
        'AssistantMessage',
        'ToolUse',
        'ToolResult',
        'ToolGroup',
      ],
      surface: 'terminal',
    },
    ($, e, next) => {
      if (e.viewport?.isFullscreen) {
        const isPrompt =
          e.component === 'UserMessage' && e.props.origin.kind === 'composer'
        // A tool call and its result can share a request ID.
        const id = isPrompt ? e.requestId : e.component + ':' + e.requestId
        nav.observe(id, isPrompt, e.props.onScreen?.first)
      }
      return next(e)
    },
  )

  on(
    'ui.key',
    { component: 'Prompt', key: ['f7', 'f8', 'pageup', 'pagedown'] },
    async ($, e, next) => {
      const direction = directionOf(shortcuts, e)
      if (!direction) return next(e)
      const target = nav.move(direction)
      if (target === undefined) return next(e)
      if (target === null) return next({ ...e, action: 'scroll:bottom' })
      const result = await $.ui.scroll({
        to: { requestId: target },
        block: 'start',
      })
      if (result.deny) nav.cancel()
      return {}
    },
  )
}
