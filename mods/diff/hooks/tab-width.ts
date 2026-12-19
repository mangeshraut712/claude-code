import type { RenderInput } from 'claude-code'

import { isRecord } from './is-record'

/**
 * Change only the displayed file text. Paths, tool inputs, errors and the
 * original result in the transcript keep their tabs.
 */
function previewOf(tool: string, output: unknown, tab: string): unknown {
  if (!isRecord(output)) return output

  if (tool === 'Read') {
    const file = output.file
    return output.type === 'text' &&
      isRecord(file) &&
      typeof file.content === 'string'
      ? {
          ...output,
          file: { ...file, content: file.content.replaceAll('\t', tab) },
        }
      : output
  }

  if (
    tool === 'Write' &&
    output.type === 'create' &&
    typeof output.content === 'string'
  ) {
    return { ...output, content: output.content.replaceAll('\t', tab) }
  }

  if (!Array.isArray(output.structuredPatch)) return output
  return {
    ...output,
    structuredPatch: output.structuredPatch.map((hunk: unknown) =>
      isRecord(hunk) && Array.isArray(hunk.lines)
        ? {
            ...hunk,
            lines: hunk.lines.map((line: unknown) =>
              typeof line === 'string' ? line.replaceAll('\t', tab) : line,
            ),
          }
        : hunk,
    ),
  }
}

/** Leave an absent or invalid setting to the engine. */
export function tabExpansionOf(width: unknown): string | undefined {
  return typeof width === 'number' &&
    Number.isInteger(width) &&
    width >= 1 &&
    width <= 8
    ? ' '.repeat(width)
    : undefined
}

/** The same result can be drawn separately or inside an expanded tool row. */
export function withPreviewTabs<
  T extends RenderInput<'ToolUse' | 'ToolResult'>,
>(e: T, tab: string): T {
  if (e.props.isErrored) return e
  const output = previewOf(e.props.tool, e.props.output, tab)
  return output === e.props.output ? e : { ...e, props: { ...e.props, output } }
}
