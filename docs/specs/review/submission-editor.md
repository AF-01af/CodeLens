---
type: feature
---
# Students write submissions in a language-aware editor

## Why
Students can write and inspect code directly in CodeLens with room for multiple lines and the same editing cues they use in class.

## Where it lives
- `apps/web/components/SubmissionEditor.tsx` — editor and language selector
- `apps/web/components/DashboardActions.tsx` — validation feedback, submission, and deadline state
- [Peer review API](peer-review-api.md) — the existing submission contract, authorization, and persistence

## Behavior
- The editor is at least 420 pixels tall and scrolls internally. It provides line numbers, syntax highlighting, and language-aware indentation.
- While editing, Tab indents the current line or selected lines and Shift+Tab removes indentation. Escape followed immediately by Tab moves focus out of the editor through CodeMirror's built-in escape mechanism. These shortcuts are displayed below the editor and associated with it for screen readers. Read-only source cannot be changed by these shortcuts.
- The language selector offers C++, Python, C, and Java. C++ is the default. A change of language preserves the document and undo history.
- Empty source and source longer than 200,000 characters are rejected. The submission API still receives only the source string.
- The editor is read-only during submission and after the deadline. If the API reports that the assignment is closed, the editor keeps the draft visible in read-only mode.
- Failed requests keep the source available for retry. Successful submission replaces the editor with the submitted-code view. Signed-out users and users without access follow the existing dashboard and submission API rules.

## Examples

| State / input | Behavior |
|---|---|
| Select Python and type a function | The editor displays Python highlighting and indents the function body |
| Switch from Python to Java with code already entered | The same text remains in the editor and Java highlighting applies |
| Try to submit an empty document or 200,001 characters | The form shows a validation message and keeps the editor contents |
| The deadline passes with a draft open | The draft stays visible and editing and submission are disabled |

## Verify
- Run `pnpm test`, `pnpm test:integration`, `pnpm typecheck`, and `pnpm build`.
- Open an assignment as a student, switch through all four languages, and verify that the same source remains visible. In the editor, Tab indents and Shift+Tab unindents without moving focus. Test a multiple-line selection, then press Escape followed by Tab to move to the submit button. Verify read-only source is not modified by Tab.
- Submit a multiline example and compare the stored source with the editor contents. Check a closed assignment and a narrow viewport.

## Constraints & decisions
- CodeMirror provides editing, parsing, and syntax highlighting in the browser. The editor uses CodeMirror’s C/C++ parser for both C and C++.
- Language selection is local to the open editor. Existing submissions and database records require no migration.

## Out of scope
- Execution, compilation, grading, and generated code.
- Saving drafts across page reloads and syntax highlighting in the submitted-code viewer.
