import { describe, expect, it } from 'vitest'
import { el, findAll, num, pointsAttr, renderSvg, textOf } from './svg'

describe('svg builder', () => {
  it('renders escaped text and attributes, and leaves out undefined attributes', () => {
    const node = el(
      'text',
      { x: 1.23456, y: -0.0001, 'data-name': 'A "big" <one> & co', hidden: undefined },
      'Rock & <roll>',
    )
    expect(renderSvg(node)).toBe(
      '<text x="1.235" y="0" data-name="A &quot;big&quot; &lt;one&gt; &amp; co">Rock &amp; &lt;roll&gt;</text>',
    )
  })

  it('closes empty elements and skips missing children', () => {
    expect(renderSvg(el('g', {}, null, false, el('rect', { width: 2 })))).toBe(
      '<g><rect width="2"/></g>',
    )
  })

  it('writes numbers with at most three decimals and never -0', () => {
    expect(num(2.0004)).toBe('2')
    expect(num(-0.0002)).toBe('0')
    expect(
      pointsAttr([
        { x: 0.12345, y: 10 },
        { x: -1, y: 2.5 },
      ]),
    ).toBe('0.123,10 -1,2.5')
  })

  it('finds nodes and reads their text', () => {
    const tree = el(
      'g',
      {},
      el('text', { 'data-kind': 'a' }, 'One'),
      el('g', {}, el('text', { 'data-kind': 'a' }, 'Two')),
    )
    const found = findAll(tree, (n) => n.attrs['data-kind'] === 'a')
    expect(found.map(textOf)).toEqual(['One', 'Two'])
    expect(textOf(tree)).toBe('OneTwo')
  })
})
