// Minimal, dependency-free XML parser for WebDAV/CalDAV multistatus responses.
// React Native has no DOMParser, and we only need element names (namespace
// prefixes stripped), text content and a tree. Good enough for CalDAV.

export interface XNode {
  name: string; // local name, prefix stripped (e.g. "href", "calendar-data")
  attrs: Record<string, string>;
  children: XNode[];
  text: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e] ?? m;
  });
}

const localName = (qname: string) => {
  const i = qname.indexOf(':');
  return i >= 0 ? qname.slice(i + 1) : qname;
};

function parseAttrs(src: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) out[m[1]] = decodeEntities(m[3] ?? m[4] ?? '');
  return out;
}

export function parseXml(src: string): XNode {
  const root: XNode = { name: '#root', attrs: {}, children: [], text: '' };
  const stack: XNode[] = [root];
  const re =
    /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<\/\s*([^\s>]+)\s*>|<([^\s/>!?]+)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[1] !== undefined) top.text += m[1];
    else if (m[2] !== undefined) {
      if (stack.length > 1) stack.pop();
    } else if (m[3] !== undefined) {
      const node: XNode = { name: localName(m[3]), attrs: parseAttrs(m[4] || ''), children: [], text: '' };
      top.children.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6] !== undefined) top.text += decodeEntities(m[6]);
  }
  return root;
}

/** All descendants (depth-first) with the given local name. */
export function findAll(node: XNode, name: string, out: XNode[] = []): XNode[] {
  for (const c of node.children) {
    if (c.name === name) out.push(c);
    findAll(c, name, out);
  }
  return out;
}

export function find(node: XNode | undefined, name: string): XNode | undefined {
  if (!node) return undefined;
  for (const c of node.children) {
    if (c.name === name) return c;
    const r = find(c, name);
    if (r) return r;
  }
  return undefined;
}

export const textOf = (node: XNode | undefined): string => (node ? node.text.trim() : '');

export interface DavResponse {
  href: string;
  props: Record<string, XNode>; // only props with a 2xx propstat status
}

/** Flatten a DAV:multistatus body into hrefs + their successfully returned props. */
export function parseMultistatus(body: string): DavResponse[] {
  const root = parseXml(body);
  return findAll(root, 'response').map((r) => {
    // Keep hrefs exactly as the server sent them: servers compare them literally.
    const href = textOf(r.children.find((c) => c.name === 'href'));
    const props: Record<string, XNode> = {};
    for (const ps of r.children.filter((c) => c.name === 'propstat')) {
      const status = textOf(ps.children.find((c) => c.name === 'status'));
      if (status && !/\s2\d\d\s/.test(status + ' ')) continue;
      const prop = ps.children.find((c) => c.name === 'prop');
      for (const p of prop?.children ?? []) props[p.name] = p;
    }
    return { href, props };
  });
}
