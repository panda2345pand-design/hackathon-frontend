import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { replayFrame } from '../lib/auctionApi'
import { SOLD_RESULT, closedRoom, makeRoom } from '../test/auctionFixtures'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'

const signedOut = { status: 'signedOut' as const, user: null }

describe('LiveAuctionScreenPage(会場の大画面)', () => {
  it('受付中は QR・6桁番号・参加 URL・店員の実演・参加者カードを出し、作成者は「今すぐ競りを開始！」で締め切れる', async () => {
    const { calls } = mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, makeRoom({ created_by_me: true })),
      'POST /auctions/123456/close-now': () => jsonResponse(200, closedRoom(60_000)),
    })
    renderPage(<App />, '/live/123456/screen')

    expect(await screen.findByRole('heading', { level: 1, name: 'ワイヤレスイヤホン' })).toBeInTheDocument()
    expect(screen.getByTestId('join-code')).toHaveTextContent('123456')
    const qr = screen.getByRole('img', { name: /参加用の QR コード/ })
    expect(qr.querySelector('svg')).not.toBeNull()
    expect(qr).toHaveAccessibleName(/\/live\/123456/)
    expect(screen.getByText(/ノイキャン付きでこの値段/)).toBeInTheDocument()
    expect(screen.getAllByTestId('agent-card')).toHaveLength(3)
    expect(screen.getByText('娘のクリスマスに')).toBeInTheDocument()
    expect(screen.getByRole('timer')).toBeInTheDocument()

    await userEvent.setup().click(screen.getByRole('button', { name: '今すぐ競りを開始！' }))

    expect(calls.some((c) => c.key === 'POST /auctions/123456/close-now')).toBe(true)
    const banner = await screen.findByRole('region', { name: '競りの結果' })
    expect(within(banner).getByText('¥6,300')).toBeInTheDocument()
    expect(within(banner).getByText('決めたのは2番目の人の上限。勝者の上限は非公開')).toBeInTheDocument()
    expect(within(banner).getByText(/ふうた さん\(ていねいな執事\)/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '同じ条件でもう一度開催' })).toHaveAttribute(
      'href',
      expect.stringContaining('/live/new?'),
    )
  })

  it('作成者でなければ開始ボタンは出ない', async () => {
    mockFetch({ 'GET /auctions/123456': () => jsonResponse(200, makeRoom()) })
    renderPage(<App />, '/live/123456/screen', signedOut)

    expect(await screen.findByTestId('join-code')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '今すぐ競りを開始！' })).not.toBeInTheDocument()
  })

  it('再生の途中から開いても、締切時刻から数えた場面(価格クロック・脱落の吹き出し・一騎打ち)を出す', async () => {
    // 締切から 3 秒(3・2・1)+ 7 秒 = 一騎打ちのあと、みさきが降りる前
    mockFetch({ 'GET /auctions/123456': () => jsonResponse(200, closedRoom(10_000)) })
    renderPage(<App />, '/live/123456/screen', signedOut)

    expect(await screen.findByTestId('price-clock')).toBeInTheDocument()
    expect(screen.getByText('⚡ 一騎打ち')).toBeInTheDocument()
    const cards = screen.getAllByTestId('agent-card')
    expect(cards[0]).toHaveAttribute('data-state', 'dropped')
    expect(within(cards[0]).getByText('悔しいけどここまで！')).toBeInTheDocument()
    expect(cards[1]).toHaveAttribute('data-state', 'duel')
  })

  it('見つからない番号なら案内を出す', async () => {
    mockFetch({})
    renderPage(<App />, '/live/999999/screen', signedOut)
    expect(await screen.findByRole('heading', { name: 'ライブ競りが見つかりません' })).toBeInTheDocument()
  })
})

describe('replayFrame(競りの再生の場面)', () => {
  it('3・2・1 のあと、出来事の間を直線でつないで値段が上がり、最後に done になる', () => {
    expect(replayFrame(SOLD_RESULT, 0)).toMatchObject({ phase: 'countdown', countdown: 3, price: 3000 })
    expect(replayFrame(SOLD_RESULT, 2500)).toMatchObject({ phase: 'countdown', countdown: 1 })
    // 0〜2 秒で 3000 → 3800。1 秒目は 3400
    expect(replayFrame(SOLD_RESULT, 4000)).toMatchObject({ phase: 'running', price: 3400, duel: false })
    const mid = replayFrame(SOLD_RESULT, 3000 + 6500)
    expect(mid.duel).toBe(true)
    expect([...mid.dropped.keys()]).toEqual(['b1'])
    expect(replayFrame(SOLD_RESULT, 3000 + 9000)).toMatchObject({ phase: 'running', price: 6300 })
    expect(replayFrame(SOLD_RESULT, 3000 + 9600)).toMatchObject({ phase: 'done', price: 6300 })
  })
})
