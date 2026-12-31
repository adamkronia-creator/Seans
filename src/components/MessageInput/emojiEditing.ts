export function editorRange(selection: Selection, field: HTMLElement) {
  if (!selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  return field.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
}

// На границе текстового узла или между двумя картинками
// выделяем соседний знак целиком для нативной операции удаления.
export function selectAdjacentEmoji(range: Range, forward: boolean) {
  if (!range.collapsed) return false;
  const node = range.startContainer;
  const offset = range.startOffset;
  let next: Node | null;
  if (node instanceof Text) {
    if (offset !== (forward ? node.length : 0)) return false;
    next = forward ? node.nextSibling : node.previousSibling;
  } else {
    next = node.childNodes[offset - (forward ? 0 : 1)];
  }
  while (next instanceof Text && !next.length) next = forward ? next.nextSibling : next.previousSibling;
  if (!(next instanceof HTMLElement) || !next.classList.contains('composer__inline-emoji')) return false;
  range.selectNode(next);
  return true;
}
