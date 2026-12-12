import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import App from '../App'
import type { MyAuctionResult, WhatIf } from '../lib/auctionApi'
import { whatIfLesson, whatIfOutcome } from '../lib/auctionWhatIf'
import { closedRoom, makeRoom } from '../test/auctionFixtures'
import { jsonResponse, mockFetch, renderPage } from '../test/helpers'

const signedOut = { status: 'signedOut' as const, user: null }
const TOKEN_KEY = 'nego:auction:token:123456'

afterEach(() => window.localStorage.clear())

// backend の auction_rule.what_if が返す形(負けた人:上限 4,000・落札額 6,300)
const LOSER_WHAT_IF: WhatIf = {
  my_cap: 4000,
  won: false,
  sold: true,
  final_price: 6300,
  rows: [
    { cap: 3200, kind: 'lose', pay: null, pay_max: null, is_mine: false },
    { cap: 4000, kind: 'lose', pay: null, pay_max: null, is_mine: true },
    { cap: 6300, kind: 'unknown', pay: 6300, pay_max: 6300, is_mine: false },
    { cap: 8200, kind: 'unknown', pay: 6300, pay_max: 8200, is_mine: false },
  ],
}

// 勝った人:上限 8,000・落札額 6,300(2番目の上限 6,250)
const WINNER_WHAT_IF: WhatIf = {
  my_cap: 8000,
  won: true,
  sold: true,
  final_price: 6300,
  rows: [
    { cap: 5000, kind: 'lose', pay: null, pay_max: null, is_mine: false },
    { cap: 6300, kind: 'win', pay: 6300, pay_max: null, is_mine: false },
    { cap: 8000, kind: 'win', pay: 6300, pay_max: null, is_mine: true },
    { cap: 10400, kind: 'win', pay: 6300, pay_max: null, is_mine: false },
  ],
}

function me(over: Partial<MyAuctionResult>): MyAuctionResult {
  return {
    joined: true,
    bid_id: 'b1',
    nickname: 'たかし',
    persona: 'direct',
    strategy: 'aggressive',
    my_cap: 4000,
    status: 'closed',
    won: false,
    final_price: 6300,
    saved_yen: null,
    dropped_at_price: 4000,
    can_purchase: false,
    item_id: null,
    what_if: LOSER_WHAT_IF,
    ...over,
  }
}

describe('もし上限を別の額にしていたら(結果のあと・本人の画面だけ)', () => {
  it('文: 勝ったら払う額は同じ、負けた人の上の行は「勝った人の上限しだい」で境目の額を言わない', () => {
    expect(whatIfOutcome(WINNER_WHAT_IF.rows[3], WINNER_WHAT_IF).label).toBe('勝ち・¥6,300 を払う(今と同じ)')
    expect(whatIfOutcome(WINNER_WHAT_IF.rows[0], WINNER_WHAT_IF).label).toBe('負け・支払いなし')
    expect(whatIfOutcome(LOSER_WHAT_IF.rows[3], LOSER_WHAT_IF).label).toBe(
      '勝った人の上限(非公開)しだい。勝てても払うのは ¥6,300〜¥8,200',
    )
    expect(whatIfOutcome(LOSER_WHAT_IF.rows[2], LOSER_WHAT_IF).label).toBe('勝った人の上限(非公開)しだい。勝てても払うのは ¥6,300')
    expect(whatIfLesson(WINNER_WHAT_IF)).toContain('勝っているかぎり払うのは ¥6,300 のまま')
    const noSale: WhatIf = { my_cap: 3000, won: false, sold: false, final_price: null, rows: [] }
    expect(whatIfOutcome({ cap: 3900, kind: 'unknown', pay: null, pay_max: null, is_mine: false }, noSale).label).toBe(
      '成立したかは、最低落札価格(非公開)しだい',
    )
  })

  it('スマホ: 負けた人の結果の下に表を出し、自分の上限の行に印を付ける', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'tok-abc')
    mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, closedRoom(60_000)),
      'GET /auctions/123456/me': () => jsonResponse(200, me({})),
    })
    renderPage(<App />, '/live/123456', signedOut)

    const panel = await screen.findByRole('region', { name: 'もし上限を別の額にしていたら?' }, { timeout: 5000 })
    const rows = within(panel).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    expect(rows[1]).toHaveAttribute('data-mine', 'true')
    expect(rows[1]).toHaveTextContent('上限 ¥4,000(あなたの上限)負け・支払いなし')
    expect(rows[3]).toHaveTextContent('勝った人の上限(非公開)しだい')
    expect(panel).toHaveTextContent('本当に出してもいい額をそのまま入れるのがいちばん得')
  }, 10_000)

  it('スマホ: 勝った人は祝福を閉じたあとに表を出す(払う額はどの行も同じ)', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'tok-abc')
    mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, closedRoom(60_000)),
      'GET /auctions/123456/me': () =>
        jsonResponse(200, me({ bid_id: 'b3', my_cap: 8000, won: true, saved_yen: 1700, dropped_at_price: null, what_if: WINNER_WHAT_IF })),
    })
    renderPage(<App />, '/live/123456', signedOut)

    await screen.findByRole('dialog', { name: '落札しました' }, { timeout: 5000 })
    expect(screen.queryByRole('region', { name: 'もし上限を別の額にしていたら?' })).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('button', { name: '閉じて競りの結果を見る' }))
    const panel = await screen.findByRole('region', { name: 'もし上限を別の額にしていたら?' })
    expect(within(panel).getAllByText('勝ち・¥6,300 を払う(今と同じ)')).toHaveLength(3)
  }, 10_000)

  it('大画面には出さない(本人の /me を読まない)', async () => {
    const { calls } = mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, closedRoom(60_000)),
      'GET /auctions/123456/me': () => jsonResponse(200, me({})),
    })
    renderPage(<App />, '/live/123456/screen', signedOut)

    await screen.findByRole('region', { name: '競りの結果' }, { timeout: 5000 })
    expect(screen.queryByText(/もし上限を別の額にしていたら/)).not.toBeInTheDocument()
    expect(calls.some((c) => c.key === 'GET /auctions/123456/me')).toBe(false)
  }, 10_000)
})

describe('戦略(攻め・ふつう・控えめ)', () => {
  it('選ばなければ「ふつう」で送り、選べば その戦略で送る', async () => {
    const { calls } = mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, makeRoom()),
      'POST /auctions/123456/bids': () =>
        jsonResponse(200, {
          bid_id: 'b9', guest_token: 'tok-abc', nickname: 'ゆい', persona: 'standard', strategy: 'normal', cap: 8000, updated: false,
        }),
    })
    renderPage(<App />, '/live/123456', signedOut)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/ニックネーム/), 'ゆい')
    await user.type(screen.getByLabelText(/上限金額/), '8000')
    const group = screen.getByRole('radiogroup', { name: '戦略' })
    expect(within(group).getByRole('radio', { name: /ふつう/ })).toHaveAttribute('aria-checked', 'true')
    await user.click(screen.getByRole('button', { name: 'この上限で参加する' }))
    expect(await screen.findByText('ゆい さん(標準・ふつう)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '上限・キャラ・戦略を変える' }))
    await user.click(within(screen.getByRole('radiogroup', { name: '戦略' })).getByRole('radio', { name: /攻め/ }))
    await user.click(screen.getByRole('button', { name: 'この内容で入れ直す' }))
    const bids = calls.filter((c) => c.key === 'POST /auctions/123456/bids')
    expect(bids[0].body).toMatchObject({ strategy: 'normal' })
    expect(bids[1].body).toMatchObject({ strategy: 'aggressive' })
  })

  it('新しいキャラ(京都)と戦略(攻め)を両方選ぶと、両方を送り、席の表示にも両方が出る', async () => {
    const { calls } = mockFetch({
      'GET /auctions/123456': () => jsonResponse(200, makeRoom()),
      'POST /auctions/123456/bids': () =>
        jsonResponse(200, {
          bid_id: 'b9', guest_token: 'tok-abc', nickname: 'ゆい', persona: 'kyoto', strategy: 'aggressive', cap: 8000, updated: false,
        }),
    })
    renderPage(<App />, '/live/123456', signedOut)
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText(/ニックネーム/), 'ゆい')
    await user.type(screen.getByLabelText(/上限金額/), '8000')
    await user.click(within(screen.getByRole('radiogroup', { name: '代理人のキャラ' })).getByRole('radio', { name: /京都/ }))
    await user.click(within(screen.getByRole('radiogroup', { name: '戦略' })).getByRole('radio', { name: /攻め/ }))
    await user.click(screen.getByRole('button', { name: 'この上限で参加する' }))
    expect(await screen.findByText('ゆい さん(京都のはんなり女将・攻め)')).toBeInTheDocument()
    expect(calls.find((c) => c.key === 'POST /auctions/123456/bids')?.body).toMatchObject({ persona: 'kyoto', strategy: 'aggressive' })
  })
})
