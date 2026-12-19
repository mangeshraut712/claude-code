import type { On } from 'claude-code'

export function register(on: On): void {
  on(
    'prompt.autocomplete',
    { token: /^@(?:[A-Za-z]:[/\\])?[^@#\s:"]+#$/ },
    async ($, e, next) => {
      const rows = await next(e)
      // A completion replaces only the text before the cursor. Leave an
      // existing suffix alone, including a partially typed line range.
      if (/\S/.test(e.text.charAt(e.cursor)) || /[/\\]#$/.test(e.token))
        return rows

      const text = e.token + 'L'
      if (rows.suggestions.some(row => row.text === text)) return rows
      return {
        suggestions: [
          ...rows.suggestions,
          { text, description: 'Add a line or range, e.g. #L42 or #L20-45' },
        ],
      }
    },
  )
}
