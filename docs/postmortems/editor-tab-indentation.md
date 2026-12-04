# Tab moved focus instead of indenting source code

**Spec:** `docs/specs/review/submission-editor.md`

## Report

Pressing Tab in the submission editor moved browser focus instead of indenting code.

## Expected vs actual

The editor provided language-aware indentation but had no explicit Tab binding.
Browser focus navigation therefore remained the default for that key.

## Root cause

CodeMirror's basic setup omits Tab indentation to avoid trapping keyboard users.
The integration enabled basic setup without adding its optional indentation binding.

## The fix

Register CodeMirror's indentWithTab keymap. Tab indents selected lines and
Shift+Tab unindents. Display the built-in Escape-then-Tab focus escape beneath
the editor and associate the help text with the editor for screen readers.

## Why our defenses missed it

The original manual drill tested Tab navigation but did not require Tab to indent.

## What changed beyond the fix

The editor spec now describes both indentation and keyboard escape. Browser checks
covered multiline indentation, unindentation, focus escape, and unchanged read-only
source. No submissions were created during verification.
