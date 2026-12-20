import type { PromptBox } from 'claude-code'

export function commandToken({ text, cursor }: PromptBox): string {
  return cursor === text.length && /^\/[^/\s]+$/u.test(text)
    ? text.slice(1)
    : ''
}

export function suffixOf(
  box: PromptBox,
  commands: readonly { name: string }[],
): string {
  const token = commandToken(box)
  if (!token) return ''

  const matches = new Set<string>()
  for (const { name } of commands) {
    if (name.startsWith(token)) matches.add(name)
  }
  if (matches.size < 2) return ''

  // Walk code points so names that share only half a surrogate pair
  // never put that half into the editor.
  const [first, ...rest] = matches
  if (!first) return ''
  let end = token.length
  for (const char of first.slice(end)) {
    if (!rest.every(name => name.startsWith(char, end))) break
    end += char.length
  }
  return first.slice(token.length, end)
}
