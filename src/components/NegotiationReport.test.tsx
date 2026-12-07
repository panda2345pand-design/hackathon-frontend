import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'
import type { AiInfo, NegotiationReportCondition } from '../types'
import { NegotiationReport } from './NegotiationReport'

// バックエンドの models_ml/negotiation_sim.json(2026-12-07 の夜に測った数字)と同じ値
const SAMPLE: NegotiationReportCondition = {
  key: 'sample',
  label: 'ふつうの出品',
  assumption: '売り手は出品価格の 8〜9 割まで下げてよく、買い手は出品価格の 75〜99% まで出せる場合',
  runs: 10000,
  feasible: 5464,
  agreed: 5464,
  unsafe: 0,
  buyer_saving_mean: 0.036,
  discount_mean: 0.126,
  seller_gain_mean: 0.029,
  seller_share_mean: 0.448,
  at_max_rate: 0.143,
  at_floor_rate: 0.134,
  one_sided_rate: 0.073,
  lowball: [
    { cut: 0, no_deal_rate: 0, gain_mean: 0.036, gain_when_agreed_mean: 0.036 },
    { cut: 0.05, no_deal_rate: 0.426, gain_mean: 0.045, gain_when_agreed_mean: 0.078 },
    { cut: 0.1, no_deal_rate: 0.755, gain_mean: 0.029, gain_when_agreed_mean: 0.118 },
  ],
  still_rate: 0.057,
  guess_rate: 0.439,
  buyer_max_known_rate: 0,
  probing: { after_1_no_deal: 0.413, after_5_no_deals: 0.74 },
}
const WIDE: NegotiationReportCondition = {
  ...SAMPLE,
  key: 'wide',
  label: 'ばらばら',
  assumption: '売り手は出品価格の 6〜10 割まで下げてよく、買い手は出品価格の 5〜10 割まで出せる場合(人によって大きく違う)',
  feasible: 3992,
  agreed: 3992,
  buyer_saving_mean: 0.059,
  discount_mean: 0.199,
  seller_gain_mean: 0.099,
  seller_share_mean: 0.545,
  one_sided_rate: 0.072,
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
      conditions: [SAMPLE, WIDE],
    },
  },
}

describe('NegotiationReport(AI 代理人の成績表)', () => {
  it('買い手と売り手それぞれの得・分け方を出し、人の交渉のデータではないことを書く', async () => {
    mockFetch({ 'GET /ai/info': () => jsonResponse(200, INFO) })
    renderPage(<NegotiationReport />)

    expect(screen.getByRole('heading', { name: 'AI 代理人の成績表' })).toBeInTheDocument()
    expect(screen.getByText('AI に任せると、買い手と売り手にどんな得があるか')).toBeInTheDocument()
    expect(screen.getByText(/人が実際に交渉したデータではありません。計算式のシミュレーション/)).toBeInTheDocument()

    const buyer = await screen.findByRole('group', { name: '買い手の得' })
    expect(within(buyer).getByText('3.6%')).toBeInTheDocument()
    expect(within(buyer).getByText(/上限より平均でこれだけ安く買えています/)).toBeInTheDocument()
    expect(within(buyer).getByText(/例:上限が ¥5,000 なら、約 ¥180 安く/)).toBeInTheDocument()
    expect(within(buyer).getByText(/出品価格からは、平均 13% の値引き/)).toBeInTheDocument()
    expect(within(buyer).getByText(/上限を超えて払った合意は 0 件/)).toBeInTheDocument()

    const seller = screen.getByRole('group', { name: '売り手の得' })
    expect(within(seller).getByText('2.9%')).toBeInTheDocument()
    expect(within(seller).getByText(/最低価格より平均でこれだけ高く売れています/)).toBeInTheDocument()
    expect(within(seller).getByText(/例:最低価格が ¥4,000 なら、約 ¥120 高く/)).toBeInTheDocument()
    expect(within(seller).getByText(/最低価格を割って売った合意は 0 件/)).toBeInTheDocument()

    // 分け方:売り手 45%・買い手 55%。棒 1 本を 2 つに分けて出す
    const split = screen.getByRole('group', { name: 'どちらにも偏らない' })
    expect(within(split).getByRole('progressbar', { name: '売り手 45%' })).toHaveAttribute('aria-valuenow', '45')
    expect(within(split).getByRole('progressbar', { name: '買い手 55%' })).toHaveAttribute('aria-valuenow', '55')
    expect(within(split).getByText(/どちらかが全部取った合意は 7%です/)).toBeInTheDocument()

    // 上限を低めに入れると、合意できない危険が上がる(得の平均が増えることも隠さない)
    const lowball = screen.getByRole('group', { name: '上限を低めに入れると' })
    expect(within(lowball).getByText(/5% 低めに入れると、合意できたはずの交渉の 43% が不成立になります/)).toBeInTheDocument()
    expect(within(lowball).getByText(/10% 低めに入れると、合意できたはずの交渉の 76% が不成立になります/)).toBeInTheDocument()
    expect(within(lowball).getByText(/正直に入れて 3.6%、5% 低めで 4.5%、10% 低めで 2.9%/)).toBeInTheDocument()

    expect(screen.getByText(/10,000 回ずつ/)).toBeInTheDocument()
    expect(screen.getByText(/売り手は出品価格の 8〜9 割まで下げてよく/)).toBeInTheDocument()
    expect(screen.getByText(/は 5,464 組で、そのうち 5,464 組が合意しました/)).toBeInTheDocument()
    expect(screen.getByText(/1 回で 41%、5 回くり返すと 74%/)).toBeInTheDocument()
    // 正直に:自分で交渉したほうが得になることもある。AI に任せる得は 3 つ
    expect(screen.getByText(/自分で交渉したほうが得になることもあります/)).toBeInTheDocument()
    expect(screen.getByText(/限度を超えないこと・手間と気まずさがないこと・どちらにも偏らないこと/)).toBeInTheDocument()
    // 開発の記録(直す前 / 直した後の比べ)は、画面に出さない
    expect(screen.queryByText(/直す前|直した後|直したこと/)).not.toBeInTheDocument()
    // 試し台(ログインなしで同じ規則を試せるページ)へのリンク
    expect(screen.getByRole('link', { name: '自分で数字を入れて試す' })).toHaveAttribute('href', '/playground')
  })

  it('場合を切り替えると、その場合の数字になる', async () => {
    mockFetch({ 'GET /ai/info': () => jsonResponse(200, INFO) })
    renderPage(<NegotiationReport />)

    await userEvent.click(await screen.findByRole('radio', { name: 'ばらばら' }))

    expect(within(screen.getByRole('group', { name: '買い手の得' })).getByText('5.9%')).toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: '売り手の得' })).getByText('9.9%')).toBeInTheDocument()
    const split = screen.getByRole('group', { name: 'どちらにも偏らない' })
    expect(within(split).getByRole('progressbar', { name: '売り手 55%' })).toBeInTheDocument()
    expect(within(split).getByRole('progressbar', { name: '買い手 45%' })).toBeInTheDocument()
    expect(screen.getByText(/売り手は出品価格の 6〜10 割まで下げてよく/)).toBeInTheDocument()
  })

  it.each([
    ['古いバックエンド(negotiation が無い)', () => jsonResponse(200, { gemini: INFO.gemini })],
    ['測った数字が無い', () => jsonResponse(200, { ...INFO, negotiation: { rule: '', simulation: { available: false } } })],
    [
      '古いバックエンド(直す前 / 直した後の形)',
      () =>
        jsonResponse(200, {
          ...INFO,
          negotiation: {
            rule: '',
            simulation: {
              available: true,
              what: '',
              runs_per_condition: 10000,
              secrecy_runs_per_condition: 2000,
              settle_share: [0.15, 0.85],
              conditions: [{ key: 'sample', label: '見本に近い', assumption: '', runs: 10000, feasible: 5464, agreed: 5464, before: {}, after: {}, probing: {} }],
            },
          },
        }),
    ],
    ['読み込みに失敗', () => jsonResponse(500, {})],
  ])('%s とき:数字を出さずに、読み込めなかったと書く', async (_name, handler) => {
    mockFetch({ 'GET /ai/info': handler })
    renderPage(<NegotiationReport />)

    expect(await screen.findByText(/数字を読み込めませんでした/)).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
    expect(screen.getByText(/人が実際に交渉したデータではありません/)).toBeInTheDocument()
  })
})
