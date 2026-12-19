import type { On } from 'claude-code'

/**
 * Keep the fence tag as highlighter metadata. Code draws plain source
 * when it has no grammar, so the tag never appears as a line of code.
 */
export function register(on: On): void {
  on(
    'ui.render',
    { component: 'CodeBlock', surface: 'terminal', props: { isClosed: true } },
    async ($, e, next) => {
      const { language, source } = e.props
      const drawing = await next(e)

      if (!language || !source || drawing.type !== 'engine') {
        return drawing
      }

      // Code accepts tabs and line breaks, but rejects other controls.
      // Let the host handle those blocks without changing their contents.
      if (/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u.test(source)) {
        return drawing
      }

      const { Code } = await $.ui.resolve(e)
      return Code({ language, source })
    },
  )
}
