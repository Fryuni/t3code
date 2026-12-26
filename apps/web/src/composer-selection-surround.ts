import { AllSelection, TextSelection, type Transaction } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

import { selectionInOneCodeBlock } from "@t3tools/client-runtime/composer-editor/code-block";
import { selectionTouchesMentionBoundary } from "@t3tools/client-runtime/composer-editor/mentions";
import { MARKDOWN_SOURCE_MARK } from "@t3tools/client-runtime/composer-editor/rich-text";
import {
  flatToMarkdown,
  pmToFlat,
  serializeEditorDoc,
  surroundSelectionWithMark,
} from "@t3tools/client-runtime/composer-editor/rich-text-doc";

const SURROUND_CLOSE: Record<string, string> = {
  "(": ")",
  "[": "]",
  "{": "}",
  "'": "'",
  '"': '"',
  "“": "”",
  "`": "`",
  "<": ">",
  "«": "»",
  "*": "*",
  _: "_",
};

/** Surrounds selected plain text with a matching quote, bracket, or formatting marker. */
export function surroundComposerSelection(
  view: Pick<EditorView, "state" | "dispatch" | "composing">,
  inputFrom: number,
  inputTo: number,
  text: string,
  defaultTransaction: () => Transaction,
) {
  // Composition replaces provisional text, sometimes after composing turns
  // false. Its replacement range is not a user selection to surround.
  if (view.composing || text.length !== 1) return false;
  const closer = SURROUND_CLOSE[text];
  const { selection } = view.state;
  const textSelection =
    selection instanceof AllSelection
      ? TextSelection.between(selection.$from, selection.$to)
      : selection;
  // Compose preedit updates replace a range even without a user selection.
  // After Select All, a key press reports the document's range and a DOM edit the text's.
  if (
    !closer ||
    !(textSelection instanceof TextSelection) ||
    textSelection.empty ||
    ![selection, textSelection].some((range) => range.from === inputFrom && range.to === inputTo)
  ) {
    return false;
  }
  const { from, to } = textSelection;
  // A final DOM replacement can retain the pre-composition selection after
  // compositionend. ProseMirror keeps its composition id on the default edit.
  if (defaultTransaction().getMeta("composition") != null) return false;
  // Never wrap chips or other atoms, and never wrap styled text: the
  // default replace keeps marks intact, wrapping would drop them. Shown
  // Markdown source is plain text, so typed delimiters wrap it.
  let touchesSpecial = false;
  view.state.doc.nodesBetween(from, to, (node) => {
    if (
      (node.isAtom && node.isInline && !node.isText) ||
      (node.isText && node.marks.some((mark) => mark.type.name !== MARKDOWN_SOURCE_MARK))
    ) {
      touchesSpecial = true;
      return false;
    }
    return true;
  });
  if (touchesSpecial) return false;
  if (!selectionInOneCodeBlock({ selection: textSelection })) {
    const map = serializeEditorDoc(view.state.doc);
    const startMd = flatToMarkdown(map, pmToFlat(map, from));
    const endMd = flatToMarkdown(map, pmToFlat(map, to));
    if (selectionTouchesMentionBoundary(map.value, startMd, endMd)) return false;
  }
  const markTr = surroundSelectionWithMark(view.state, from, to, text);
  if (markTr) {
    view.dispatch(markTr);
    return true;
  }
  const tr = view.state.tr.insertText(closer, to).insertText(text, from);
  tr.setSelection(TextSelection.create(tr.doc, from + text.length, to + text.length));
  view.dispatch(tr);
  return true;
}
