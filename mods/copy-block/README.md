# Copy a code block

Load this optional mod from the repository root in a Claude Code terminal that
supports function hooks.

```sh
claude --plugin-dir mods/copy-block
```

Click **Copy code** below a completed block. The button uses the source supplied
by the terminal, so wrapping, syntax colours and layout padding stay out of the
clipboard. The mod adds no newline and runs no code. Review commands before
pasting them into a shell.

For keyboard access, type `/copy-block 2` to copy the second fenced block in
the latest assistant message. Type `/copy-block` alone to list block numbers
and line counts. The built-in `/copy` keeps its usual behaviour.

## Scope

- The button needs a terminal with mouse support. It appears on ordinary
  top-level code blocks delivered by Claude Code's `CodeBlock` hook. The
  host skips blocks over 20,000 characters. Custom drawings from other mods
  are left alone.
- The command reads only the newest transcript row when invoked. It counts
  closed backtick and tilde fences with up to three leading spaces, in source
  order. It handles plain fenced text, without parsing Markdown containers
  such as lists or quotes. Use the button when other mods rewrite the reply.
- Empty blocks and text containing terminal controls or directional overrides
  are unavailable. Tabs, blank lines and indentation are preserved. Neither
  rendering nor listing blocks requests a clipboard write.
- Both actions use the terminal's clipboard service. A terminal may silently
  ignore OSC 52 clipboard requests, so its success indication can be optimistic.

## Tests

```sh
CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 claude plugin test mods/copy-block
```

The tests intercept clipboard requests and check the text and destination.
