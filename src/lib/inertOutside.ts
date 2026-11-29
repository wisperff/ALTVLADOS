type InertLease = { owners: number; value: string | null };

const leases = new WeakMap<HTMLElement, InertLease>();
const excluded = 'dialog, script, style, link, meta, noscript, template';

function acquire(element: HTMLElement) {
  const current = leases.get(element);
  if (current) {
    current.owners++;
    return;
  }
  const value = element.getAttribute('inert');
  if (value === null) element.setAttribute('inert', '');
  leases.set(element, { owners: 1, value });
}

function release(element: HTMLElement) {
  const current = leases.get(element);
  if (!current || --current.owners > 0) return;
  leases.delete(element);
  if (element.getAttribute('inert') === current.value) return;
  if (current.value === null) element.removeAttribute('inert');
  else element.setAttribute('inert', current.value);
}

/** Isolate a custom modal without explicitly making native dialogs inert. */
export function inertOutside(layer: HTMLElement): () => void {
  const doc = layer.ownerDocument;
  const view = doc.defaultView as (Window & typeof globalThis) | null;
  if (!view || layer === doc.body || !doc.body?.contains(layer)) return () => {};

  const owned = new Set<HTMLElement>();
  let active = true;
  let observer: MutationObserver | undefined;

  const refresh = () => {
    if (!active) return;
    const targets = new Set<HTMLElement>();
    const parents: Element[] = [];
    if (doc.body.contains(layer)) {
      let branch: Element = layer;
      while (branch !== doc.body && branch.parentElement) {
        const parent = branch.parentElement;
        parents.push(parent);
        for (const sibling of parent.children) {
          if (sibling !== branch && sibling instanceof view.HTMLElement && !sibling.matches(excluded)) {
            targets.add(sibling);
          }
        }
        branch = parent;
      }
    }

    for (const element of owned) {
      if (!targets.has(element)) {
        release(element);
        owned.delete(element);
      }
    }
    for (const element of targets) {
      if (!owned.has(element)) {
        acquire(element);
        owned.add(element);
      }
    }
    // Existing inert subtrees already cover their newly added descendants.
    observer?.disconnect();
    for (const parent of parents) observer?.observe(parent, { childList: true });
  };

  if (typeof view.MutationObserver === 'function') observer = new view.MutationObserver(refresh);
  refresh();

  return () => {
    if (!active) return;
    active = false;
    observer?.disconnect();
    for (const element of owned) release(element);
    owned.clear();
  };
}
