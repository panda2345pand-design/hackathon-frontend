import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { jsonResponse, makeItem, mockFetch, renderPage } from '../test/helpers'
import type { AutoNegotiation, PriceEstimate } from '../types'
import { defaultMaxPrice } from '../lib/negotiation'
import { AutoNegotiateModal } from './AutoNegotiateModal'

const ITEM = makeItem({ id: 'i1', price: 6500, auto_negotiation: true })

const AGREED: AutoNegotiation = {
  id: 'n1',
  item_id: 'i1',
  outcome: 'agreed',
  agreed_price: 5800,
  list_price: 6500,
  max_price: 6000,
  rounds: [
    { round: 1, buyer_offer: 4900, buyer_message: '4,900円でいかがでしょうか。', seller_ask: 6300, seller_message: '6,300円までなら。' },
    { round: 2, buyer_offer: 5300, buyer_message: 'では5,300円で。', seller_ask: 6000, seller_message: '6,000円でどうでしょう。' },
    { round: 3, buyer_offer: 5900, buyer_message: '5,900円まで出せます。', seller_ask: 5700, seller_message: 'ありがとうございます。' },
  ],
  offer_id: 'o9',
  source: 'gemini',
  rule: '買い手の提示が売り手の提示以上になった往復で、2 つの中間の金額で合意します。',
  ai_inputs: { given: ['商品名', '各往復の提示額'], withheld: ['売り手の最低価格', '買い手の上限'] },
  created_at: '2026-11-15T01:00:00Z',
}

const NO_DEAL: AutoNegotiation = {
  ...AGREED,
  id: 'n2',
  outcome: 'no_deal',
  agreed_price: null,
  max_price: 3000,
  offer_id: null,
  source: 'fallback',
  rounds: [1, 2, 3, 4].map((round) => ({
    round,
    buyer_offer: 2000 + round * 250,
    buyer_message: `買い手 ${round}`,
    seller_ask: 6500 - round * 250,
    seller_message: `売り手 ${round}`,
  })),
  rule: '4 往復しても買い手の提示が売り手の提示に届かなかったので、不成立です。',
}

const ESTIMATE: PriceEstimate = {
  predicted_price: 5600,
  low: 4800,
  high: 6400,
  currency: 'JPY',
  basis: [],
  model: null,
  available: true,
}

function renderModal(props: { estimate?: PriceEstimate; stepMs?: number } = {}) {
  const onClose = vi.fn()
  const onPurchase = vi.fn()
  const onSettled = vi.fn()
  renderPage(
    <AutoNegotiateModal
      item={ITEM}
      opened
      onClose={onClose}
      onPurchase={onPurchase}
      onSettled={onSettled}
      // テストでは吹き出しの間隔を長くして、「すべて表示」を押す前に勝手に進まないようにする
      stepMs={props.stepMs ?? 60_000}
      estimate={props.estimate}
    />,
  )
  return { onClose, onPurchase, onSettled }
}

/** 「視差効果を減らす」を選んでいる端末のふりをする */
function stubReducedMotion() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }))
}

async function start(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: '交渉を始める' }))
}

describe('defaultMaxPrice', () => {
  it('出品価格の 90% を 100 円単位に切り捨てる', () => {
    expect(defaultMaxPrice(6500)).toBe(5800)
    expect(defaultMaxPrice(3000)).toBe(2700)
  })

  it('安い商品でも 1 円以上になる', () => {
    expect(defaultMaxPrice(100)).toBe(90)
    expect(defaultMaxPrice(1)).toBe(1)
  })
})

describe('AutoNegotiateModal', () => {
  it('はじめは出品価格の 90% が上限に入っていて、AI の目安をヒントに使える', async () => {
    const user = userEvent.setup()
    mockFetch({})
    renderModal({ estimate: ESTIMATE })

    const input = await screen.findByLabelText(/出せる上限/)
    expect(input).toHaveValue('¥5,800')
    expect(screen.getByText(/最大 4 往復/)).toBeInTheDocument()
    // 上限は、合意しても不成立でも、出品者には表示されない(不成立のときに最後の提示として出ていたのは、2026-12-08 に規則を直した)
    expect(screen.getByText(/あなたの上限も、合意しても不成立でも、出品者には表示されません\(合意額が、上限と同じ金額になることはあります\)/)).toBeInTheDocument()
    expect(screen.queryByText(/最後の提示として表示されます/)).not.toBeInTheDocument()
    expect(screen.getByText('AI の適正価格の目安:¥5,600')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'この金額を上限にする' }))
    expect(input).toHaveValue('¥5,600')
  })

  it('合意: やりとりを 1 個ずつ出し、「すべて表示」のあとに合意額・値引き・決め方・出どころを出す', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, AGREED) })
    const { onSettled } = renderModal()

    const input = await screen.findByLabelText(/出せる上限/)
    await user.clear(input)
    await user.type(input, '6000')
    await start(user)

    // まず 1 個目(買い手の AI)だけが出る。結果はまだ出さない
    const log = await screen.findByRole('log', { name: 'AI 同士のやりとり' })
    expect(within(log).getAllByRole('group')).toHaveLength(1)
    expect(within(log).getByRole('group', { name: '1 往復目・あなたの AI:¥4,900' })).toHaveTextContent('4,900円でいかがでしょうか。')
    expect(screen.queryByText('合意')).not.toBeInTheDocument()
    // 決め方と出どころは、途中でも出ている
    expect(screen.getByText(AGREED.rule)).toBeInTheDocument()
    expect(screen.getByText('Gemini が作成')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'すべて表示' }))

    expect(within(log).getAllByRole('group')).toHaveLength(6)
    expect(within(log).getByRole('group', { name: '3 往復目・出品者の AI:¥5,700' })).toBeInTheDocument()
    expect(screen.getByText('合意')).toBeInTheDocument()
    expect(screen.getByText('¥5,800', { selector: '.ng-deal__amt' })).toBeInTheDocument()
    // 得を円で見せる数直線:合意額 ── あなたの上限 ── 出品価格。緑の区間が、あなたの得(上限 − 合意額)
    const bar = screen.getByRole('group', { name: 'あなたの得 ¥200(あなたの上限 ¥6,000 − 合意額 ¥5,800)' })
    expect(within(bar).getByText('合意額')).toBeInTheDocument()
    expect(within(bar).getByText('あなたの上限')).toBeInTheDocument()
    expect(within(bar).getByText('出品価格')).toBeInTheDocument()
    expect(within(bar).getByText('¥200')).toBeInTheDocument()
    // Gemini に渡すもの・渡さないもの:サーバーが返した項目の名前を出す
    await user.click(screen.getByRole('button', { name: 'Gemini に渡すもの・渡さないもの' }))
    expect(within(await screen.findByRole('list', { name: '渡すもの' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(
      AGREED.ai_inputs?.given,
    )
    expect(within(screen.getByRole('list', { name: '渡さないもの' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(
      AGREED.ai_inputs?.withheld,
    )
    // 買い手本人の得:入れた上限と比べて、いくら安く買えるか(主役)。出品価格と比べた値引きは、その下に参考として出す
    expect(screen.getByText('あなたが入れた上限 ¥6,000 より ¥200 安く買えます')).toBeInTheDocument()
    expect(screen.getByText('出品価格 ¥6,500 より ¥700 安い(11% 引き)')).toBeInTheDocument()
    expect(screen.getByText('あなたの上限:¥6,000(出品者には表示されません)')).toBeInTheDocument()
    // 売り手の最低価格・2 人の得の合計・分け方の割合は、取引ごとの画面に出さない
    expect(screen.queryByText(/最低価格より|得の合計|分け方/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'すべて表示' })).not.toBeInTheDocument()

    expect(calls.find((c) => c.key === 'POST /items/i1/auto-negotiate')?.body).toEqual({ max_price: 6000 })
    expect(onSettled).toHaveBeenCalledWith(AGREED)
  })

  it('間隔をおいて、吹き出しが自動で最後まで進む', async () => {
    const user = userEvent.setup()
    mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, AGREED) })
    renderModal({ stepMs: 5 })

    await start(user)

    expect(await screen.findByText('合意')).toBeInTheDocument()
    expect(within(screen.getByRole('log')).getAllByRole('group')).toHaveLength(6)
  })

  it('動きを減らす設定の人には、最初から全部を見せる', async () => {
    const user = userEvent.setup()
    stubReducedMotion()
    mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, AGREED) })
    renderModal()

    await start(user)

    expect(await screen.findByText('合意')).toBeInTheDocument()
    expect(within(screen.getByRole('log')).getAllByRole('group')).toHaveLength(6)
    expect(screen.queryByRole('button', { name: 'すべて表示' })).not.toBeInTheDocument()
  })

  it('「この金額で購入する」で、購入の確認へ引き継ぐ', async () => {
    const user = userEvent.setup()
    stubReducedMotion()
    mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, AGREED) })
    const { onPurchase } = renderModal()

    await start(user)
    await user.click(await screen.findByRole('button', { name: 'この金額で購入する' }))

    expect(onPurchase).toHaveBeenCalledTimes(1)
  })

  it('不成立: その旨と決め方を出し、「上限を変えてもう一度」で入力に戻れる(入れた上限は残る)', async () => {
    const user = userEvent.setup()
    stubReducedMotion()
    const { calls } = mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, NO_DEAL) })
    renderModal()

    const input = await screen.findByLabelText(/出せる上限/)
    await user.clear(input)
    await user.type(input, '3000')
    await start(user)

    expect(await screen.findByText('不成立')).toBeInTheDocument()
    expect(within(screen.getByRole('log')).getAllByRole('group')).toHaveLength(8)
    expect(screen.getByText(NO_DEAL.rule)).toBeInTheDocument()
    expect(screen.getByText('AI 未接続(定型文)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'この金額で購入する' })).not.toBeInTheDocument()
    // 提示のどれかが上限と同じ金額の記録(2026-12-08 より前の規則の不成立)では、「表示されません」とは書かない
    expect(screen.getByText('あなたの上限:¥3,000(この金額は、あなたの提示として出品者にも表示されています)')).toBeInTheDocument()
    // 不成立のときは、得の数直線を出さない(合意額が無い)。Gemini に渡すもの・渡さないものは、不成立でも出す
    expect(screen.queryByRole('group', { name: /あなたの得/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/あなたの得/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gemini に渡すもの・渡さないもの' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '上限を変えてもう一度' }))

    expect(screen.getByLabelText(/出せる上限/)).toHaveValue('¥3,000')
    expect(screen.queryByRole('log')).not.toBeInTheDocument()

    // 上限を上げて、もう一度呼べる
    await user.clear(screen.getByLabelText(/出せる上限/))
    await user.type(screen.getByLabelText(/出せる上限/), '4000')
    await start(user)
    await screen.findByText('不成立')
    expect(calls.filter((c) => c.key === 'POST /items/i1/auto-negotiate').map((c) => c.body)).toEqual([
      { max_price: 3000 },
      { max_price: 4000 },
    ])
  })

  it('上限が空なら API を呼ばずにエラーを出す', async () => {
    const user = userEvent.setup()
    const { calls } = mockFetch({})
    renderModal()

    await user.clear(await screen.findByLabelText(/出せる上限/))
    await start(user)

    expect(screen.getByText('出せる上限を 1 円以上の整数で入力してください')).toBeInTheDocument()
    expect(calls).toHaveLength(0)
  })

  it.each([
    [403, 'own_item', '自分の商品です'],
    [409, 'sold_out', '売り切れました'],
    [409, 'auto_negotiation_disabled', 'AI 交渉を受け付けていません'],
    [429, 'too_many_negotiations', 'AI 交渉回数の上限に達しました'],
  ])('エラー %i %s のとき「%s」と出し、入力はそのまま残す', async (status, code, title) => {
    const user = userEvent.setup()
    mockFetch({
      'POST /items/i1/auto-negotiate': () => jsonResponse(status, { detail: { code, message: 'サーバーの文' } }),
    })
    const { onPurchase } = renderModal()

    await start(user)

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(title)).toBeInTheDocument()
    expect(within(alert).queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByLabelText(/出せる上限/)).toHaveValue('¥5,800')
    expect(onPurchase).not.toHaveBeenCalled()
  })

  it('already_agreed のときは、合意した金額での購入へ進める', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /items/i1/auto-negotiate': () =>
        jsonResponse(409, { detail: { code: 'already_agreed', message: 'すでに承諾済みの交渉があります' } }),
    })
    const { onPurchase } = renderModal()

    await start(user)

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('すでに合意しています')).toBeInTheDocument()
    await user.click(within(alert).getByRole('button', { name: '合意した金額で購入に進む' }))
    expect(onPurchase).toHaveBeenCalledTimes(1)
  })

  it('知らないエラーは、サーバーの文をそのまま出す', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /items/i1/auto-negotiate': () =>
        jsonResponse(500, { detail: { code: 'boom', message: 'サーバーで問題が起きました' } }),
    })
    renderModal()

    await start(user)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('交渉を始められませんでした')
    expect(alert).toHaveTextContent('サーバーで問題が起きました')
  })

  it('max_price が無い応答(古い形)でも壊れない', async () => {
    const user = userEvent.setup()
    stubReducedMotion()
    const { max_price: _omit, ...withoutMax } = AGREED
    mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, withoutMax) })
    renderModal()

    await start(user)

    expect(await screen.findByText('合意')).toBeInTheDocument()
    expect(screen.queryByText(/あなたの上限/)).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /あなたの得/ })).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'この金額で購入する' })).toBeEnabled())
  })

  it('ai_inputs が無い応答(古いバックエンド)では、「Gemini に渡すもの」を出さない(決め打ちの一覧で埋めない)', async () => {
    const user = userEvent.setup()
    stubReducedMotion()
    const { ai_inputs: _omit, ...withoutInputs } = AGREED
    mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, withoutInputs) })
    renderModal()

    await start(user)

    expect(await screen.findByText('合意')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Gemini に渡すもの/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/渡さないもの/)).not.toBeInTheDocument()
  })

  it.each([
    ['上限が出品価格以上(出品価格で合意)', { agreed_price: 6500, max_price: 9000 }],
    ['合意額が上限ちょうど', { agreed_price: 6000, max_price: 6000 }],
  ])('%s のときは、得の数直線を出さない(文だけ)', async (_name, over) => {
    const user = userEvent.setup()
    stubReducedMotion()
    mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, { ...AGREED, ...over }) })
    renderModal()

    await start(user)

    expect(await screen.findByText('合意')).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /あなたの得/ })).not.toBeInTheDocument()
    expect(screen.getByText(/あなたが入れた上限 ¥[0-9,]+ (より|ちょうど)/)).toBeInTheDocument()
  })

  describe('買い手 AI のキャラ選び', () => {
    it('10 のキャラが選べ、はじめは「標準」。どれでも金額は規則が決めると書いてある', async () => {
      mockFetch({})
      renderModal()

      const group = await screen.findByRole('group', { name: 'あなたの AI のキャラ' })
      const radios = within(group).getAllByRole('radio')
      expect(radios).toHaveLength(10)
      expect(within(group).getByRole('radio', { name: /標準/ })).toBeChecked()
      expect(within(group).getByRole('radio', { name: /大阪のおばちゃん/ })).not.toBeChecked()
      expect(within(group).getByRole('radio', { name: /ていねいな執事/ })).toBeInTheDocument()
      expect(within(group).getByRole('radio', { name: /熱血マニア/ })).toBeInTheDocument()
      expect(screen.getByText('どのキャラを選んでも、金額は公開した規則が決めるので偏りません')).toBeInTheDocument()
    })

    it('大阪のおばちゃんを選ぶと persona を送り、結果の上にキャラのバッジを出す', async () => {
      const user = userEvent.setup()
      stubReducedMotion()
      const { calls } = mockFetch({
        'POST /items/i1/auto-negotiate': () => jsonResponse(200, { ...AGREED, persona: 'osaka' }),
      })
      renderModal()

      await user.click(await screen.findByRole('radio', { name: /大阪のおばちゃん/ }))
      expect(screen.getByText('「もう一声まけて〜」')).toBeInTheDocument()
      await start(user)

      expect(await screen.findByText('合意')).toBeInTheDocument()
      expect(screen.getByLabelText('あなたの AI のキャラ:大阪のおばちゃん')).toBeInTheDocument()
      expect(calls.find((c) => c.key === 'POST /items/i1/auto-negotiate')?.body).toEqual({
        max_price: 5800,
        persona: 'osaka',
      })
    })

    it('応答に persona が無い(古いバックエンド)ときは、選んだキャラのバッジを出す', async () => {
      const user = userEvent.setup()
      stubReducedMotion()
      mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, AGREED) })
      renderModal()

      await user.click(await screen.findByRole('radio', { name: /ていねいな執事/ }))
      await start(user)

      expect(await screen.findByText('合意')).toBeInTheDocument()
      expect(screen.getByLabelText('あなたの AI のキャラ:ていねいな執事')).toBeInTheDocument()
    })

    it('標準のままなら、body は前と同じ(persona を送らない)', async () => {
      const user = userEvent.setup()
      stubReducedMotion()
      const { calls } = mockFetch({ 'POST /items/i1/auto-negotiate': () => jsonResponse(200, AGREED) })
      renderModal()

      await start(user)

      expect(await screen.findByText('合意')).toBeInTheDocument()
      expect(screen.getByLabelText('あなたの AI のキャラ:標準')).toBeInTheDocument()
      expect(calls.find((c) => c.key === 'POST /items/i1/auto-negotiate')?.body).toEqual({ max_price: 5800 })
    })
  })

  describe('進め方', () => {
    it('選ばなければバランス。早くまとめるを選ぶと pace を送り、結果に進め方のバッジを出す', async () => {
      const user = userEvent.setup()
      stubReducedMotion()
      const { calls } = mockFetch({
        'POST /items/i1/auto-negotiate': () => jsonResponse(200, { ...AGREED, pace: 'quick' }),
      })
      renderModal()

      expect(await screen.findByRole('radio', { name: 'バランス' })).toBeChecked()
      await user.click(screen.getByRole('radio', { name: '早くまとめる' }))
      expect(screen.getByText(/相手に多めに譲ります/)).toBeInTheDocument()
      await start(user)

      expect(await screen.findByText('合意')).toBeInTheDocument()
      expect(screen.getByLabelText('進め方:早くまとめる')).toBeInTheDocument()
      expect(calls.find((c) => c.key === 'POST /items/i1/auto-negotiate')?.body).toEqual({ max_price: 5800, pace: 'quick' })
    })
  })
})
