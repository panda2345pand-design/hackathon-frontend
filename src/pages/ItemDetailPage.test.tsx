import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRealtimeConnection } from '../lib/realtime'
import { connectRealtime, jsonResponse, makeItem, mockFetch, renderPage, resetRealtimeToken } from '../test/helpers'
import type { AutoNegotiation, ItemDetail, Offer } from '../types'
import { ItemDetailPage } from './ItemDetailPage'

type Routes_ = Parameters<typeof mockFetch>[0]

const NEGOTIATION: AutoNegotiation = {
  id: 'n1',
  item_id: 'i1',
  outcome: 'agreed',
  agreed_price: 5800,
  list_price: 6500,
  max_price: 6000,
  rounds: [
    { round: 1, buyer_offer: 5900, buyer_message: '5,900円でお願いします。', seller_ask: 5700, seller_message: '承知しました。' },
  ],
  offer_id: 'o9',
  source: 'gemini',
  rule: '買い手の提示が売り手の提示以上になった往復で、2 つの中間の金額で合意します。',
  ai_inputs: { given: ['商品名', '各往復の提示額'], withheld: ['売り手の最低価格', '買い手の上限'] },
  created_at: '2026-11-15T01:00:00Z',
}

const ACCEPTED: Offer = {
  id: 'o9',
  item_id: 'i1',
  item_title: 'Nintendo Switch Case',
  buyer: { id: 'alice', name: 'アリス' },
  amount: 5800,
  message: null,
  ai_comment: null,
  status: 'accepted',
  created_at: '2026-11-15T01:00:00Z',
}

/** 商品ページが開いたときに読む API をまとめて用意する。足りないものだけ routes で足す */
function mockDetail(item: ItemDetail, routes: Routes_ = {}) {
  return mockFetch({
    'GET /items/i1': () => jsonResponse(200, item),
    'GET /items/i1/price-estimate': () =>
      jsonResponse(200, { predicted_price: null, low: null, high: null, currency: 'JPY', basis: [], model: null, available: false }),
    'GET /items/i1/similar': () => jsonResponse(200, { cluster_id: null, cluster_label: null, items: [] }),
    'GET /me/offers': () => jsonResponse(200, { offers: [] }),
    'GET /me/orders': () => jsonResponse(200, { orders: [] }),
    'GET /items/i1/offers': () => jsonResponse(200, { offers: [] }),
    'GET /items/i1/negotiations': () => jsonResponse(200, { negotiations: [] }),
    ...routes,
  })
}

afterEach(() => {
  resetRealtimeToken()
  vi.unstubAllEnvs()
})

/** ヘッダーのベルの代わりに、WebSocket をつなぐ役 */
function Realtime() {
  useRealtimeConnection()
  return null
}

function renderDetail(auth: Parameters<typeof renderPage>[2] = {}, realtime = false) {
  return renderPage(
    <>
      {realtime && <Realtime />}
      <Routes>
        <Route path="/items/:id" element={<ItemDetailPage />} />
        <Route path="/login" element={<p>ログイン画面</p>} />
      </Routes>
    </>,
    '/items/i1',
    auth,
  )
}

describe('ItemDetailPage(買い手)', () => {
  it('auto_negotiation が true の商品には「AI に交渉を任せる」を出す', async () => {
    mockDetail(makeItem({ price: 6500, auto_negotiation: true, min_price: null }))
    renderDetail()

    expect(await screen.findByRole('button', { name: 'AI に交渉を任せる' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '購入する' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '価格交渉する' })).toBeInTheDocument()
    // 最低価格は買い手には来ない(null)。画面にも出さない
    expect(screen.queryByText(/最低価格/)).not.toBeInTheDocument()
  })

  it('古い応答(新しい項目が無い)でも今までどおり表示し、AI 交渉のボタンや AI 画像の注記は出さない', async () => {
    const { calls } = mockDetail(makeItem({ price: 6500 }))
    renderDetail()

    expect(await screen.findByRole('button', { name: '購入する' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '価格交渉する' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'AI に交渉を任せる' })).not.toBeInTheDocument()
    expect(screen.queryByText(/AI が作ったイメージ画像/)).not.toBeInTheDocument()
    // AI 交渉が無い商品では、交渉の記録は読みにいかない(承諾された価格交渉を出すため、/me/offers は読む)
    expect(calls.some((c) => c.key === 'GET /items/i1/negotiations')).toBe(false)
  })

  it('AI 交渉が合意したら、購入の確認に合意した金額が出る', async () => {
    const user = userEvent.setup()
    // 動きを減らす設定にして、やりとりを最初から全部出す
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
    }))
    let agreed = false
    mockDetail(makeItem({ price: 6500, auto_negotiation: true }), {
      'POST /items/i1/auto-negotiate': () => {
        agreed = true
        return jsonResponse(200, NEGOTIATION)
      },
      // 合意すると、サーバー側に承諾済みの交渉ができる
      'GET /me/offers': () => jsonResponse(200, { offers: agreed ? [ACCEPTED] : [] }),
    })
    renderDetail()

    await user.click(await screen.findByRole('button', { name: 'AI に交渉を任せる' }))
    await user.click(await screen.findByRole('button', { name: '交渉を始める' }))
    const dialog = await screen.findByRole('dialog', { name: 'AI に交渉を任せる' })
    await user.click(await within(dialog).findByRole('button', { name: 'この金額で購入する' }))

    const purchase = await screen.findByRole('dialog', { name: '購入の確認' })
    expect(await within(purchase).findByText('¥5,800')).toBeInTheDocument()
    expect(within(purchase).getByText('価格交渉が成立した金額です(出品価格 ¥6,500)')).toBeInTheDocument()
  })

  it('すでに合意した金額があるときは、その金額と購入のボタンを出し、AI 交渉のボタンは出さない', async () => {
    mockDetail(makeItem({ price: 6500, auto_negotiation: true }), {
      'GET /me/offers': () => jsonResponse(200, { offers: [ACCEPTED] }),
    })
    renderDetail()

    expect(await screen.findByText('¥5,800 で交渉が成立しています')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'この金額で購入する' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'AI に交渉を任せる' })).not.toBeInTheDocument()
  })

  it('人どうしの価格交渉が承諾されているときも、購入の確認を開く前に、承諾された金額で買えることを出す', async () => {
    mockDetail(makeItem({ price: 6500 }), {
      'GET /me/offers': () => jsonResponse(200, { offers: [{ ...ACCEPTED, amount: 6000, message: '6,000円でいかがですか' }] }),
    })
    renderDetail()

    expect(await screen.findByText('¥6,000 で交渉が成立しています')).toBeInTheDocument()
    expect(screen.getByText('出品価格 ¥6,500 ではなく、成立した金額で購入できます。')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'この金額で購入する' })).toBeInTheDocument()
  })

  it('自分が買った商品には「売り切れました」ではなく「この商品を購入しました」を出す', async () => {
    mockDetail(makeItem({ price: 6500, status: 'sold' }), {
      'GET /me/orders': () =>
        jsonResponse(200, {
          orders: [{ id: 'order1', item_id: 'i1', item_title: 'Nintendo Switch Case', price: 5800, created_at: '2026-11-15T02:00:00Z' }],
        }),
    })
    renderDetail()

    expect(await screen.findByText('この商品を購入しました')).toBeInTheDocument()
    expect(screen.getByText('¥5,800 で購入しました。マイページの「購入した商品」で確認できます。')).toBeInTheDocument()
    expect(screen.queryByText('この商品は売り切れました')).not.toBeInTheDocument()
  })

  it('ほかの人が買った商品には「この商品は売り切れました」を出す', async () => {
    mockDetail(makeItem({ status: 'sold' }))
    renderDetail()

    expect(await screen.findByText('この商品は売り切れました')).toBeInTheDocument()
    expect(screen.queryByText('この商品を購入しました')).not.toBeInTheDocument()
  })

  it('ログインしていない人が「AI に交渉を任せる」を押すと、ログイン画面へ行く', async () => {
    const user = userEvent.setup()
    mockDetail(makeItem({ auto_negotiation: true }))
    renderDetail({ status: 'signedOut', user: null })

    await user.click(await screen.findByRole('button', { name: 'AI に交渉を任せる' }))

    expect(await screen.findByText('ログイン画面')).toBeInTheDocument()
  })

  it('AI が作った画像には、実物の写真ではないと書く。売り切れは日本語で出す', async () => {
    mockDetail(
      makeItem({ image_url: 'https://api.example/images/x', image_ai_generated: true, status: 'sold', auto_negotiation: false }),
    )
    renderDetail()

    expect(await screen.findByText('AI が作ったイメージ画像です(実物の写真ではありません)')).toBeInTheDocument()
    expect(screen.getByText('売り切れ')).toBeInTheDocument()
    expect(screen.queryByText('SOLD')).not.toBeInTheDocument()
    const image = screen.getByRole('img', { name: 'Nintendo Switch Case' })
    expect(image).toHaveAttribute('loading', 'lazy')
  })

  it('画像 URL がない対象見本も同梱画像を使い、詳細で AI 画像と明記する', async () => {
    const id = '6787b3db-3693-4a76-8f41-249e39215025'
    mockDetail(makeItem({ id, image_url: null, image_ai_generated: false }))
    renderDetail()

    expect(await screen.findByText('AI が作ったイメージ画像です(実物の写真ではありません)')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Nintendo Switch Case' })).toHaveAttribute(
      'src',
      `/sample-item-images/${id}.webp`,
    )
  })

  it('対象見本 ID でも API の実画像があれば優先し、AI 画像の注記を出さない', async () => {
    const id = '6787b3db-3693-4a76-8f41-249e39215025'
    mockDetail(makeItem({ id, image_url: 'https://api.example/images/real-photo', image_ai_generated: false }))
    renderDetail()

    expect(await screen.findByRole('img', { name: 'Nintendo Switch Case' })).toHaveAttribute(
      'src',
      'https://api.example/images/real-photo',
    )
    expect(screen.queryByText('AI が作ったイメージ画像です(実物の写真ではありません)')).not.toBeInTheDocument()
  })

  it('商品名が同じでも対象外 ID には同梱画像を補わず、AI 画像の注記も出さない', async () => {
    mockDetail(
      makeItem({
        id: 'real-listing-id',
        title: '手編みのマフラー(グレー・長さ160cm)',
        image_url: null,
        image_ai_generated: false,
      }),
    )
    renderDetail()

    expect(await screen.findByRole('heading', { name: '手編みのマフラー(グレー・長さ160cm)' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: '手編みのマフラー(グレー・長さ160cm)' })).not.toBeInTheDocument()
    expect(screen.queryByText('AI が作ったイメージ画像です(実物の写真ではありません)')).not.toBeInTheDocument()
  })
})

describe('ItemDetailPage(出品者)', () => {
  const MINE = makeItem({ price: 6500, seller: { id: 'alice', name: 'アリス' }, auto_negotiation: true, min_price: 5000 })

  it('最低価格と、AI が代わりに交渉した記録(買い手・結果・金額・やりとり)を出す', async () => {
    const user = userEvent.setup()
    mockDetail(MINE, {
      'GET /items/i1/negotiations': () =>
        jsonResponse(200, {
          negotiations: [
            { ...NEGOTIATION, max_price: null, buyer: { id: 'carol', name: 'キャロル' } },
            { ...NEGOTIATION, id: 'n2', outcome: 'no_deal', agreed_price: null, max_price: null, offer_id: null, buyer: { id: 'dave', name: 'デイブ' } },
          ],
        }),
    })
    renderDetail()

    const section = await screen.findByRole('region', { name: 'AI が代わりに交渉した記録' })
    expect(within(section).getByText('¥5,000')).toBeInTheDocument()
    expect(within(section).getByText(/この金額は買い手には見えません/)).toBeInTheDocument()

    expect(await within(section).findByText(/キャロル さん/)).toBeInTheDocument()
    expect(within(section).getByText('¥5,800')).toBeInTheDocument()
    expect(within(section).getByText('合意')).toBeInTheDocument()
    // 出品者本人の得:いま設定している最低価格 ¥5,000 と比べて、いくら高い金額で合意したか。合意した記録にだけ出す(不成立には出さない)。
    // 「あなたが入れた最低価格より」とは書かない(交渉した時点の最低価格は記録に無い。交渉のあとで変えていれば、変えた後の金額との差になる)
    expect(within(section).getAllByText(/いまの最低価格/)).toHaveLength(1)
    expect(within(section).getByText('いまの最低価格 ¥5,000 と比べて ¥800 高い金額で合意しました')).toBeInTheDocument()
    expect(within(section).queryByText(/あなたが入れた最低価格/)).not.toBeInTheDocument()
    // 買い手の上限・2 人の得の合計は出さない
    expect(within(section).queryByText(/上限より|得の合計/)).not.toBeInTheDocument()
    expect(within(section).getByText(/デイブ さん/)).toBeInTheDocument()
    expect(within(section).getByText('不成立')).toBeInTheDocument()

    // やりとりは開いたときに見える。出品者から見ると、自分側は「あなたの AI」
    await user.click(within(section).getAllByRole('button', { name: 'やりとりを見る(1 往復)' })[0])
    expect(await within(section).findByRole('group', { name: '1 往復目・買い手の AI:¥5,900' })).toBeInTheDocument()
    expect(within(section).getByRole('group', { name: '1 往復目・あなたの AI:¥5,700' })).toBeInTheDocument()
    // 出品者の記録にも「Gemini に渡すもの・渡さないもの」を出す(買い手の上限は、Gemini にも渡していない)。開いた記録のやりとりの下に出る
    await user.click(within(section).getByRole('button', { name: 'Gemini に渡すもの・渡さないもの' }))
    expect(within(await within(section).findByRole('list', { name: '渡さないもの' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '売り手の最低価格',
      '買い手の上限',
    ])
    // 出品者に AI 交渉のボタン(買い手用)は出さない
    expect(screen.queryByRole('button', { name: 'AI に交渉を任せる' })).not.toBeInTheDocument()
  })

  it.each([
    ['合意額(¥5,800)より高く変えたあと:差額は出さない', 6000, null],
    ['合意額と同じ金額に変えたあと', 5800, 'いまの最低価格 ¥5,800 と同じ金額で合意しました'],
    ['下げたあと:いまの最低価格との差だと分かるように書く', 4500, 'いまの最低価格 ¥4,500 と比べて ¥1,300 高い金額で合意しました'],
  ])('過去の記録の得は、いまの最低価格と比べた差だと書く(%s)', async (_name, minPrice, text) => {
    // 交渉した時点の最低価格は記録に無い。交渉のあとで最低価格を変えると、変えた後の金額との差になる
    mockDetail(
      { ...MINE, min_price: minPrice },
      { 'GET /items/i1/negotiations': () => jsonResponse(200, { negotiations: [{ ...NEGOTIATION, max_price: null, buyer: { id: 'carol', name: 'キャロル' } }] }) },
    )
    renderDetail()

    const section = await screen.findByRole('region', { name: 'AI が代わりに交渉した記録' })
    expect(await within(section).findByText(/キャロル さん/)).toBeInTheDocument()
    if (text) expect(within(section).getByText(text)).toBeInTheDocument()
    else expect(within(section).queryByText(/いまの最低価格 .* 合意しました/)).not.toBeInTheDocument()
    expect(within(section).queryByText(/あなたが入れた最低価格/)).not.toBeInTheDocument()
  })

  it('開いたままの画面に、AI 交渉が合意した合図が届くと、再読み込みなしで記録と届いた交渉が出る', async () => {
    let agreed = false
    mockDetail(MINE, {
      'GET /items/i1/negotiations': () =>
        jsonResponse(200, { negotiations: agreed ? [{ ...NEGOTIATION, max_price: null, buyer: { id: 'carol', name: 'キャロル' } }] : [] }),
      'GET /items/i1/offers': () =>
        jsonResponse(200, { offers: agreed ? [{ ...ACCEPTED, buyer: { id: 'carol', name: 'キャロル' } }] : [] }),
    })
    renderDetail({}, true)

    const section = await screen.findByRole('region', { name: 'AI が代わりに交渉した記録' })
    expect(await within(section).findByText('まだ AI 同士の交渉はありません。')).toBeInTheDocument()
    const ws = await connectRealtime()

    // ほかの商品の合図では読み直さない
    agreed = true
    act(() => ws.serverSend({ type: 'notification', notification_type: 'auto_negotiation_agreed', item_id: 'other' }))
    expect(within(section).getByText('まだ AI 同士の交渉はありません。')).toBeInTheDocument()

    act(() => ws.serverSend({ type: 'notification', notification_type: 'auto_negotiation_agreed', item_id: 'i1' }))
    expect(await within(section).findByText(/キャロル さん/)).toBeInTheDocument()
    expect(within(section).getByText('合意')).toBeInTheDocument()
    const offers = screen.getByRole('region', { name: '届いた価格交渉' })
    expect(await within(offers).findByText('¥5,800')).toBeInTheDocument()
  })

  it('開いたままの画面に、売れた合図が届くと、売り切れの表示に変わる', async () => {
    let sold = false
    mockDetail(MINE, { 'GET /items/i1': () => jsonResponse(200, sold ? { ...MINE, status: 'sold' } : MINE) })
    renderDetail({}, true)

    expect(await screen.findByText('あなたが出品した商品です')).toBeInTheDocument()
    const ws = await connectRealtime()
    sold = true
    act(() => ws.serverSend({ type: 'notification', notification_type: 'item_sold', item_id: 'i1' }))
    expect(await screen.findByText('この商品は売り切れました')).toBeInTheDocument()
  })

  it('切れているあいだに起きたこと(合図は届かない)が、つながり直した後に画面に出る', async () => {
    let changed = false
    mockDetail(MINE, {
      'GET /items/i1': () => jsonResponse(200, changed ? { ...MINE, status: 'sold' } : MINE),
      'GET /items/i1/negotiations': () =>
        jsonResponse(200, { negotiations: changed ? [{ ...NEGOTIATION, max_price: null, buyer: { id: 'carol', name: 'キャロル' } }] : [] }),
      'GET /items/i1/offers': () =>
        jsonResponse(200, { offers: changed ? [{ ...ACCEPTED, buyer: { id: 'carol', name: 'キャロル' } }] : [] }),
    })
    renderDetail({}, true)

    expect(await screen.findByText('あなたが出品した商品です')).toBeInTheDocument()
    const section = screen.getByRole('region', { name: 'AI が代わりに交渉した記録' })
    expect(await within(section).findByText('まだ AI 同士の交渉はありません。')).toBeInTheDocument()
    const first = await connectRealtime()

    // 切れているあいだに、AI 交渉が合意して、売れた。合図は届かない
    act(() => first.serverClose(1006))
    changed = true
    expect(screen.getByText('あなたが出品した商品です')).toBeInTheDocument()

    // 画面がつなぎ直す(約 1 秒後)。サーバーは「ready」しか送らない
    const second = await connectRealtime(2)
    expect(second.sent).toEqual([{ type: 'auth', token: 'dev:alice' }])
    expect(await screen.findByText('この商品は売り切れました')).toBeInTheDocument()
    expect(await within(section).findByText(/キャロル さん/)).toBeInTheDocument()
    const offers = screen.getByRole('region', { name: '届いた価格交渉' })
    expect(await within(offers).findByText('¥5,800')).toBeInTheDocument()
  })

  it('最低価格を変えると PATCH で送り、返ってきた商品の値を出す', async () => {
    const user = userEvent.setup()
    const { calls } = mockDetail(MINE, {
      'PATCH /items/i1/min-price': () => jsonResponse(200, { ...MINE, min_price: 5500 }),
    })
    renderDetail()

    await user.click(await screen.findByRole('button', { name: '最低価格を変える' }))
    const input = screen.getByLabelText(/AI 交渉の最低価格/)
    expect(input).toHaveValue('¥5,000')

    // 出品価格より高い金額は、送る前に止める
    await user.clear(input)
    await user.type(input, '7000')
    await user.click(screen.getByRole('button', { name: '保存する' }))
    expect(screen.getByText('最低価格は、出品価格(¥6,500)以下にしてください')).toBeInTheDocument()
    expect(calls.some((c) => c.key === 'PATCH /items/i1/min-price')).toBe(false)

    await user.clear(input)
    await user.type(input, '5500')
    await user.click(screen.getByRole('button', { name: '保存する' }))

    await waitFor(() =>
      expect(calls.find((c) => c.key === 'PATCH /items/i1/min-price')?.body).toEqual({ min_price: 5500 }),
    )
    const section = screen.getByRole('region', { name: 'AI が代わりに交渉した記録' })
    expect(await within(section).findByText('¥5,500')).toBeInTheDocument()
  })

  it('「AI 交渉をやめる」は min_price: null を送る', async () => {
    const user = userEvent.setup()
    const { calls } = mockDetail(MINE, {
      'PATCH /items/i1/min-price': () => jsonResponse(200, { ...MINE, min_price: null, auto_negotiation: false }),
    })
    renderDetail()

    await user.click(await screen.findByRole('button', { name: '最低価格を変える' }))
    await user.click(screen.getByRole('button', { name: 'AI 交渉をやめる' }))

    await waitFor(() =>
      expect(calls.find((c) => c.key === 'PATCH /items/i1/min-price')?.body).toEqual({ min_price: null }),
    )
    expect(await screen.findByText('未設定')).toBeInTheDocument()
  })

  it('古いバックエンド(AI 交渉の項目が無い)では、AI 交渉の欄を出さず、記録も読みにいかない', async () => {
    const { calls } = mockDetail(makeItem({ seller: { id: 'alice', name: 'アリス' } }))
    renderDetail()

    expect(await screen.findByRole('region', { name: '届いた価格交渉' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'AI が代わりに交渉した記録' })).not.toBeInTheDocument()
    expect(calls.some((c) => c.key === 'GET /items/i1/negotiations')).toBe(false)
  })
})

describe('ItemDetailPage(AI 専属店員・ライブ競り)', () => {
  it('販売中の商品には、ログインしていなくても AI 専属店員の欄を出す', async () => {
    mockDetail(makeItem({ price: 6500 }))
    renderDetail({ status: 'signedOut', user: null })

    expect(await screen.findByRole('heading', { name: 'AI 専属店員に聞く' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /AI 店員の推しトークを見る/ })).toBeEnabled()
  })

  it('売り切れの商品には、AI 専属店員の欄を出さない', async () => {
    mockDetail(makeItem({ status: 'sold' }))
    renderDetail()

    expect(await screen.findByText('この商品は売り切れました')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'AI 専属店員に聞く' })).not.toBeInTheDocument()
  })

  it('出品者が自分の販売中の商品を見ると、商品名・写真・価格つきで、体験モードのライブ競りの作成へ行くボタンを出す', async () => {
    mockDetail(
      makeItem({
        price: 6500,
        title: 'Switch ケース&充電器',
        image_url: 'https://api.example/images/p1',
        seller: { id: 'alice', name: 'アリス' },
      }),
    )
    renderDetail()

    const link = await screen.findByRole('link', { name: 'AI ライブ競りを開催する' })
    const url = new URL(link.getAttribute('href') ?? '', 'http://localhost')
    expect(url.pathname).toBe('/live/new')
    // 本番購入モード(商品とつなぐ item_id)は、ふだんは出さない
    expect(url.searchParams.has('item_id')).toBe(false)
    expect(url.searchParams.get('title')).toBe('Switch ケース&充電器')
    expect(url.searchParams.get('price')).toBe('6500')
    expect(url.searchParams.get('image_url')).toBe('https://api.example/images/p1')
  })

  it('VITE_AUCTION_MEMBER_MODE=true のときだけ、ライブ競りの作成へ商品の ID も渡す(本番購入モードで開ける)', async () => {
    vi.stubEnv('VITE_AUCTION_MEMBER_MODE', 'true')
    mockDetail(makeItem({ price: 6500, title: 'Switch ケース', seller: { id: 'alice', name: 'アリス' } }))
    renderDetail()

    const link = await screen.findByRole('link', { name: 'AI ライブ競りを開催する' })
    const url = new URL(link.getAttribute('href') ?? '', 'http://localhost')
    expect(url.searchParams.get('item_id')).toBe('i1')
    expect(url.searchParams.has('image_url')).toBe(false)
  })

  it('買い手には、ライブ競りを開催するボタンを出さない', async () => {
    mockDetail(makeItem({ price: 6500 }))
    renderDetail()

    expect(await screen.findByRole('button', { name: '購入する' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'AI ライブ競りを開催する' })).not.toBeInTheDocument()
  })
})
