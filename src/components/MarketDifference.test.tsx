import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderPage } from '../test/helpers'
import { MarketDifference } from './MarketDifference'

describe('MarketDifference(ほかのフリマとの違い)', () => {
  it('違いを 3 つ出し、「見当たりません」の範囲で言い、会社の名前は出典にだけ書く', () => {
    renderPage(<MarketDifference />)

    expect(screen.getByRole('heading', { name: 'ほかのフリマとの違い' })).toBeInTheDocument()
    const buyer = screen.getByRole('group', { name: '① 買い手にも AI の代理人が付きます' })
    expect(within(buyer).getByText(/買い手側の交渉代理は見当たりません\(2026-12 時点/)).toBeInTheDocument()
    const always = screen.getByRole('group', { name: '② お互いの限度を見せ合わずに、限度が重なれば必ず合意します' })
    expect(within(always).getByText(/合意に至るのは約 45%〔6〕、得があるのに成立しない組が 17〜24%〔7〕/)).toBeInTheDocument()
    expect(within(always).getByText(/そのまま比べられるものではありません/)).toBeInTheDocument()
    const rule = screen.getByRole('group', { name: '③ 金額は公開した規則が決め、分け方の公平さを測って公開しています' })
    expect(within(rule).getByText(/AI の強さや、せりふのうまさで金額が変わらない設計です/)).toBeInTheDocument()
    expect(within(rule).getByText(/不利だった側は気づきませんでした〔8〕.*平均 9.5% 少なく稼いでいます〔9〕/)).toBeInTheDocument()

    // 言いすぎない:「世界初」「ほかに無い」とは書かない
    expect(screen.queryByText(/世界初|唯一|ほかに無い|競合に無い/)).not.toBeInTheDocument()
    // 会社の名前は、3 つの違いの本文には出さない(小さい字の出典にだけ)
    for (const group of [buyer, always, rule]) expect(group).not.toHaveTextContent(/メルカリ|eBay|Anthropic|ラクマ|Yahoo|Poshmark/)

    // 出典は 9 つ(本文の〔1〕〜〔9〕と同じ順)。本文を確かめた資料だけ
    const sources = screen.getByRole('group', { name: '出典' })
    expect(within(sources).getByText(/確認日:2026-12-07〜08/)).toBeInTheDocument()
    const links = within(sources).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(links).toHaveLength(9)
    expect(links[0]).toBe('https://help.jp.mercari.com/guide/articles/1403/')
    expect(links[5]).toBe('https://faculty.haas.berkeley.edu/stadelis/qjaa003.pdf')
    expect(links[8]).toBe('https://arxiv.org/html/2506.00073v4')
  })
})
