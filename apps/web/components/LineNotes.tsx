import type { LineNote } from "@project/domain";

export function LineNotes({ notes, code }: { notes: LineNote[]; code: string }) {
  const lines = code.split("\n");
  return <ul className="space-y-2">{notes.map((note, index) => (
    <li key={index} className="rounded border p-2">
      <details><summary>Lines {note.startLine}–{note.endLine}</summary>
        <pre className="overflow-auto">{lines.slice(note.startLine - 1, note.endLine).map((line, offset) => (note.startLine + offset) + "  " + line).join("\n")}</pre>
      </details>
      <p className="whitespace-pre-wrap">{note.body}</p>
    </li>
  ))}</ul>;
}
