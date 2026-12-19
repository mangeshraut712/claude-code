# Suggested replies

This optional mod lets Claude offer one to four replies above the prompt
after finishing an answer. Click a reply to edit it. In the terminal you
can also press Ctrl+X then Tab to focus the buttons and use A through D
in order. Only Enter sends your draft. Typing your own reply dismisses
the buttons, including when you start with a number.

From the repository root, run

    claude --plugin-dir mods/next-replies

Try asking Claude to “Explain this change, then use suggest_replies to
offer ‘Show the diff’ and ‘Run tests’.” The model chooses whether to use
the tool. The tool returns immediately and does not imply approval.
Pending replies disappear if the turn fails or is interrupted. Starting
another turn, including a queued message, clears previous choices.

The mod uses the host's AbovePrompt buttons and prompt editor. Attached
clients need support for both to use the buttons. Headless sessions
without a client receive no tool. The mod keeps the labels in memory
for the current turn. The tool call itself appears in the transcript.

To turn it off, start without the mod or set **Show suggested replies**
to off in the plugin settings. To check the setting for one run, use

    claude --plugin-dir mods/next-replies --settings '{"pluginConfigs":{"next-replies":{"options":{"enabled":false}}}}'

Run the regression tests with

    CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 claude plugin test mods/next-replies
