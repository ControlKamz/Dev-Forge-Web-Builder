// Reads and changes a page's HTML and CSS for the web editor.
const BLANK = '\u200B' // keeps an emptied text box in the list

const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const serialize = (doc: Document) => `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`

function textNodes(doc: Document) {
  const walker = doc.createTreeWalker(doc.body, 4 /* text only */)
  const nodes: Node[] = []
  while (walker.nextNode()) {
    const node = walker.currentNode
    const tag = node.parentElement?.tagName
    if (tag !== 'SCRIPT' && tag !== 'STYLE' && node.nodeValue?.trim()) nodes.push(node)
  }
  return nodes
}

const linkElements = (doc: Document) => Array.from(doc.querySelectorAll('a[href], img'))
const addressOf = (element: Element) => (element.tagName === 'IMG' ? 'src' : 'href')

export function readPage(html: string) {
  const doc = parse(html)
  return {
    title: doc.title,
    texts: textNodes(doc).map((node) => ({
      tag: node.parentElement?.tagName.toLowerCase() ?? 'text',
      value: (node.nodeValue ?? '').split(BLANK).join(''),
    })),
    links: linkElements(doc).map((element) => ({
      tag: element.tagName === 'IMG' ? 'Image address' : 'Link address',
      value: element.getAttribute(addressOf(element)) ?? '',
    })),
  }
}

export function setTitle(html: string, title: string) {
  const doc = parse(html)
  doc.title = title
  return serialize(doc)
}

export function setText(html: string, index: number, value: string) {
  const doc = parse(html)
  const node = textNodes(doc)[index]
  if (node) node.nodeValue = value.trim() ? value : BLANK + value
  return serialize(doc)
}

export function setAddress(html: string, index: number, value: string) {
  const doc = parse(html)
  const element = linkElements(doc)[index]
  element?.setAttribute(addressOf(element), value)
  return serialize(doc)
}

const COLOURS = /\n?\/\* web-editor \*\/\nbody \{ background: (#[0-9a-f]{6}); color: (#[0-9a-f]{6}); \}/i

export function readColours(css: string) {
  const found = css.match(COLOURS)
  return { background: found?.[1] ?? '#ffffff', text: found?.[2] ?? '#000000' }
}

export function setColours(css: string, background: string, text: string) {
  return `${css.replace(COLOURS, '')}\n/* web-editor */\nbody { background: ${background}; color: ${text}; }`
}
