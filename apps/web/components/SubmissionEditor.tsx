"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Compartment, EditorState } from "@codemirror/state";
import { indentWithTab } from "@codemirror/commands";
import { keymap } from "@codemirror/view";
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { python } from "@codemirror/lang-python";
import { basicSetup, EditorView } from "codemirror";

const languages = {
  "C++": cpp(),
  Python: python(),
  C: cpp(),
  Java: java(),
  JavaScript: javascript(),
  TypeScript: javascript({ typescript: true }),
};
export type Language = keyof typeof languages;

const theme = EditorView.theme({
  "&": { height: "clamp(420px, 54vh, 720px)", fontSize: "14px" },
  "&.cm-focused": { outline: "none" },
  ".cm-content": { padding: "12px 0" },
  ".cm-line": { padding: "0 12px" },
  ".cm-gutters": { backgroundColor: "#f8fafc", color: "#475569" },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 8px 0 12px" },
  ".cm-scroller": { overflow: "auto" },
});

export function SubmissionEditor({ code, onChange, readOnly, language, onLanguageChange }: {
  code: string;
  onChange: (code: string) => void;
  readOnly: boolean;
  language: Language;
  onLanguageChange: (language: Language) => void;
}) {
  const labelId = useId();
  const helpId = useId();
  const container = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView | null>(null);
  const [languageConfig] = useState(() => new Compartment());
  const [readOnlyConfig] = useState(() => new Compartment());

  useEffect(() => {
    const view = new EditorView({
      parent: container.current!,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab]),
        theme,
        languageConfig.of([]),
        readOnlyConfig.of([]),
        EditorView.contentAttributes.of({
          "aria-labelledby": labelId,
          "aria-describedby": helpId,
          "aria-required": "true",
          autocapitalize: "off",
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange(update.state.doc.toString());
        }),
      ],
    });

    editor.current = view;
    return () => {
      editor.current = null;
      view.destroy();
    };
  }, [labelId, helpId, languageConfig, onChange, readOnlyConfig]);

  useEffect(() => {
    editor.current?.dispatch({
      effects: [
        languageConfig.reconfigure(languages[language]),
        readOnlyConfig.reconfigure(EditorState.readOnly.of(readOnly)),
      ],
    });
  }, [language, languageConfig, readOnly, readOnlyConfig]);

  useEffect(() => {
    const view = editor.current;
    if (view && view.state.doc.toString() !== code) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } });
    }
  }, [code]);

  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-indigo-600 focus-within:ring-1 focus-within:ring-indigo-600">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2">
        <span id={labelId} className="text-sm font-semibold text-slate-900">Source code</span>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          Language
          <select
            disabled={readOnly}
            value={language}
            onChange={(event) => onLanguageChange(event.target.value as Language)}
            className="rounded-md border border-slate-300 bg-white px-2 py-1 font-medium"
          >
            {Object.keys(languages).map((option) => <option key={option}>{option}</option>)}
          </select>
        </label>
      </div>
      <div ref={container} className="min-h-[420px]" />
      <p id={helpId} className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-600">Tab to indent · Shift+Tab to unindent · Escape, then Tab to leave the editor</p>
    </div>
  );
}
