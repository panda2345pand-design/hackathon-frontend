import { describe, expect, it } from 'vitest'
import { SAMPLE_ITEM_IMAGE_IDS, resolveItemImage } from './sampleItemImages'

describe('見本商品の画像', () => {
  it('確認済み見本 8 件すべてに同梱の AI 画像を割り当て、AI 画像フラグを立てる', () => {
    expect(SAMPLE_ITEM_IMAGE_IDS).toHaveLength(8)
    for (const id of SAMPLE_ITEM_IMAGE_IDS) {
      expect(resolveItemImage(id, null, false)).toEqual({
        url: `/sample-item-images/${id}.webp`,
        aiGenerated: true,
      })
      expect(resolveItemImage(id, '   ', false)).toEqual({
        url: `/sample-item-images/${id}.webp`,
        aiGenerated: true,
      })
    }
  })

  it('対象の見本 ID でも API に画像 URL があれば常に優先し、AI 判定も API に従う', () => {
    const id = '6787b3db-3693-4a76-8f41-249e39215025'

    expect(resolveItemImage(id, 'https://api.example/images/real', false)).toEqual({
      url: 'https://api.example/images/real',
      aiGenerated: false,
    })
    expect(resolveItemImage(id, 'https://api.example/images/ai', true)).toEqual({
      url: 'https://api.example/images/ai',
      aiGenerated: true,
    })
  })

  it('未登録 ID や特殊なキーには画像なしを補完せず、API 画像があるときだけそのまま使う', () => {
    expect(resolveItemImage('real-listing-1', null, false)).toEqual({ url: null, aiGenerated: false })
    expect(resolveItemImage('real-listing-1', null, true)).toEqual({ url: null, aiGenerated: false })
    expect(resolveItemImage('toString', null, false)).toEqual({ url: null, aiGenerated: false })
    expect(resolveItemImage('real-listing-1', 'https://api.example/images/user-photo', false)).toEqual({
      url: 'https://api.example/images/user-photo',
      aiGenerated: false,
    })
  })
})
