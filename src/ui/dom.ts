type Child = Node | string;
type Props = Record<string, string | number | boolean | (() => void)>;

export type Make = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props,
  ...children: Child[]
) => HTMLElementTagNameMap[K];

/** Makes elements for one document. Text always goes in as text, never as HTML. */
export function maker(doc: Document): Make {
  return (tag, props = {}, ...children) => {
    const node = doc.createElement(tag);
    for (const [name, value] of Object.entries(props)) {
      if (typeof value === 'function') node.addEventListener(name, value);
      else if (value === true) node.setAttribute(name, '');
      else if (value !== false) node.setAttribute(name, String(value));
    }
    node.append(...children);
    return node;
  };
}
