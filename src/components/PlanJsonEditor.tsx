import { json } from "@codemirror/lang-json";
import { EditorView } from "@codemirror/view";
import CodeMirror from "@uiw/react-codemirror";
import { useCallback } from "react";

import { useTheme } from "@/hooks/use-theme";

const extensions = [
  json(),
  EditorView.lineWrapping,
  EditorView.theme({
    ".cm-line": { overflowWrap: "anywhere" },
  }),
];

const basicSetup = {
  lineNumbers: true,
  foldGutter: true,
  highlightActiveLine: true,
  autocompletion: false,
};

export default function PlanJsonEditor({
  value,
  onChange,
  readOnly = false,
}: {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
}) {
  const { resolvedTheme } = useTheme();
  const handleChange = useCallback(
    (next: string) => onChange(next),
    [onChange],
  );

  return (
    <CodeMirror
      value={value}
      theme={resolvedTheme}
      height="100%"
      style={{ height: "100%" }}
      extensions={extensions}
      onChange={handleChange}
      editable={!readOnly}
      readOnly={readOnly}
      basicSetup={basicSetup}
    />
  );
}
