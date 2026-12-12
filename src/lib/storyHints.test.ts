import { describe, expect, it } from 'vitest'
import { itemKind, STORY_HINTS } from './storyHints'

describe('itemKind(backend の item_kind と同じ答え)', () => {
  it('商品名の言葉を先に見て、無ければカテゴリで決める', () => {
    expect(itemKind('青チャート 数学IA 参考書', 'Books')).toBe('exam')
    expect(itemKind('東大の赤本 2025', null)).toBe('exam')
    expect(itemKind('ユニクロ ダウンジャケット', 'Other')).toBe('clothes')
    expect(itemKind('村上春樹 ノルウェイの森', 'Books')).toBe('books')
    expect(itemKind('ワイヤレスイヤホン', null)).toBe('electronics')
    expect(itemKind('何か', 'Women')).toBe('clothes')
    expect(itemKind('何か', '')).toBe('other')
  })

  it('全角の英字も見る(NFKC)', () => {
    expect(itemKind('ＴＯＥＩＣ 公式問題', null)).toBe('exam')
  })

  it('どの種類にも例と深掘りの観点がある', () => {
    for (const hint of Object.values(STORY_HINTS)) {
      expect(hint.ask.endsWith("?")).toBe(true)
      expect(Object.values(hint.examples).every((e) => e.startsWith('例:'))).toBe(true)
    }
  })
})
