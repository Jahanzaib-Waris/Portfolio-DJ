import { describe, expect, it } from 'vitest'
import {
  BLOCK_METADATA_HEADER,
  compileBlocksToHTML,
  createDefaultBlock,
  getEmbedVideoUrl,
  parseHTMLToBlocks,
} from '../blogBlocks'

const TYPES = ['container', 'heading', 'text', 'image', 'table', 'list', 'video', 'icon_badge', 'button', 'code', 'callout', 'quote', 'divider', 'classic']

describe('createDefaultBlock', () => {
  it('makes a block with an id for every type the builder offers', () => {
    for (const type of TYPES) {
      const b = createDefaultBlock(type)
      expect(b.id, type).toBeTruthy()
      expect(b.type, type).toBe(type === 'paragraph' ? 'text' : type)
    }
  })
  it('gives each block a different id', () => {
    expect(createDefaultBlock('text').id).not.toBe(createDefaultBlock('text').id)
  })
})

describe('compileBlocksToHTML and parseHTMLToBlocks', () => {
  it('returns an empty string for no blocks', () => {
    expect(compileBlocksToHTML([])).toBe('')
    expect(compileBlocksToHTML(null)).toBe('')
  })

  it('compiles every block type to HTML without throwing', () => {
    const html = compileBlocksToHTML(TYPES.map(createDefaultBlock))
    expect(html).toContain(BLOCK_METADATA_HEADER)
    expect(html.length).toBeGreaterThan(200)
  })

  it('round-trips the blocks without losing any', () => {
    const blocks = TYPES.map(createDefaultBlock)
    const back = parseHTMLToBlocks(compileBlocksToHTML(blocks))
    expect(back).toEqual(blocks)
  })

  it('round-trips nested container children and special characters', () => {
    const container = createDefaultBlock('container')
    const text = { ...createDefaultBlock('text'), html: '<p>Tom &amp; "Jerry" — ünïcode 日本</p>' }
    container.children = [text]
    const back = parseHTMLToBlocks(compileBlocksToHTML([container]))
    expect(back[0].children[0].html).toBe(text.html)
  })

  it('fills in missing ids on older saved posts', () => {
    const noId = [{ type: 'text', html: '<p>x</p>' }]
    const html = `<p>x</p>${BLOCK_METADATA_HEADER}${encodeURIComponent(JSON.stringify(noId))}:FLOWBASE_BLOCKS_V2 -->`
    expect(parseHTMLToBlocks(html)[0].id).toBeTruthy()
  })

  it('opens a post with no block data as one classic block', () => {
    const blocks = parseHTMLToBlocks('<h2>Old post</h2><p>Hello</p>')
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toMatchObject({ type: 'classic', html: '<h2>Old post</h2><p>Hello</p>' })
  })

  it('falls back to a classic block when the saved block data is damaged', () => {
    const bad = `<p>x</p>${BLOCK_METADATA_HEADER}%7Bnot-json:FLOWBASE_BLOCKS_V2 -->`
    expect(parseHTMLToBlocks(bad)[0].type).toBe('classic')
  })

  it('gives an empty editor one text block', () => {
    for (const empty of ['', '   ', null, undefined]) {
      const b = parseHTMLToBlocks(empty)
      expect(b).toHaveLength(1)
      expect(b[0].type).toBe('text')
    }
  })
})

describe('getEmbedVideoUrl', () => {
  it('turns YouTube and Vimeo links into embed links', () => {
    expect(getEmbedVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ')
    expect(getEmbedVideoUrl('https://youtu.be/dQw4w9WgXcQ')).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ')
    for (const url of ['https://vimeo.com/123456789', 'https://vimeo.com/channels/staff/123456789', 'https://player.vimeo.com/video/123456789?h=abc']) {
      expect(getEmbedVideoUrl(url, 'vimeo')).toBe('https://player.vimeo.com/video/123456789')
    }
  })
  it('leaves other links and empty input alone', () => {
    expect(getEmbedVideoUrl('https://example.com/v.mp4', 'file')).toBe('https://example.com/v.mp4')
    expect(getEmbedVideoUrl('')).toBe('')
  })
})
