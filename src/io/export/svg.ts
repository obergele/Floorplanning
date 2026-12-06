import type { Point } from '../../geometry/vec'

/** An SVG element as plain data, so that exports can be built and tested without a browser. */
export interface SvgNode {
  tag: string
  attrs: Record<string, string | number | undefined>
  children: (SvgNode | string)[]
}

export function el(
  tag: string,
  attrs: SvgNode['attrs'] = {},
  ...children: (SvgNode | string | null | false)[]
): SvgNode {
  return {
    tag,
    attrs,
    children: children.filter((c): c is SvgNode | string => c !== null && c !== false),
  }
}

/** A number with at most three decimals (a micrometre on paper), never -0. */
export const num = (n: number): string => String(Math.round(n * 1000) / 1000 + 0)

export const pointsAttr = (points: readonly Point[]): string =>
  points.map((p) => `${num(p.x)},${num(p.y)}`).join(' ')

const escapeText = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const escapeAttr = (s: string): string => escapeText(s).replace(/"/g, '&quot;')

/** SVG markup. Number attributes are written with num(); strings, such as transforms, as given. */
export function renderSvg(node: SvgNode): string {
  const attrs = Object.entries(node.attrs)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .map(
      ([key, value]) => ` ${key}="${typeof value === 'number' ? num(value) : escapeAttr(value)}"`,
    )
    .join('')
  if (node.children.length === 0) return `<${node.tag}${attrs}/>`
  const inner = node.children
    .map((child) => (typeof child === 'string' ? escapeText(child) : renderSvg(child)))
    .join('')
  return `<${node.tag}${attrs}>${inner}</${node.tag}>`
}

/** Every node, depth first, that passes the test. */
export function findAll(node: SvgNode, test: (n: SvgNode) => boolean): SvgNode[] {
  const found = test(node) ? [node] : []
  for (const child of node.children) {
    if (typeof child !== 'string') found.push(...findAll(child, test))
  }
  return found
}

/** All text inside a node, concatenated. */
export const textOf = (node: SvgNode): string =>
  node.children.map((c) => (typeof c === 'string' ? c : textOf(c))).join('')
