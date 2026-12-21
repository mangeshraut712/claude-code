import type { On, PluginOptions } from 'claude-code'
import { directionOf, Navigation } from './navigation.js'

export function register(on: On, options: PluginOptions): void {
  const shortcuts =
    options.shortcuts === 'function-keys' || options.shortcuts === 'alt-page'
      ? options.shortcuts
      : 'off'
  const lastPrompt =
    options.lastPrompt === 'f6' || options.lastPrompt === 'alt-end'
      ? options.lastPrompt
      : 'off'
  if (shortcuts === 'off' && lastPrompt === 'off') return
  let nav = new Navigation()

  on('session.load', async ($, e, next) => {
    const result = await next(e)
    if (result.id !== undefined) nav = new Navigation()
    return result
  })

  on(
    'ui.render',
    {
      // Only relative navigation needs the position of other rows.
      component: [
        'UserMessage',
        ...(shortcuts === 'off'
          ? []
          : (['AssistantMessage', 'ToolUse', 'ToolResult', 'ToolGroup'] as const)),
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

  const keys: string[] = []
  if (lastPrompt === 'f6') keys.push('f6')
  if (lastPrompt === 'alt-end') keys.push('end')
  if (shortcuts === 'function-keys') keys.push('f7', 'f8')
  if (shortcuts === 'alt-page') keys.push('pageup', 'pagedown')
  on(
    'ui.key',
    { component: 'Prompt', key: keys },
    async ($, e, next) => {
      const direction = directionOf(shortcuts, e, lastPrompt)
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
