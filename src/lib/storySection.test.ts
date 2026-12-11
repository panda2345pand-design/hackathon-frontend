import { describe, expect, it } from 'vitest'
import { appendStorySection, buildStorySection, DESCRIPTION_LIMIT } from './storySection'

describe('buildStorySection', () => {
  it('gemini の文は改行なしでつなぐ', () => {
    expect(buildStorySection(['先輩から譲ってもらったそうです。', '4年間使われました。'], 'gemini')).toBe(
      '【出品者に聞きました】\n先輩から譲ってもらったそうです。4年間使われました。',
    )
  })

  it('fallback は「・」付きの行にする', () => {
    expect(buildStorySection(['入手のきっかけ:先輩から', '気になる点:露出計がずれる'], 'fallback')).toBe(
      '【出品者に聞きました】\n・入手のきっかけ:先輩から\n・気になる点:露出計がずれる',
    )
  })
})

describe('appendStorySection', () => {
  const section = '【出品者に聞きました】\n大事に使われました。'

  it('説明が空ならかたまりだけになる', () => {
    expect(appendStorySection('', section)).toBe(section)
    expect(appendStorySection('  \n', section)).toBe(section)
  })

  it('説明が空でなければ、前に空行を 1 つ入れて末尾に足す', () => {
    expect(appendStorySection('カメラです。', section)).toBe(`カメラです。\n\n${section}`)
    // 末尾の改行が重なって空行が増えないようにする
    expect(appendStorySection('カメラです。\n', section)).toBe(`カメラです。\n\n${section}`)
  })

  it('足した結果が 3000 字を超えるなら足さない(null)', () => {
    const fits = 'あ'.repeat(DESCRIPTION_LIMIT - section.length - 2)
    expect(appendStorySection(fits, section)).toHaveLength(DESCRIPTION_LIMIT)
    expect(appendStorySection(`${fits}い`, section)).toBeNull()
  })
})
