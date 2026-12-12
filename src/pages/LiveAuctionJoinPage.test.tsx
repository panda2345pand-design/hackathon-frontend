import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../App'
import type { MyAuctionResult } from '../lib/auctionApi'
import { closedRoom, makeRoom } from '../test/auctionFixtures'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'

const signedOut = { status: 'signedOut' as const, user: null }
const TOKEN_KEY = 'nego:auction:token:123456'

const WON: MyAuctionResult = {
  joined: true,
  bid_id: 'b3',
  nickname: 'ふうた',
  persona: 'butler',
  my_cap: 8000,
  status: 'closed',
  won: true,
  final_price: 6300,
  saved_yen: 1700,
  dropped_at_price: null,
  can_purchase: true,
  item_id: 'i1',
}

afterEach(() => window.localStorage.clear())

describe('LiveAuctionJoinPage(スマホの参加画面)', () => {
  it('ログインなしで開け、ニックネーム・上限・キャラ・ひとことを入れて参加すると、合言葉を保存して「席に着きました」を出す', async () => {
    const { calls, fetchMock } = mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, makeRoom()),
      'POST /auctions/123456/bids': () =>
        jsonResponse(200, { bid_id: 'b9', guest_token: 'tok-abc', nickname: 'ゆい', persona: 'osaka', cap: 8000, updated: false }),
    })
    renderPage(<App />, '/live/123456', signedOut)

    expect(await screen.findByRole('heading', { level: 1, name: 'ワイヤレスイヤホン' })).toBeInTheDocument()
    expect(screen.getByText(/ノイキャン付きでこの値段/)).toBeInTheDocument()
    // 降りた人の上限は、降りた値段として大画面に出る。約束は「勝った人の上限は見えない」まで
    expect(screen.getByText(/勝った人の上限は誰にも見えません。降りた人は、降りた値段が大画面に出ます/)).toBeInTheDocument()
    expect(screen.getByLabelText(/上限金額/)).toHaveAttribute('inputmode', 'numeric')

    const user = userEvent.setup()
    await user.type(screen.getByLabelText(/ニックネーム/), 'ゆい')
    await user.type(screen.getByLabelText(/上限金額/), '8000')
    await user.click(screen.getByRole('radio', { name: /大阪のおばちゃん/ }))
    await user.type(screen.getByLabelText(/ひとこと/), '絶対ほしい')
    await user.click(screen.getByRole('button', { name: 'この上限で参加する' }))

    expect(await screen.findByText('あなたの AI 代理人が席に着きました')).toBeInTheDocument()
    expect(screen.getByText(/上限 ¥8,000\(あなたにだけ表示\)/)).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /auctions/123456/bids')?.body).toEqual({
      nickname: 'ゆい',
      cap: 8000,
      persona: 'osaka',
      strategy: 'normal',
      note: '絶対ほしい',
      guest_token: null,
    })
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe('tok-abc')
    // ログインしていないので Authorization は付けない
    const bidInit = fetchMock.mock.calls.find((c) => c[1]?.method === 'POST')?.[1]
    expect(new Headers(bidInit?.headers).has('Authorization')).toBe(false)
  })

  it('上限が開始価格より低いと送らずに欄の下で知らせる', async () => {
    const { calls } = mockFetch({ 'GET /auctions/123456': () => jsonResponse(200, makeRoom()) })
    renderPage(<App />, '/live/123456', signedOut)

    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/ニックネーム/), 'ゆい')
    await user.type(screen.getByLabelText(/上限金額/), '1000')
    await user.click(screen.getByRole('button', { name: 'この上限で参加する' }))

    expect(screen.getByText('開始価格(¥3,000)以上で入力してください')).toBeInTheDocument()
    expect(calls.some((c) => c.key === 'POST /auctions/123456/bids')).toBe(false)
  })

  it('上限が 100 円単位でないと送らずに欄の下で知らせる(backend は 100 円単位だけ受け付ける)', async () => {
    const { calls } = mockFetch({ 'GET /auctions/123456': () => jsonResponse(200, makeRoom()) })
    renderPage(<App />, '/live/123456', signedOut)

    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/ニックネーム/), 'ゆい')
    await user.type(screen.getByLabelText(/上限金額/), '8050')
    await user.click(screen.getByRole('button', { name: 'この上限で参加する' }))

    expect(screen.getByText('上限金額は 100 円単位で入力してください(例: ¥8,000 か ¥8,100)')).toBeInTheDocument()
    expect(calls.some((c) => c.key === 'POST /auctions/123456/bids')).toBe(false)
  })

  it('目安のボタンは 100 円単位で入り、それでも 422(上限の検証エラー)が返ったら日本語で知らせる', async () => {
    const { calls } = mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, makeRoom({ start_price: 3050, ai_market_price: 5230 })),
      'POST /auctions/123456/bids': () =>
        jsonResponse(422, { detail: [{ loc: ['body', 'cap'], msg: 'Input should be a multiple of 100', type: 'multiple_of' }] }),
    })
    renderPage(<App />, '/live/123456', signedOut)

    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/ニックネーム/), 'ゆい')
    const presets = within(screen.getByLabelText('上限の目安から入れる')).getAllByRole('button')
    expect(presets.map((b) => b.textContent)).toEqual(['¥3,100', '¥5,300', '¥6,300'])
    await user.click(presets[1])
    await user.click(screen.getByRole('button', { name: 'この上限で参加する' }))

    expect(calls.find((c) => c.key === 'POST /auctions/123456/bids')?.body).toMatchObject({ cap: 5300 })
    expect(await screen.findByRole('alert')).toHaveTextContent('上限金額は 100 円単位(例: 5,000 円)で入力してください')
    expect(screen.getAllByText('上限金額は 100 円単位(例: 5,000 円)で入力してください')).toHaveLength(2)
  })

  it('落札したら、合言葉で自分の結果を読み、画面全体の祝福カードと購入ボタンを出す', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'tok-abc')
    const { fetchMock } = mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, closedRoom(60_000)),
      'GET /auctions/123456/me': () => jsonResponse(200, WON),
    })
    renderPage(<App />, '/live/123456', signedOut)

    const dialog = await screen.findByRole('dialog', { name: '落札しました' })
    expect(dialog).toHaveTextContent('¥6,300！')
    expect(dialog).toHaveTextContent('上限より ¥1,700 安く買えました')
    expect(dialog).toHaveTextContent('(決めたのは2番目の人の上限)')
    expect(dialog).toHaveTextContent('体験モードのため実際のお金は動きません')
    expect(screen.getByRole('link', { name: 'この金額で購入へ進む' })).toHaveAttribute('href', '/items/i1')

    const meInit = fetchMock.mock.calls.find((c) => String(c[0]).endsWith('/me'))?.[1]
    expect(new Headers(meInit?.headers).get('X-Auction-Token')).toBe('tok-abc')

    await userEvent.setup().click(screen.getByRole('button', { name: '閉じて競りの結果を見る' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('あなたが ¥6,300 で落札しました')).toBeInTheDocument()
  })

  it('降りたときは、降りた値段と「お支払いはありません」を出す', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'tok-abc')
    mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, closedRoom(60_000)),
      'GET /auctions/123456/me': () =>
        jsonResponse(200, { ...WON, won: false, final_price: 6300, saved_yen: null, dropped_at_price: 5800, can_purchase: false }),
    })
    renderPage(<App />, '/live/123456', signedOut)

    expect(await screen.findByText('¥5,800 で降りました。')).toBeInTheDocument()
    expect(screen.getByText('お支払いはありません')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
