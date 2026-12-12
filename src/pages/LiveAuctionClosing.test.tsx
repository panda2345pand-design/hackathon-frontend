import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../App'
import { LiveQrCode } from '../components/LiveAuctionParts'
import type { MyAuctionResult } from '../lib/auctionApi'
import { closedRoom, makeRoom, SOLD_RESULT } from '../test/auctionFixtures'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'

const signedOut = { status: 'signedOut' as const, user: null }
const TOKEN_KEY = 'nego:auction:token:123456'

/** 締切時刻を過ぎたのに、サーバーの返事(締め・最大 10 秒)がまだ open のままの部屋 */
function overdueRoom() {
  const now = Date.now()
  return makeRoom({ entry_closes_at: new Date(now - 1_000).toISOString(), server_now: new Date(now).toISOString() })
}

afterEach(() => window.localStorage.clear())

describe('締切から結果が届くまで(締めの表示)', () => {
  it('大画面: open のままでも締切を過ぎたら、0:00 と QR ではなく「締切！AI が結果をまとめています」と動く表示を出す', async () => {
    mockFetch({ 'GET /auctions/123456': () => jsonResponse(200, overdueRoom()) })
    renderPage(<App />, '/live/123456/screen', signedOut)

    expect(await screen.findByText('締切！AI が結果をまとめています')).toBeInTheDocument()
    expect(screen.getByTestId('closing-step')).toHaveTextContent('全員の上限を、公開した規則で比べています…')
    expect(screen.queryByRole('timer')).not.toBeInTheDocument()
    expect(screen.queryByTestId('live-qr')).not.toBeInTheDocument()
    // 1.8 秒ごとに、いま AI がしていることが進む(無言に見えない)
    expect(
      await screen.findByText('2番目に高い上限から、落札額を決めています…', undefined, { timeout: 4000 }),
    ).toBeInTheDocument()
  })

  it('スマホ: open のままでも締切を過ぎたら、入力フォームを消して締めの表示を出す', async () => {
    mockFetch({ 'GET /auctions/123456': () => jsonResponse(200, overdueRoom()) })
    renderPage(<App />, '/live/123456', signedOut)

    expect(await screen.findByText('締切！AI が結果をまとめています')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'この上限で参加する' })).not.toBeInTheDocument()
    expect(screen.getByText('まもなく、大画面とスマホで同時に競りが始まります')).toBeInTheDocument()
  })

  it('締めの表示のあと決着(closed)が届いたら、締切時刻(closed_at)から数えた再生に入る', async () => {
    let calls = 0
    mockFetch({
      'GET /auctions/123456': () => {
        calls += 1
        return jsonResponse(200, calls === 1 ? overdueRoom() : closedRoom(1_000))
      },
    })
    renderPage(<App />, '/live/123456/screen', signedOut)

    expect(await screen.findByText('締切！AI が結果をまとめています')).toBeInTheDocument()
    // closed_at から 1 秒 = 3・2・1 の途中
    expect(await screen.findByText('締切！AI 代理人の競りが始まります', undefined, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByText('締切！AI が結果をまとめています')).not.toBeInTheDocument()
  })

  it('大画面: 「今すぐ競りを開始！」を押したら、返事を待つあいだ締めの表示にする', async () => {
    let release: (r: Response) => void = () => {}
    mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, makeRoom({ created_by_me: true })),
      'POST /auctions/123456/close-now': () => jsonResponse(200, closedRoom(0)),
    })
    // close-now だけ返事を遅らせる
    const original = globalThis.fetch
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
      init?.method === 'POST'
        ? new Promise<Response>((resolve) => {
            release = resolve
          })
        : original(input, init)) as typeof fetch
    renderPage(<App />, '/live/123456/screen')

    await userEvent.setup().click(await screen.findByRole('button', { name: '今すぐ競りを開始！' }))
    expect(await screen.findByText('締切！AI が結果をまとめています')).toBeInTheDocument()
    expect(screen.queryByTestId('join-code')).not.toBeInTheDocument()
    release(jsonResponse(200, closedRoom(0)))
    expect(await screen.findByText('締切！AI 代理人の競りが始まります')).toBeInTheDocument()
  })
})

describe('つながりにくいとき', () => {
  it('部屋を読めたあとで続けて読めなくなったら「つながりにくくなっています」を出し、読めたら消す', async () => {
    let calls = 0
    mockFetch({
      'GET /auctions/123456': () => {
        calls += 1
        if (calls >= 2 && calls <= 4) return jsonResponse(503, { detail: { code: 'unavailable', message: '混雑しています' } })
        return jsonResponse(200, makeRoom())
      },
    })
    renderPage(<App />, '/live/123456/screen', signedOut)

    expect(await screen.findByTestId('join-code')).toBeInTheDocument()
    expect(
      await screen.findByText('つながりにくくなっています。自動で読み直しています…', undefined, { timeout: 5000 }),
    ).toBeInTheDocument()
    // 画面は古いまま残し、読み直しは止めない
    expect(screen.getByTestId('join-code')).toBeInTheDocument()
    await screen.findByText('1', { selector: '[data-testid="people-count"]' })
    await expect
      .poll(() => screen.queryByText('つながりにくくなっています。自動で読み直しています…'), { timeout: 3000 })
      .toBeNull()
  }, 15_000)

  it('自分の結果(/me)が一度読めなくても、間をおいて読み直し、祝福カードを出す', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'tok-abc')
    const won: MyAuctionResult = {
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
      can_purchase: false,
      item_id: null,
    }
    let meCalls = 0
    mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, closedRoom(60_000)),
      'GET /auctions/123456/me': () => {
        meCalls += 1
        return meCalls === 1 ? jsonResponse(503, { detail: { code: 'unavailable', message: '混雑' } }) : jsonResponse(200, won)
      },
    })
    renderPage(<App />, '/live/123456', signedOut)

    expect(await screen.findByRole('dialog', { name: '落札しました' }, { timeout: 5000 })).toBeInTheDocument()
    expect(meCalls).toBe(2)
  }, 10_000)
})

describe('レビューの指摘の直し', () => {
  it('大画面: AI の練習相手(is_demo_bot)に印を付け、人数は本物の参加者と分けて数える', async () => {
    mockFetch({ 'GET /auctions/123456': () => jsonResponse(200, makeRoom()) })
    renderPage(<App />, '/live/123456/screen', signedOut)

    expect(await screen.findByTestId('people-count')).toHaveTextContent('1')
    expect(screen.getByText('(ほかに AI の練習相手 2 人)')).toBeInTheDocument()
    expect(screen.getAllByText('AI の練習相手')).toHaveLength(2)
    const cards = screen.getAllByTestId('agent-card')
    // 新しく入った人が先(画面の外に出ないように)
    expect(within(cards[0]).getByText('ふうた')).toBeInTheDocument()
    expect(cards[0]).toHaveAttribute('data-demo', 'false')
    expect(cards[1]).toHaveAttribute('data-demo', 'true')
    expect(screen.getByText(/勝った人の上限は誰にも見えません。降りた人は、降りた値段が大画面に出ます/)).toBeInTheDocument()
  })

  it('大画面: 入札が 1 人で最低落札価格で決まったときは「2番目の人の上限」と言わない', async () => {
    const single = { ...SOLD_RESULT, second_highest_cap: null, final_price: 4000, total_bidders: 1 }
    mockFetch({ 'GET /auctions/123456': () => jsonResponse(200, closedRoom(60_000, { result: single })) })
    renderPage(<App />, '/live/123456/screen', signedOut)

    const banner = await screen.findByRole('region', { name: '競りの結果' })
    expect(within(banner).getByText('競う相手がいなかったので、出品者が決めた最低落札価格で落札。勝者の上限は非公開')).toBeInTheDocument()
    expect(within(banner).queryByText(/決めたのは2番目の人の上限/)).not.toBeInTheDocument()
  })

  it('スマホ: 最低落札価格で決まった落札は、祝福カードにもそう書く', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'tok-abc')
    const single = { ...SOLD_RESULT, second_highest_cap: null, final_price: 4000, total_bidders: 1 }
    mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, closedRoom(60_000, { result: single })),
      'GET /auctions/123456/me': () =>
        jsonResponse(200, {
          joined: true, bid_id: 'b3', nickname: 'ふうた', persona: 'butler', my_cap: 8000, status: 'closed', won: true,
          final_price: 4000, saved_yen: 4000, dropped_at_price: null, can_purchase: false, item_id: null,
        }),
    })
    renderPage(<App />, '/live/123456', signedOut)

    const dialog = await screen.findByRole('dialog', { name: '落札しました' })
    expect(dialog).toHaveTextContent('(決めたのは出品者の最低落札価格)')
  })

  it('スマホ: 別のタブで先に参加していたら、その合言葉で送る(同じ人が 2 席取らない)', async () => {
    const { calls } = mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, makeRoom()),
      'POST /auctions/123456/bids': () =>
        jsonResponse(200, { bid_id: 'b9', guest_token: 'tok-first', nickname: 'ゆい', persona: 'standard', cap: 8000, updated: true }),
    })
    renderPage(<App />, '/live/123456', signedOut)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/ニックネーム/), 'ゆい')
    await user.type(screen.getByLabelText(/上限金額/), '8000')
    // このタブを開いたあとで、別のタブが参加して合言葉を保存した
    window.localStorage.setItem(TOKEN_KEY, 'tok-first')
    await user.click(screen.getByRole('button', { name: 'この上限で参加する' }))

    expect(await screen.findByText('あなたの AI 代理人が席に着きました')).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /auctions/123456/bids')?.body).toMatchObject({ guest_token: 'tok-first' })
  })

  it('スマホ: 「上限・キャラ・戦略を変える」で入れ直しても、ひとことは消えない', async () => {
    const { calls } = mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, makeRoom()),
      'POST /auctions/123456/bids': () =>
        jsonResponse(200, { bid_id: 'b9', guest_token: 'tok-abc', nickname: 'ゆい', persona: 'standard', cap: 8000, updated: false }),
    })
    renderPage(<App />, '/live/123456', signedOut)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/ニックネーム/), 'ゆい')
    await user.type(screen.getByLabelText(/上限金額/), '8000')
    await user.type(screen.getByLabelText(/ひとこと/), '絶対ほしい')
    await user.click(screen.getByRole('button', { name: 'この上限で参加する' }))
    await user.click(await screen.findByRole('button', { name: '上限・キャラ・戦略を変える' }))

    expect(screen.getByLabelText(/ひとこと/)).toHaveValue('絶対ほしい')
    await user.click(screen.getByRole('button', { name: 'この内容で入れ直す' }))
    const bids = calls.filter((c) => c.key === 'POST /auctions/123456/bids')
    expect(bids).toHaveLength(2)
    expect(bids[1].body).toMatchObject({ note: '絶対ほしい' })
  })

  it('QR に入りきらない長い URL でも大画面ごと落ちず、URL で参加するよう案内する', () => {
    render(<LiveQrCode url={`https://example.com/live/123456?${'x'.repeat(300)}`} />)
    expect(screen.getByTestId('live-qr-fallback')).toHaveTextContent('QR コードを作れませんでした')
  })
})
