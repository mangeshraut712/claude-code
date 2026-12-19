# Code fences

A terminal can show an unrecognized language tag on a line above the code.
For example, a `dafny` fence can look like a two-line program beginning with
`dafny`. This optional mod keeps the tag separate from the source.

From the repository root, start a session with the mod.

```sh
claude --plugin-dir mods/code-fences
```

Ask for a fenced Dafny example containing `var x := 1;`. The block should
show only that line. Try a Python fence as well to check highlighting.

The mod passes the original source and language to the terminal’s `Code`
element. The highlighter uses the tag when it recognizes it and draws
plain text otherwise. A first line that happens to match the tag stays
in the source.

This applies to completed, top-level fences in assistant replies. Streaming
and untagged blocks keep their normal display. If another mod returns a
custom drawing, such as a diagram, that drawing takes precedence. The
stored reply and `/copy` keep the original text.

Run the tests with `claude plugin test mods/code-fences`.
