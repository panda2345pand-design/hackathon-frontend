import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'
import type { AiInfo, NegotiationReportCondition } from '../types'
import { NegotiationReport } from './NegotiationReport'

// バックエンドの models_ml/negotiation_sim.json(2026-12-07 の夜に測った数字。円の例は 2026-12-08 に足した)と同じ値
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
  yen_by_price: [
    { list_price: 1500, agreed: 879, buyer_gain_yen_mean: 26, seller_gain_yen_mean: 36 },
    { list_price: 4000, agreed: 965, buyer_gain_yen_mean: 133, seller_gain_yen_mean: 104 },
  ],
  still_rate: 0.057,
  guess_rate: 0.439,
  buyer_max_known_rate: 0,
  probing: { after_1_no_deal: 0.413, after_5_no_deals: 0.74 },
  paces: [
    { key: 'quick', label: '早くまとめる', efficiency: 1, rounds_mean: 3.96, seller_share_mean: 0.652, buyer_saving_mean: 0.024, guess_rate: 0.41 },
    { key: 'balanced', label: 'バランス', efficiency: 1, rounds_mean: 4, seller_share_mean: 0.448, buyer_saving_mean: 0.036, guess_rate: 0.439 },
  ],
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
  yen_by_price: [{ list_price: 4000, agreed: 648, buyer_gain_yen_mean: 206, seller_gain_yen_mean: 261 }],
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
  it('限度が重なれば必ず合意・2 人とも損をしない(数直線と円の例)・規則が決める・限界 の順に出す', async () => {
    mockFetch({ 'GET /ai/info': () => jsonResponse(200, INFO) })
    renderPage(<NegotiationReport />)

    expect(screen.getByRole('heading', { name: 'AI 代理人の成績表' })).toBeInTheDocument()
    expect(screen.getByText('AI に任せると、買い手と売り手にどんな得があるか')).toBeInTheDocument()
    expect(screen.getByText(/人が実際に交渉したデータではありません。計算式のシミュレーション/)).toBeInTheDocument()

    // いちばん大きく:限度が重なれば、必ず合意する。人どうしの数字は「参考」で、そのまま比べられないと書く
    const always = await screen.findByRole('group', { name: '限度が重なれば、必ず合意します' })
    expect(within(always).getByText('5,464 組 / 5,464 組')).toBeInTheDocument()
    expect(within(always).getByText(/最低価格以上だった 5,464 組は、すべて合意しました\(10,000 組を交渉させた結果。売り手は出品価格の 8〜9 割まで下げてよく/)).toBeInTheDocument()
    expect(within(always).getByText(/米国 eBay の約 2,500 万件のうち、合意したのは約 45% でした〔1〕。.*そのまま比べられる数字ではありません/)).toBeInTheDocument()

    // 2 人とも損をしない:取引しなかった場合と比べる。「2 人とも得をします」とは言わない(限度が同じ額なら、2 人の得は 0 円)。数直線は棒 1 本を 2 つに分け、円の例(出品価格 ¥4,000 の商品の平均)を付ける
    const both = screen.getByRole('group', { name: '2 人とも損をしません' })
    expect(within(both).getByText('取引しなかった場合と比べて、2 人とも損をしません')).toBeInTheDocument()
    expect(within(both).getByText(/売り手は最低価格以上で売れ、買い手は上限以下で買えます。上限と最低価格のあいだの幅を、2\s*人で分け合います\(上限と最低価格が同じ額なら、分け合う幅は 0 円です\)/)).toBeInTheDocument()
    expect(screen.queryByText(/2 人とも得をします|より高く売れ、/)).not.toBeInTheDocument()
    expect(within(both).getByText(/外れた合意は 0 件/)).toBeInTheDocument()
    expect(within(both).getByText('例:出品価格 ¥4,000 の商品(合意した 965 組の平均)')).toBeInTheDocument()
    // 棒の幅は、例の円の比(104:133)
    expect(within(both).getByRole('progressbar', { name: '売り手の得 ¥104' })).toHaveAttribute('aria-valuenow', String((104 / 237) * 100))
    expect(within(both).getByRole('progressbar', { name: '買い手の得 ¥133' })).toBeInTheDocument()
    expect(within(both).getByText('¥104')).toBeInTheDocument()
    expect(within(both).getByText('¥133')).toBeInTheDocument()
    expect(both).toHaveTextContent('平均でほぼ半分ずつ分けています(売り手 45:買い手 55。公平さの目安は 50:50〔2〕)。どちらかが幅を全部取った合意は 7%です。')
    // 1 つの基準(出品価格・相場)と比べると、2 人同時には得にならないことも書く
    expect(within(both).getByText(/1 つの金額と比べると、2 人が同時に得をすることはありません/)).toBeInTheDocument()

    const rule = screen.getByRole('group', { name: '金額は、公開した規則が決めます' })
    expect(within(rule).getByText(/AI の強さや、せりふのうまさで金額が変わらない設計です/)).toBeInTheDocument()
    // 試し台(ログインなしで同じ規則を試せるページ)へのリンク
    expect(within(rule).getByRole('link', { name: '自分で数字を入れて試す' })).toHaveAttribute('href', '/playground')

    // 限界:申告と比べた得・低めに入れると不成立(得の平均が増えることも隠さない)・シミュレーション・相場は米国のデータ・自分で交渉するより得とは言えない
    const limits = screen.getByRole('group', { name: 'この数字の限界' })
    expect(within(limits).getByText(/「得」は、入れた限度と比べた得です/)).toBeInTheDocument()
    expect(within(limits).getByText(/合意できたはずの組が不成立になります\(5% 低めで 43%、10% 低めで 76%\)/)).toBeInTheDocument()
    expect(within(limits).getByText(/正直に入れて 3.6%、5% 低めで 4.5%、10% 低めで 2.9%です/)).toBeInTheDocument()
    expect(within(limits).getByText(/数字はシミュレーションです/)).toBeInTheDocument()
    expect(within(limits).getByText(/米国のフリマのデータから作ったもので、日本の相場ではありません/)).toBeInTheDocument()
    expect(within(limits).getByText(/「自分で交渉するより得」とは言えません/)).toBeInTheDocument()
    expect(within(limits).getByText(/1 回で 41%、5 回くり返すと 74%/)).toBeInTheDocument()

    // 出典は小さい字でまとめる(本文の〔1〕〔2〕と同じ順)
    const sources = within(screen.getByRole('group', { name: '出典' })).getAllByRole('link')
    expect(sources.map((a) => a.getAttribute('href'))).toEqual([
      'https://faculty.haas.berkeley.edu/stadelis/qjaa003.pdf',
      'https://gtl.csa.iisc.ac.in/gametheory/ln/web-cp2-bargaining..pdf',
    ])

    expect(screen.getByText(/10,000 回ずつ/)).toBeInTheDocument()
    // 取引ごとには出さない「2 人の得の合計」を、ここ(たくさんの交渉をまとめた数字)でも円では足さない。開発の記録(直す前 / 直した後)も出さない
    expect(screen.queryByText(/直す前|直した後|直したこと/)).not.toBeInTheDocument()
  })

  it('進め方ごとの違い(往復・分け方・言い当てられる割合)を表で出す。古い応答(paces なし)では出さない', async () => {
    mockFetch({ 'GET /ai/info': () => jsonResponse(200, INFO) })
    renderPage(<NegotiationReport />)
    const group = await screen.findByRole('group', { name: '進め方ごとの違い' })
    const rows = within(group).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(rows[1]).toHaveTextContent('早くまとめる3.9665%:35%41%')
    expect(rows[2]).toHaveTextContent('バランス4.0045%:55%44%')
    await userEvent.click(screen.getByRole('radio', { name: 'ばらばら' }))
    expect(screen.getByRole('group', { name: '進め方ごとの違い' })).toBeInTheDocument()
  })

  it('場合を切り替えると、その場合の数字になる', async () => {
    mockFetch({ 'GET /ai/info': () => jsonResponse(200, INFO) })
    renderPage(<NegotiationReport />)

    await userEvent.click(await screen.findByRole('radio', { name: 'ばらばら' }))

    expect(within(screen.getByRole('group', { name: '限度が重なれば、必ず合意します' })).getByText('3,992 組 / 3,992 組')).toBeInTheDocument()
    const both = screen.getByRole('group', { name: '2 人とも損をしません' })
    expect(within(both).getByRole('progressbar', { name: '売り手の得 ¥261' })).toBeInTheDocument()
    expect(within(both).getByRole('progressbar', { name: '買い手の得 ¥206' })).toBeInTheDocument()
    expect(both).toHaveTextContent('売り手 55:買い手 45')
    expect(screen.getByText(/売り手は出品価格の 6〜10 割まで下げてよく/)).toBeInTheDocument()
  })

  it('円の例が無い応答(1 つ前のバックエンド)でも、分け方の割合で数直線を描く', async () => {
    const old = { ...SAMPLE, yen_by_price: undefined }
    mockFetch({
      'GET /ai/info': () => jsonResponse(200, { ...INFO, negotiation: { rule: '', simulation: { ...INFO.negotiation?.simulation, conditions: [old] } } }),
    })
    renderPage(<NegotiationReport />)

    const both = await screen.findByRole('group', { name: '2 人とも損をしません' })
    expect(within(both).getByRole('progressbar', { name: '売り手の得' })).toHaveAttribute('aria-valuenow', '45')
    expect(within(both).queryByText(/例:出品価格/)).not.toBeInTheDocument()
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
