# Complete slash commands by prefix

This optional terminal mod implements the Tab behavior requested in
[#112231](https://github.com/anthropics/claude-code/issues/112231).
Try it from the repository root for one session with
`claude --plugin-dir ./mods/command-prefix`.

If you have `/commit-message` and `/commit-staged`, type `/commi` and press
Tab. The prompt becomes `/commit-` with both choices still available.
Type `m` and press Tab to complete `/commit-message`, or press Tab again
immediately to accept the highlighted row. Moving the selection with Up
or Down before pressing Tab also accepts the chosen row.

The mod handles plain Tab only when it is bound to accept a completion
and the entire draft is a slash command with the cursor at its end. It
uses case-sensitive prefixes of distinct names from `$.command.list()`.
Fuzzy matches can still appear in the menu. They do not shorten the prefix.
A single match, an exact command, a token that cannot be extended, command
arguments and file mentions keep their native behavior.

The mod inserts only the missing characters. It never submits a command.
Restart without the plugin flag to restore normal Tab behavior.

Run `claude plugin test mods/command-prefix` for the prefix tests.
To check key handling, try the example above with two project commands
that share a prefix. Check both Tab twice and Down followed by Tab.
