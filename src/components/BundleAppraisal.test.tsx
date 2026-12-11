import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { AppraisedItem, AppraisePhotoResponse, BundlePrice } from '../api/assist'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'
import { BundleAppraisal } from './BundleAppraisal'

const DATA_NOTE =
  '目安は、米国メルカリの 2023 年 5 月の取引で学習した独自の価格予測モデルの値を、1 ドル = 150 円で換算したものです。日本の相場ではありません。'

const est = (price: number | null) => ({
  available: price !== null,
  predicted_price: price,
  low: price === null ? null : Math.round(price * 0.7),
  high: price === null ? null : Math.round(price * 1.3),
  currency: 'JPY' as const,
  basis: [],
  model: null,
})

// 試験用(作業者が書いた)査定の返事
const ITEMS: AppraisedItem[] = [
  { index: 1, title: 'ニコン フィルムカメラ', title_en: 'Nikon film camera', category: 'Electronics', condition: 'Good', brand: 'Nikon', box: [120, 80, 560, 430], estimate: est(6800) },
  { index: 2, title: '革のストラップ', title_en: 'leather strap', category: 'Electronics', condition: 'Fair', brand: null, box: [600, 500, 900, 950], estimate: est(2400) },
  { index: 3, title: 'カメラの本', title_en: 'camera book', category: 'Books', condition: null, brand: null, box: null, estimate: est(1500) },
]

const BUNDLE: BundlePrice = {
  count: 3,
  sum: 10700,
  discount_rate: 0.08,
  price: 9800,
  discount: 900,
  rule_text: 'セット価格 = 単品の目安の合計 ×(1 − 割引率)。割引率は 2 点 5%・3 点 8%・4 点以上 10%。100 円未満は切り捨て。300 円より下にはしない。',
  mixed_warning: false,
  mixed_note: null,
}

const OK: AppraisePhotoResponse = {
  available: true,
  source: 'gemini',
  reason: null,
  items: ITEMS,
  excluded_count: 1,
  bundle: BUNDLE,
  bundle_note: null,
  data_note: DATA_NOTE,
}

const PHOTO = { id: 'img1', url: 'https://api.example/images/img1', content_type: 'image/jpeg' }

function renderAppraisal(onApplyBundle = vi.fn()) {
  renderPage(
    <BundleAppraisal
      opened
      onClose={vi.fn()}
      photo={PHOTO}
      conditions={['New', 'Like new', 'Good', 'Fair', 'Poor']}
      onApplyBundle={onApplyBundle}
      onApplyItem={vi.fn()}
    />,
  )
  return onApplyBundle
}

describe('BundleAppraisal', () => {
  it('available:false のときは品も値段も出さず、1 品ずつの入力をうながす', async () => {
    const { calls } = mockFetch({
      'POST /ai/appraise-photo': () =>
        jsonResponse(200, { ...OK, available: false, source: 'fallback', reason: 'no_gemini', items: [], excluded_count: 0, bundle: null }),
    })
    renderAppraisal()

    expect(await screen.findByText(/写真から品を読み取れませんでした/)).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /ai/appraise-photo')?.body).toEqual({ image_id: 'img1' })
    expect(screen.getByText('AI 未接続(定型文)')).toBeInTheDocument()
    expect(screen.queryByText(/¥/)).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'セットで出品フォームに入れる' })).not.toBeInTheDocument()
  })

  it('box がある品だけ枠を描き、目安・data_note・セット価格・外した数を出す', async () => {
    mockFetch({ 'POST /ai/appraise-photo': () => jsonResponse(200, OK) })
    renderAppraisal()

    expect(await screen.findByText('ニコン フィルムカメラ')).toBeInTheDocument()
    expect(screen.getByTestId('appraisal-boxes').querySelectorAll('rect')).toHaveLength(2)
    expect(screen.getByText('目安 ¥6,800(よくある幅 ¥4,760〜¥8,840)')).toBeInTheDocument()
    expect(screen.getByText('家電・ゲーム・目立った傷や汚れなし')).toBeInTheDocument()
    expect(screen.getByText(DATA_NOTE)).toBeInTheDocument()
    expect(screen.getByText('単品の目安の合計 ¥10,700 → セット価格 ¥9,800(3 点・8% 引き・差額 ¥900)')).toBeInTheDocument()
    expect(screen.getByText(BUNDLE.rule_text)).toBeInTheDocument()
    expect(screen.getByText('出品できない品の可能性があるものを 1 点外しました')).toBeInTheDocument()
  })

  it('チェックを外すと、残りの価格で POST /ai/bundle-price を呼び直す(最低価格は送らない)。1 点だけなら呼ばない', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({
      'POST /ai/appraise-photo': () => jsonResponse(200, OK),
      'POST /ai/bundle-price': () =>
        jsonResponse(200, { ...BUNDLE, count: 2, sum: 9200, discount_rate: 0.05, price: 8700, discount: 500, mixed_warning: true, mixed_note: '値段の差が大きい品が混ざっています。' }),
    })
    renderAppraisal()

    await user.click(await screen.findByRole('checkbox', { name: /3\. カメラの本/ }))
    expect(await screen.findByText(/セット価格 ¥8,700\(2 点・5% 引き・差額 ¥500\)/)).toBeInTheDocument()
    expect(screen.getByText('値段の差が大きい品が混ざっています。')).toBeInTheDocument()
    const sent = calls.filter((c) => c.key === 'POST /ai/bundle-price')
    expect(sent.map((c) => c.body)).toEqual([{ prices: [6800, 2400] }])
    expect(screen.getByTestId('appraisal-boxes').querySelectorAll('rect')[0]).toHaveAttribute('opacity', '1')

    await user.click(screen.getByRole('checkbox', { name: /2\. 革のストラップ/ }))
    expect(await screen.findByText('2点以上選ぶとセット価格を出します')).toBeInTheDocument()
    expect(calls.filter((c) => c.key === 'POST /ai/bundle-price')).toHaveLength(1)
    expect(screen.getByTestId('appraisal-boxes').querySelectorAll('rect')[1]).toHaveAttribute('opacity', '0.3')
    expect(screen.getByRole('button', { name: 'セットで出品フォームに入れる' })).toBeDisabled()
  })

  it('目安の無い品がオンなら、bundle-price を呼ばずに知らせる', async () => {
    const user = userEvent.setup()
    const items = [ITEMS[0], ITEMS[1], { ...ITEMS[2], estimate: est(null) }]
    const { calls } = mockFetch({
      'POST /ai/appraise-photo': () =>
        jsonResponse(200, { ...OK, items, bundle: null, bundle_note: '目安が出ない品があるため、セット価格は出していません' }),
    })
    renderAppraisal()

    // 最初の表示は bundle_note をそのまま使う
    expect(await screen.findByText('目安が出ない品があるため、セット価格は出していません')).toBeInTheDocument()
    expect(screen.getByText('目安なし')).toBeInTheDocument()

    // 目安のある品を外しても、目安の無い品がオンのままなら呼ばない
    await user.click(screen.getByRole('checkbox', { name: /1\. ニコン/ }))
    expect(await screen.findByText('目安が出ない品があるため、セット価格は出せません。価格はご自分で決めてください')).toBeInTheDocument()
    expect(calls.some((c) => c.key === 'POST /ai/bundle-price')).toBe(false)
  })

  it('「セットで出品フォームに入れる」で、題名・説明・いちばん多いカテゴリ・いちばん悪い状態・セット価格を渡す', async () => {
    const user = userEvent.setup()
    mockFetch({ 'POST /ai/appraise-photo': () => jsonResponse(200, OK) })
    const onApplyBundle = renderAppraisal()

    await user.click(await screen.findByRole('button', { name: 'セットで出品フォームに入れる' }))
    await waitFor(() => expect(onApplyBundle).toHaveBeenCalledTimes(1))
    const draft = onApplyBundle.mock.calls[0][0]
    expect(draft).toEqual({
      title: 'まとめ売り3点:ニコン フィルムカメラ・革のストラップ・カメラの本',
      description: expect.stringContaining('1. ニコン フィルムカメラ(状態:目立った傷や汚れなし)'),
      category: 'Electronics',
      condition: 'Fair',
      brand: '',
      price: 9800,
    })
    expect(draft).not.toHaveProperty('min_price')
    expect(within(document.body).queryByText(/最低価格/)).not.toBeInTheDocument()
  })

  it('no_items(品が見つからない)のときは、「AI 未接続」と言わず、外した数も出す', async () => {
    mockFetch({
      'POST /ai/appraise-photo': () =>
        jsonResponse(200, { ...OK, available: false, source: 'fallback', reason: 'no_items', items: [], excluded_count: 2, bundle: null }),
    })
    renderAppraisal()

    expect(await screen.findByText('写真から、出品できそうな品を見つけられませんでした。1品ずつ入力してください')).toBeInTheDocument()
    expect(screen.getByText('出品できない品の可能性があるものを 2 点外しました')).toBeInTheDocument()
    expect(screen.queryByText('AI 未接続(定型文)')).not.toBeInTheDocument()
    expect(screen.queryByText(/AI 未接続/)).not.toBeInTheDocument()
  })

  it('査定に失敗したら理由を出し、「もう一度試す」で読み直す', async () => {
    const user = userEvent.setup()
    let n = 0
    mockFetch({
      'POST /ai/appraise-photo': () => {
        n += 1
        return n === 1 ? jsonResponse(500, {}) : jsonResponse(200, OK)
      },
    })
    renderAppraisal()

    expect(await screen.findByText('写真を査定できませんでした')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'もう一度試す' }))
    expect(await screen.findByText('ニコン フィルムカメラ')).toBeInTheDocument()
  })
})

