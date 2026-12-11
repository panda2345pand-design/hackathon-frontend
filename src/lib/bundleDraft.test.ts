import { describe, expect, it } from 'vitest'
import { bundleDescription, bundleTitle, mostCommonCategory, TITLE_LIMIT, worstCondition, type DraftItem } from './bundleDraft'

const item = (index: number, title: string, category: string | null, condition: string | null): DraftItem => ({
  index,
  title,
  category,
  condition,
})

const CONDITIONS = ['New', 'Like new', 'Good', 'Fair', 'Poor']

describe('bundleTitle', () => {
  it('「まとめ売り N 点:名前・名前」の形にする', () => {
    expect(bundleTitle([item(1, 'カメラ', null, null), item(2, ' 文庫本 ', null, null)])).toBe('まとめ売り2点:カメラ・文庫本')
  })

  it('100 字で切る', () => {
    const title = bundleTitle([item(1, 'あ'.repeat(80), null, null), item(2, 'い'.repeat(80), null, null)])
    expect(title).toHaveLength(TITLE_LIMIT)
    expect(title.startsWith('まとめ売り2点:あ')).toBe(true)
  })
})

describe('bundleDescription', () => {
  it('品の一覧と確かめてもらう一文を並べる(状態が null の品は状態を書かない)', () => {
    expect(bundleDescription([item(1, 'カメラ', null, 'Good'), item(3, '文庫本', null, null)], (c) => `<${c}>`)).toBe(
      '1. カメラ(状態:<Good>)\n2. 文庫本\n\n写真から読み取った内容です。状態・付属品は実物を確かめて直してください。',
    )
  })
})

describe('mostCommonCategory', () => {
  it('いちばん多いカテゴリを選ぶ', () => {
    expect(mostCommonCategory([item(1, 'a', 'Books', null), item(2, 'b', 'Electronics', null), item(3, 'c', 'Electronics', null)])).toBe(
      'Electronics',
    )
  })

  it('同数なら番号の小さい品のカテゴリ', () => {
    expect(mostCommonCategory([item(2, 'a', 'Books', null), item(1, 'b', 'Electronics', null)])).toBe('Electronics')
  })

  it('null は数えず、全部 null なら null', () => {
    expect(mostCommonCategory([item(1, 'a', null, null), item(2, 'b', 'Books', null)])).toBe('Books')
    expect(mostCommonCategory([item(1, 'a', null, null), item(2, 'b', null, null)])).toBeNull()
  })
})

describe('worstCondition', () => {
  it('並びでいちばん右(いちばん悪い)状態を選ぶ', () => {
    expect(worstCondition([item(1, 'a', null, 'Like new'), item(2, 'b', null, 'Fair'), item(3, 'c', null, 'Good')], CONDITIONS)).toBe('Fair')
  })

  it('null と並びに無い値は数えず、数えられる品が無ければ null', () => {
    expect(worstCondition([item(1, 'a', null, null), item(2, 'b', null, 'New')], CONDITIONS)).toBe('New')
    expect(worstCondition([item(1, 'a', null, null), item(2, 'b', null, 'Unknown')], CONDITIONS)).toBeNull()
  })
})
