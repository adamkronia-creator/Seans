// Для текстовых полей, добавленных при навигации. Учитываем явно заданные атрибуты.
const FIELDS = 'textarea, input:not([type]), input:is([type=text], [type=search], [type=tel], [type=url], [type=email])';

let seq = 0;

function mark(field: Element) {
  if (field.hasAttribute('data-autofill-off')) return;
  field.setAttribute('data-autofill-off', '');
  if (!field.hasAttribute('autocomplete')) field.setAttribute('autocomplete', 'off');
  if (!field.hasAttribute('name')) field.setAttribute('name', `f-${++seq}`);
  field.setAttribute('data-form-type', 'other');
  field.setAttribute('data-lpignore', 'true');
  field.setAttribute('data-1p-ignore', 'true');
}

export function installNoAutofill() {
  const scan = (root: ParentNode) => root.querySelectorAll(FIELDS).forEach(mark);
  scan(document);
  new MutationObserver((records) => {
    for (const record of records) {
      record.addedNodes.forEach((node) => {
        if (!(node instanceof Element)) return;
        if (node.matches(FIELDS)) mark(node);
        scan(node);
      });
    }
  }).observe(document.body, { childList: true, subtree: true });
}
