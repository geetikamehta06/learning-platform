"use client";

import { useEffect, useRef, useState } from "react";
import { basicSetup } from "codemirror";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { defaultKeymap, indentWithTab } from "@codemirror/commands";
import { python } from "@codemirror/lang-python";

interface EditorProps {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  height?: string;
}

const darkTheme = EditorView.theme({
  "&": { backgroundColor: "#0c0c0e", color: "#e4e4e7", height: "100%" },
  ".cm-content": { fontFamily: "ui-monospace, monospace", fontSize: "14px" },
  ".cm-cursor": { borderLeftColor: "#e4e4e7" },
  ".cm-selectionBackground": { backgroundColor: "#2a2a3a" },
  ".cm-content .cm-activeLine": { backgroundColor: "#2a2a3a" },
  "&.cm focused": { outline: "none" },
  ".cm-gutters": { backgroundColor: "#0c0c0e", border: "none", color: "#52525b" },
});

const lightTheme = EditorView.theme({
  "&": { backgroundColor: "#ffffff", color: "#18181b", height: "100%" },
  ".cm-content": { fontFamily: "ui-monospace, monospace", fontSize: "14px" },
  ".cm-cursor": { borderLeftColor: "#18181b" },
  ".cm-selectionBackground": { backgroundColor: "#e2e8f0" },
  ".cm-content .cm-activeLine": { backgroundColor: "#e2e8f0" },
  "&.cm focused": { outline: "none" },
  ".cm-gutters": { backgroundColor: "#ffffff", border: "none", color: "#a1a1aa" },
});

function isDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

export default function Editor({
  value,
  onChange,
  readOnly = false,
  height = "340px",
}: EditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [dark, setDark] = useState(true);

  // Follow the site theme (ThemeToggle dispatches "theme-change").
  useEffect(() => {
    const sync = () => setDark(isDark());
    sync();
    window.addEventListener("theme-change", sync);
    return () => window.removeEventListener("theme-change", sync);
  }, []);

  useEffect(() => {
    if (!containerRef.current) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        python(),
        dark ? darkTheme : lightTheme,
        keymap.of([...defaultKeymap, indentWithTab]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
        }),
        EditorState.readOnly.of(readOnly),
        EditorView.lineWrapping,
      ],
    });
    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;
    return () => view.destroy();
    // Recreate when the gate unlock (readOnly) or theme flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, dark]);

  // Sync external value changes (e.g. draft restore) without clobbering typing.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
      });
    }
  }, [value]);

  return <div ref={containerRef} style={{ height }} />;
}
