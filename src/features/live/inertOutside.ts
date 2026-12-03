/**
 * Makes everything outside `keep` inert, as a modal dialog does: every sibling of `keep` and
 * of each of its ancestors, up to the children of <body>. Inert content takes no focus, no
 * click and leaves the accessibility tree, its live regions included. Returns the function
 * that gives back exactly what it took; an element that was inert already stays inert.
 */
export function inertOutside(keep: Element): () => void {
  const changed: Element[] = [];
  let node: Element = keep;

  while (node.parentElement !== null && node !== node.ownerDocument.body) {
    for (const sibling of node.parentElement.children) {
      if (sibling !== node && !sibling.hasAttribute('inert')) {
        sibling.setAttribute('inert', '');
        changed.push(sibling);
      }
    }
    node = node.parentElement;
  }
  return () => {
    for (const element of changed) {
      element.removeAttribute('inert');
    }
  };
}
