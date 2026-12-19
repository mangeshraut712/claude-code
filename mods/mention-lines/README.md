# Line selectors for file mentions

Claude Code already understands line selectors. For example, type
`Explain @src/auth.ts#L42` to include one line, or
`Explain @src/auth.ts#L20-45` to include lines 20 through 45.
Line numbers start at 1 and both ends of a range are included.

This optional mod adds a suggestion for the selector. From this repository,
run `claude --plugin-dir mods/mention-lines`. In the prompt, type a file
mention followed by `#`, for example `@README.md#`. Highlight the
`@README.md#L` suggestion with the arrow keys and press Tab. Type
`1-5` to finish the range, then complete your question and press Enter.

The mod only suggests text for an unquoted path in a single token. It
doesn't check whether the file exists. Claude Code handles reading the
file and attaching the selected lines when you submit the prompt.

Run the tests with `claude plugin test mods/mention-lines`.
