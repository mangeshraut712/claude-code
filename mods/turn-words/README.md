# Localized turn words

This optional mod uses Claude Code's `language` setting for the words shown
while a turn runs and when it finishes. Try it from the repository root.

```sh
claude --plugin-dir mods/turn-words --settings '{"language":"russian"}'
```

The spinner shows **Работаю…** and the completion line starts with **Готово**.
The mod changes only the word on each line. Claude Code still draws the
elapsed time, token counts and completion clock, including the English
labels `for` and `done`.

| Language | Working | Finished |
| --- | --- | --- |
| Russian | Работаю | Готово |
| Spanish | Trabajando | Listo |
| French | En cours | Terminé |
| German | Arbeite | Fertig |
| Portuguese | Trabalhando | Concluído |
| Italian | Elaborazione | Completato |
| Japanese | 処理中 | 完了 |
| Korean | 작업 중 | 완료 |

Use the English or native language name, a two-letter code, or a code with
a two-letter region such as `ru-RU`. Unrecognized languages and missing
settings keep Claude Code's usual words.

The mod preserves words from your `spinnerVerbs` list in both replace and
append modes. With an appended list, a built-in word still gets translated.
Status messages, waiting indicators and other surfaces keep their usual
presentation.

Run the regression tests with
`CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1 claude plugin test mods/turn-words`.
