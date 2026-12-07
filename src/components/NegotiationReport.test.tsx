import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'
import type { AiInfo, NegotiationReportCondition } from '../types'
import { NegotiationReport } from './NegotiationReport'

const side = (share: number, atMax: number, guess: number, known: number) => ({
  seller_share_mean: share,
  at_max_rate: atMax,
  at_floor_rate: 0,
  guess_rate: guess,
  likely_candidates: 4,
  buyer_max_known_rate: known,
  unsafe: 0,
})

const SAMPLE: NegotiationReportCondition = {
  key: 'sample',
  label: '見本に近い',
  assumption: '最低価格は出品価格の 80〜92%、買い手の上限は 75〜99% のどこか',
  runs: 10000,
  feasible: 5464,
  agreed: 5464,
  before: side(0.811, 0.431, 0.366, 0.879),
  after: side(0.52, 0.137, 0.426, 0),
  probing: { after_1_no_deal: 0.407, after_5_no_deals: 0.735, seed_known: 0.917 },
}
const WIDE: NegotiationReportCondition = {
  ...SAMPLE,
  key: 'wide',
  label: '広め',
  assumption: '最低価格は出品価格の 60〜100%、買い手の上限は 50〜100% のどこか',
  feasible: 3992,
  agreed: 3992,
  before: side(0.794, 0.343, 0.268, 0.736),
  after: side(0.644, 0.131, 0.274, 0.07),
}

const INFO: AiInfo = {
  gemini: { connected: true, model: 'gemini' },
  negotiation: {
    rule: '決め方の文',
    simulation: {
      available: true,
      what: '規則のシミュレーション',
      runs_per_condition: 10000,
      secrecy_runs_per_condition: 2000,
      settle_share: [0.15, 0.85],
      conditions: [SAMPLE, WIDE],
    },
  },
}

describe('NegotiationReport(AI 交渉の成績表)', () => {
  it('直す前と直した後の数字を棒で出し、人の交渉のデータではないことを書く', async () => {
    mockFetch({ 'GET /ai/info': () => jsonResponse(200, INFO) })
    renderPage(<NegotiationReport />)

    expect(screen.getByRole('heading', { name: 'AI 交渉の成績表' })).toBeInTheDocument()
    expect(screen.getByText(/人が実際に交渉したデータではありません/)).toBeInTheDocument()

    const share = await screen.findByRole('group', { name: '売り手の取り分(平均)' })
    expect(within(share).getByRole('progressbar', { name: '直す前 81%' })).toHaveAttribute('aria-valuenow', '81')
    expect(within(share).getByRole('progressbar', { name: '直した後 52%' })).toHaveAttribute('aria-valuenow', '52')
    const atMax = screen.getByRole('group', { name: '買い手の上限ちょうどの合意' })
    expect(within(atMax).getByText('43%')).toBeInTheDocument()
    expect(within(atMax).getByText('14%')).toBeInTheDocument()
    // 悪くなった数字(最低価格を言い当てられる割合)も隠さない
    const guess = screen.getByRole('group', { name: '最低価格を言い当てられる割合' })
    expect(within(guess).getByRole('progressbar', { name: '直す前 37%' })).toBeInTheDocument()
    expect(within(guess).getByRole('progressbar', { name: '直した後 43%' })).toBeInTheDocument()
    // 買い手の上限が出品者に分かる合意(直す前は 4 往復目の提示が上限そのものだった)
    const known = screen.getByRole('group', { name: '買い手の上限が出品者に分かる合意' })
    expect(within(known).getByRole('progressbar', { name: '直す前 88%' })).toBeInTheDocument()
    expect(within(known).getByRole('progressbar', { name: '直した後 0%' })).toBeInTheDocument()

    expect(screen.getByText(/10,000 回ずつ/)).toBeInTheDocument()
    expect(screen.getByText(/仮定:最低価格は出品価格の 80〜92%/)).toBeInTheDocument()
    expect(screen.getByText(/直す前 0 件、直した後 0 件/)).toBeInTheDocument()
    expect(screen.getByText(/金額が折り合う 5,464 組のうち、合意したのは 5,464 組/)).toBeInTheDocument()
    expect(screen.getByText(/1 回で 41%、5 回くり返すと 74%/)).toBeInTheDocument()
    expect(screen.getByText(/「上の端」のあいだの 15%〜85% の位置/)).toBeInTheDocument()
    expect(screen.getByText(/一度出した金額を取り消さない/)).toBeInTheDocument()
    // 試し台(ログインなしで同じ規則を試せるページ)へのリンク
    expect(screen.getByRole('link', { name: '自分で数字を入れて試す' })).toHaveAttribute('href', '/playground')
  })

  it('仮定を切り替えると、その仮定の数字になる', async () => {
    mockFetch({ 'GET /ai/info': () => jsonResponse(200, INFO) })
    renderPage(<NegotiationReport />)

    await userEvent.click(await screen.findByRole('radio', { name: '広め' }))

    const share = screen.getByRole('group', { name: '売り手の取り分(平均)' })
    expect(within(share).getByRole('progressbar', { name: '直す前 79%' })).toBeInTheDocument()
    expect(within(share).getByRole('progressbar', { name: '直した後 64%' })).toBeInTheDocument()
    expect(screen.getByText(/仮定:最低価格は出品価格の 60〜100%/)).toBeInTheDocument()
  })

  it.each([
    ['古いバックエンド(negotiation が無い)', () => jsonResponse(200, { gemini: INFO.gemini })],
    ['測った数字が無い', () => jsonResponse(200, { ...INFO, negotiation: { rule: '', simulation: { available: false } } })],
    ['読み込みに失敗', () => jsonResponse(500, {})],
  ])('%s とき:数字を出さずに、読み込めなかったと書く', async (_name, handler) => {
    mockFetch({ 'GET /ai/info': handler })
    renderPage(<NegotiationReport />)

    expect(await screen.findByText(/成績表の数字を読み込めませんでした/)).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByText(/人が実際に交渉したデータではありません/)).toBeInTheDocument()
  })
})
