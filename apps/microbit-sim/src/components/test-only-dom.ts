/** Stands in for the page that React's client renderer draws into, for specs that mount components in Node. */

/**
 * The part of a DOM node that React's client renderer touches while it mounts,
 * updates and unmounts components and takes events at its root.
 */
export class StandInNode {
  readonly attributes = new Map<string, string>();
  readonly childNodes: StandInNode[] = [];
  readonly style: Record<string, unknown> = {
    setProperty(name: string, value: string) {
      this[name] = value;
    },
    removeProperty(name: string) {
      delete this[name];
    },
  };
  readonly namespaceURI: string;
  readonly nodeName: string;
  readonly nodeType: number;
  readonly ownerDocument: StandInNode;
  parentNode: StandInNode | null = null;
  textContent = "";
  /** Of the document: the node that has the keyboard. */
  activeElement: StandInNode | null = null;
  /** The selected range of a field, which React keeps through an update. */
  selectionStart = 0;
  selectionEnd = 0;
  /** Of the document: its body, which is the document itself. */
  body: StandInNode = this;
  /** Of the document: its fonts, all of them loaded. */
  readonly fonts = { status: "loaded" };
  readonly offsetWidth = 0;
  private listeners: { type: string; capture: boolean; listener: (event: object) => void }[] = [];

  constructor(name: string, namespace = "http://www.w3.org/1999/xhtml", ownerDocument?: StandInNode, nodeType = 1) {
    this.nodeName = name;
    this.namespaceURI = namespace;
    this.nodeType = nodeType;
    this.ownerDocument = ownerDocument ?? this;
  }

  get tagName(): string {
    return this.nodeName;
  }

  createElement(name: string): StandInNode {
    return new StandInNode(name.toUpperCase(), undefined, this);
  }

  createElementNS(namespace: string, name: string): StandInNode {
    return new StandInNode(name, namespace, this);
  }

  createTextNode(text: string): StandInNode {
    const node = new StandInNode("#text", undefined, this, 3);
    node.textContent = text;
    return node;
  }

  /** The text of a text node, as React changes it. */
  set nodeValue(text: string) {
    this.textContent = text;
  }

  setAttribute(name: string, value: unknown): void {
    this.attributes.set(name, String(value));
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  appendChild(child: StandInNode): void {
    this.insertBefore(child, null);
  }

  insertBefore(child: StandInNode, before: StandInNode | null): void {
    child.parentNode?.removeChild(child);
    child.parentNode = this;
    this.childNodes.splice(before ? this.childNodes.indexOf(before) : this.childNodes.length, 0, child);
  }

  removeChild(child: StandInNode): void {
    this.childNodes.splice(this.childNodes.indexOf(child), 1);
    child.parentNode = null;
    const { activeElement } = this.ownerDocument;
    if (activeElement && child.contains(activeElement)) {
      this.ownerDocument.activeElement = null;
    }
  }

  addEventListener(type: string, listener: (event: object) => void, options: boolean | { capture?: boolean }): void {
    const capture = typeof options === "boolean" ? options : Boolean(options?.capture);
    this.listeners.push({ type, capture, listener });
  }

  removeEventListener(type: string, listener: (event: object) => void, options: boolean | { capture?: boolean }): void {
    const capture = typeof options === "boolean" ? options : Boolean(options?.capture);
    this.listeners = this.listeners.filter(
      (entry) => entry.type !== type || entry.capture !== capture || entry.listener !== listener
    );
  }

  get isConnected(): boolean {
    return this.ownerDocument.contains(this);
  }

  querySelector(selectors: string): StandInNode | null {
    return this.all(selectors)[0] ?? null;
  }

  /** The document of a page has no root element. Each node is its own document's root. */
  get documentElement(): StandInNode {
    return this;
  }

  focus(): void {
    this.ownerDocument.activeElement = this;
  }

  select(): void {}

  setPointerCapture(): void {}

  hasPointerCapture(): boolean {
    return false;
  }

  getBoundingClientRect(): { top: number; width: number; height: number } {
    return { top: 0, width: 400, height: 200 };
  }

  contains(node: StandInNode): boolean {
    return node === this || (node.parentNode !== null && this.contains(node.parentNode));
  }

  /** Whether one of the comma-separated `selectors` is this node's tag, `[attribute]` or `[attribute=value]`. */
  private matches(selectors: string): boolean {
    return selectors.split(", ").some((selector) => {
      const [, name, value] = selector.match(/^\[([\w-]+)(?:=([\w-]+))?\]$/) ?? [];
      return name
        ? this.attributes.has(name) && (value === undefined || this.attributes.get(name) === value)
        : this.nodeName.toLowerCase() === selector;
    });
  }

  closest(selectors: string): StandInNode | null {
    return this.matches(selectors) ? this : (this.parentNode?.closest(selectors) ?? null);
  }

  /** Every descendant that matches `selectors`, in document order. */
  all(selectors: string): StandInNode[] {
    return this.childNodes.flatMap((child) => [...(child.matches(selectors) ? [child] : []), ...child.all(selectors)]);
  }

  /** The text in this node, those of its descendants after its own. */
  get text(): string {
    return this.textContent + this.childNodes.map((child) => child.text).join("");
  }

  /** Every descendant button standing for `id`, in document order. */
  buttons(id: string): StandInNode[] {
    return this.childNodes.flatMap((child) =>
      child.attributes.get("data-board-button") === id ? [child] : child.buttons(id)
    );
  }

  /** Delivers an event of `type` on `target` to the listeners of this node. */
  deliver(type: string, target: StandInNode, fields: object): void {
    const event = { type, target, timeStamp: 0, preventDefault: () => {}, stopPropagation: () => {}, ...fields };
    for (const capture of [true, false]) {
      for (const entry of this.listeners.filter((l) => l.type === type && l.capture === capture)) {
        entry.listener(event);
      }
    }
  }
}

const globals = globalThis as {
  window?: unknown;
  document?: unknown;
  HTMLElement?: unknown;
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

/** Stand in for an empty page, in the window there is or in one of its own, and return an element of it to render into. */
export function openStandInPage(): StandInNode {
  const document = new StandInNode("#document", undefined, undefined, 9);
  globals.document = document;
  globals.HTMLElement = StandInNode;
  globals.window = Object.assign(globals.window ?? {}, {
    document,
    HTMLIFrameElement: class {},
    event: undefined,
    setTimeout,
    clearTimeout,
  });
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.appendChild(container);
  return container;
}

/** Take away what {@link openStandInPage} put in place, and the window with it. */
export function closeStandInPage(): void {
  globals.window = undefined;
  globals.document = undefined;
  globals.HTMLElement = undefined;
  globals.IS_REACT_ACT_ENVIRONMENT = undefined;
}
