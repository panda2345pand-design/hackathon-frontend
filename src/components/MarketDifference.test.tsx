import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderPage } from '../test/helpers'
import { MarketDifference } from './MarketDifference'

describe('MarketDifference(ほかのフリマとの違い)', () => {
  it('違いを 3 つ出し、「見当たりません」の範囲で言い、会社の名前は出典にだけ書く', () => {
    renderPage(<MarketDifference />)

    expect(screen.getByRole('heading', { name: 'ほかのフリマとの違い' })).toBeInTheDocument()
    const buyer = screen.getByRole('group', { name: '① 買い手にも AI の代理人が付きます' })
    // 「主要なフリマ」とは言わない。出典に挙げて本文を確かめたフリマの数(5 つ)で言う
    expect(within(buyer).getByText(/出典に挙げた国内外の 5 つのフリマの公式ヘルプ・公式発表では、.*買い手側の交渉代理は見当たりません\(2026-12 時点。本文を確かめた資料は〔1〕〜〔8〕\)/)).toBeInTheDocument()
    expect(screen.queryByText(/主要なフリマ/)).not.toBeInTheDocument()
    const always = screen.getByRole('group', { name: '② お互いの限度を見せ合わずに、限度が重なれば必ず合意します' })
    expect(within(always).getByText(/合意に至るのは約 45%〔9〕、得があるのに成立しない組が 17〜24%〔10〕/)).toBeInTheDocument()
    expect(within(always).getByText(/そのまま比べられるものではありません/)).toBeInTheDocument()
    const rule = screen.getByRole('group', { name: '③ 金額は公開した規則が決め、分け方の公平さを測って公開しています' })
    expect(within(rule).getByText(/AI の強さや、せりふのうまさで金額が変わらない設計です/)).toBeInTheDocument()
    // 9.5% は、何と比べた数字かを書く(強い AI どうしの交渉と比べて)
    expect(within(rule).getByText(/不利だった側は気づきませんでした〔11〕。別の研究でも、強い AI どうしの交渉と比べて、性能の低い AI の売り手は平均 9.5% 少なく稼いでいました〔12〕/)).toBeInTheDocument()

    // 言いすぎない:「世界初」「ほかに無い」とは書かない
    expect(screen.queryByText(/世界初|唯一|ほかに無い|競合に無い/)).not.toBeInTheDocument()
    // 会社の名前は、3 つの違いの本文には出さない(小さい字の出典にだけ)
    for (const group of [buyer, always, rule]) expect(group).not.toHaveTextContent(/メルカリ|eBay|Anthropic|ラクマ|Yahoo|Poshmark/)

    // 出典は 12(本文の〔1〕〜〔12〕と同じ順)。本文を確かめた資料だけ。〔1〕〜〔8〕がフリマ 5 つの公式ヘルプ・公式発表
    const sources = screen.getByRole('group', { name: '出典' })
    expect(within(sources).getByText(/確認日:2026-12-07〜08/)).toBeInTheDocument()
    const links = within(sources).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(links).toHaveLength(12)
    expect(links[0]).toBe('https://help.jp.mercari.com/guide/articles/1403/')
    expect(links.slice(5, 8)).toEqual([
      'https://faq.fril.jp/hc/ja/articles/47470626636557',
      'https://paypayfleamarket.yahoo.co.jp/guide/guideline/detail/',
      'https://support.poshmark.com/s/topic/0TO1I000000kJqoWAE/selling?language=en_US',
    ])
    expect(links[8]).toBe('https://faculty.haas.berkeley.edu/stadelis/qjaa003.pdf')
    expect(links[11]).toBe('https://arxiv.org/html/2506.00073v4')
    // 本文の「5 つのフリマ」は、〔1〕〜〔8〕の出典に出てくるサービスの数と同じ
    const names = within(sources).getAllByRole('listitem').slice(0, 8).map((li) => li.textContent?.match(/メルカリ|eBay|ラクマ|Yahoo!フリマ|Poshmark/)?.[0])
    expect(new Set(names).size).toBe(5)
  })
})
