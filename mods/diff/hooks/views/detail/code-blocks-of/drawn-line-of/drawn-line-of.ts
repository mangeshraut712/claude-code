import Layout from '../../../layout'

const MARKED_TAB = '→'.padEnd(Layout.TAB_WIDTH)

/**
 * Keep the diff marker, including a context line's leading space. Mark
 * whitespace only in the displayed content, before measuring and splitting
 * it, so a tab still occupies the same number of columns.
 */
export function drawnLineOf(line: string, showWhitespace = false) {
  const marker = line.slice(0, 1)
  const body = line.slice(1)

  if (showWhitespace) {
    const marked = body.replaceAll(' ', '·').replaceAll('\t', MARKED_TAB)

    return marker + Layout.sanitizeLine(marked)
  }

  return marker + body.split('\t').map(Layout.sanitizeLine).join('\t')
}
