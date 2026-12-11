import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'
import type { NegotiationPreview } from '../types'
import { PlaygroundPage } from './PlaygroundPage'

const AGREED: NegotiationPreview = {
  outcome: 'agreed',
  agreed_price: 4300,
  list_price: 5000,
  rounds: [
    { round: 1, buyer_offer: 3500, buyer_message: 'はじめまして。', seller_ask: 4800, seller_message: 'ご提案ありがとうございます。' },
    { round: 2, buyer_offer: 4300, buyer_message: 'では、¥4,300では。', seller_ask: 4300, seller_message: 'ありがとうございます。' },
  ],
  source: 'fallback',
  rule: '合意するかどうかは、買い手の上限が売り手の最低価格以上かどうかだけで決まります。',
  ai_inputs: { given: ['商品名', '各往復の提示額'], withheld: ['売り手の最低価格', '買い手の上限'] },
}

const NO_DEAL: NegotiationPreview = {
  ...AGREED,
  outcome: 'no_deal',
  agreed_price: null,
  rounds: [1, 2, 3, 4].map((round) => ({
    round,
    buyer_offer: 3000 + round * 100,
    buyer_message: `買い手 ${round}`,
    seller_ask: 4900 - round * 100,
    seller_message: `売り手 ${round}`,
  })),
}

const signedOut = { status: 'signedOut' as const, user: null }

/** いまの URL の ?以降を画面に出す(自動再生のあと、URL から autoplay が消えたかを確かめる) */
function SearchProbe() {
  return <output data-testid="search">{useLocation().search}</output>
}

describe('PlaygroundPage(規則の試し台)', () => {
  it('ログインしていなくても開け、入力した 3 つの数字で試すと往復と合意額が出る', async () => {
    const { calls } = mockFetch({ 'POST /ai/negotiation-preview': () => jsonResponse(200, AGREED) })
    renderPage(<App />, '/playground', signedOut)

    expect(await screen.findByRole('heading', { level: 1, name: 'AI 交渉の試し台' })).toBeInTheDocument()
    expect(screen.getByText(/売り手の最低価格は、買い手に表示されません/)).toBeInTheDocument()

    const user = userEvent.setup()
    const max = screen.getByLabelText(/買い手の上限/)
    await user.clear(max)
    await user.type(max, '4600')
    await user.click(screen.getByRole('button', { name: '試す' }))

    const results = await screen.findByRole('region', { name: '交渉の結果' })
    expect(calls.find((c) => c.key === 'POST /ai/negotiation-preview')?.body).toEqual({
      list_price: 5000,
      min_price: 4000,
      max_price: 4600,
    })
    // 呼び名は「買い手の AI / 売り手の AI」(どちらの席でもないので「あなたの AI」にしない)
    expect(await within(results).findByText('売り手の AI', {}, { timeout: 3000 })).toBeInTheDocument()
    // 合意した往復は、買い手の提示 = 売り手の提示 = 合意額(吹き出し 2 つと、合意の枠に同じ金額が出る)
    expect(await within(results).findByText(/最低価格 ¥4,000 以上・上限 ¥4,600 以下の金額です/, {}, { timeout: 4000 })).toBeInTheDocument()
    expect(within(results).getByText('合意')).toBeInTheDocument()
    expect(within(results).getAllByText('¥4,300')).toHaveLength(3)
  })

  it('見本の「不成立になる例」を押すと、その数字で送り、不成立と出る', async () => {
    const { calls } = mockFetch({ 'POST /ai/negotiation-preview': () => jsonResponse(200, NO_DEAL) })
    renderPage(<PlaygroundPage stepMs={1} />, '/playground', signedOut)

    await userEvent.setup().click(screen.getByRole('button', { name: '不成立になる例' }))

    expect(await screen.findByText('不成立', {}, { timeout: 3000 })).toBeInTheDocument()
    // 両方の数字を入れた本人が見ているので、どれだけ届かなかったかを出す
    expect(screen.getByText(/買い手の上限 ¥3,900 が、売り手の最低価格 ¥4,200 に ¥300 届きませんでした/)).toBeInTheDocument()
    expect(screen.getByText(/実際の交渉では、相手の限度額に関わる金額は表示しません/)).toBeInTheDocument()
    expect(calls[0].body).toEqual({ list_price: 5000, min_price: 4200, max_price: 3900 })

    // Gemini に渡すもの・渡さないもの:試し台は Gemini を使わないので、「実際の交渉でも」と範囲を付けて出す(不成立でも出す)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Gemini に渡すもの・渡さないもの' }))
    expect(within(await screen.findByRole('list', { name: '渡さないもの' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '売り手の最低価格',
      '買い手の上限',
    ])
    expect(screen.getByText(/この試し台は Gemini を使わず、定型文で流します。実際の交渉でも、/)).toBeInTheDocument()
  })

  it('最低価格が出品価格より高いと、送らずに欄の下で知らせる', async () => {
    const { calls } = mockFetch({})
    renderPage(<PlaygroundPage stepMs={1} />, '/playground', signedOut)
    const user = userEvent.setup()

    const min = screen.getByLabelText(/売り手の最低価格/)
    await user.clear(min)
    await user.type(min, '6000')
    const max = screen.getByLabelText(/買い手の上限/)
    await user.clear(max)
    await user.click(screen.getByRole('button', { name: '試す' }))

    expect(screen.getByText('出品価格以下にしてください')).toBeInTheDocument()
    expect(screen.getByText('買い手の上限を 1 円以上の整数で入力してください')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it('一度試したあとに入力を間違えたら、前の結果を消す(新しい数字の結果に見えないように)', async () => {
    const { calls } = mockFetch({ 'POST /ai/negotiation-preview': () => jsonResponse(200, AGREED) })
    renderPage(<PlaygroundPage stepMs={1} />, '/playground', signedOut)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: '試す' }))
    expect(await screen.findByRole('log')).toBeInTheDocument()

    const min = screen.getByLabelText(/売り手の最低価格/)
    await user.clear(min)
    await user.type(min, '999999')
    await user.click(screen.getByRole('button', { name: '試す' }))

    expect(screen.getByText('出品価格以下にしてください')).toBeInTheDocument()
    expect(screen.queryByRole('log')).not.toBeInTheDocument()
    expect(calls).toHaveLength(1)
  })

  it('サーバーがエラーを返したら、その文を出す', async () => {
    mockFetch({
      'POST /ai/negotiation-preview': () =>
        jsonResponse(422, { detail: { code: 'invalid_min_price', message: '最低価格は出品価格以下にしてください' } }),
    })
    renderPage(<PlaygroundPage stepMs={1} />, '/playground', signedOut)

    await userEvent.setup().click(screen.getByRole('button', { name: '試す' }))

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('最低価格は出品価格以下にしてください')).toBeInTheDocument()
  })

  it('?autoplay=1 で開くと、見本の「合意する例」を 1 回だけ自動で流し、URL から autoplay を消す', async () => {
    const { calls } = mockFetch({ 'POST /ai/negotiation-preview': () => jsonResponse(200, AGREED) })
    renderPage(
      <>
        <PlaygroundPage stepMs={1} />
        <SearchProbe />
      </>,
      '/playground?autoplay=1',
      signedOut,
    )

    const results = await screen.findByRole('region', { name: '交渉の結果' })
    const meter = within(results).getByRole('group', { name: '2つの AI の歩み寄り状況' })
    // メーターは、やりとりの log の外に置く
    expect(within(results).getByRole('log')).not.toContainElement(meter)
    expect(await within(results).findByText('合意', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(within(meter).getByText('2つの AI が一致')).toBeInTheDocument()
    expect(within(meter).getByText('一致 ¥4,300')).toBeInTheDocument()
    expect(within(meter).getByText('買い手側 ¥4,300')).toBeInTheDocument()
    expect(within(meter).getByText('売り手側 ¥4,300')).toBeInTheDocument()
    // 合意の枠には、1 回だけ光る演出の印を付ける
    expect(within(results).getByText('¥4,300', { selector: '.ng-deal__amt' }).closest('.ng-deal')).toHaveClass('nego-deal-climax')
    // 定型文であることと、本物の Gemini をどこで試せるかを添える
    expect(within(results).getByText(/本物の Gemini のせりふは、ログイン後に商品ページの「AI に交渉を任せる」から試せます/)).toBeInTheDocument()

    const previews = calls.filter((c) => c.key === 'POST /ai/negotiation-preview')
    expect(previews).toHaveLength(1)
    expect(previews[0].body).toEqual({ list_price: 5000, min_price: 4000, max_price: 4500 })
    expect(screen.getByTestId('search')).toHaveTextContent(/^$/)
  })

  it('自動で流したあとも、「不成立になる例」を押して手動で切り替えられる', async () => {
    const { calls } = mockFetch({
      'POST /ai/negotiation-preview': (init) =>
        jsonResponse(200, (JSON.parse(String(init?.body)) as { max_price: number }).max_price === 3900 ? NO_DEAL : AGREED),
    })
    renderPage(<PlaygroundPage stepMs={1} />, '/playground?autoplay=1', signedOut)

    const results = await screen.findByRole('region', { name: '交渉の結果' })
    expect(await within(results).findByText('合意', {}, { timeout: 3000 })).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: '不成立になる例' }))

    expect(await screen.findByText('不成立', {}, { timeout: 3000 })).toBeInTheDocument()
    const meter = screen.getByRole('group', { name: '2つの AI の歩み寄り状況' })
    expect(within(meter).getByText('今回は折り合わず')).toBeInTheDocument()
    expect(within(meter).getByText('差 ¥1,100')).toBeInTheDocument()
    expect(screen.queryByText('合意')).not.toBeInTheDocument()
    const previews = calls.filter((c) => c.key === 'POST /ai/negotiation-preview')
    expect(previews.map((c) => c.body)).toEqual([
      { list_price: 5000, min_price: 4000, max_price: 4500 },
      { list_price: 5000, min_price: 4200, max_price: 3900 },
    ])
  })
})
