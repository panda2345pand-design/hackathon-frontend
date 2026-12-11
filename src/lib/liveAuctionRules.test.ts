import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { closedRoom, makeRoom, SOLD_RESULT } from '../test/auctionFixtures'
import { jsonResponse, mockFetch } from '../test/helpers'
import {
  AUCTION_TIMEOUT_MS,
  countParticipants,
  getAuction,
  participantsLabel,
  priceBasis,
  priceBasisText,
  TIMEOUT_MESSAGE,
} from './auctionApi'
import { acceptingEntries, useLiveAuction } from './useLiveAuction'

afterEach(() => {
  vi.useRealTimers()
})

describe('acceptingEntries(締切を過ぎたら、返事を待たずに締めの表示へ)', () => {
  it('open でも締切時刻を過ぎたら false。締切前の open だけ true', () => {
    const now = Date.now()
    const room = makeRoom({ entry_closes_at: new Date(now + 5_000).toISOString() })
    expect(acceptingEntries(room, now)).toBe(true)
    expect(acceptingEntries(room, now + 4_999)).toBe(true)
    expect(acceptingEntries(room, now + 5_000)).toBe(false)
    expect(acceptingEntries({ ...room, status: 'closing' }, now)).toBe(false)
    expect(acceptingEntries(null, now)).toBe(false)
  })
})

describe('priceBasis(落札額を何が決めたか)', () => {
  it('2番目の上限を 100 円単位に切り上げた額なら「2番目の人の上限」', () => {
    expect(priceBasis({ second_highest_cap: 6250, final_price: 6300 })).toBe('second')
    expect(priceBasis({ second_highest_cap: 6200, final_price: 6200 })).toBe('second')
    // 同じ上限どうしで勝者の上限が上に来るとき(min(勝者の上限, …))
    expect(priceBasis({ second_highest_cap: 6250, final_price: 6250 })).toBe('second')
    expect(priceBasisText(SOLD_RESULT)).toBe('決めたのは2番目の人の上限。勝者の上限は非公開')
  })

  it('入札が 1 人なら、出品者の最低落札価格で決まったと言う', () => {
    expect(priceBasis({ second_highest_cap: null, final_price: 3000 })).toBe('reserve')
    expect(priceBasisText({ second_highest_cap: null, final_price: 3000 })).toBe(
      '競う相手がいなかったので、出品者が決めた最低落札価格で落札。勝者の上限は非公開',
    )
  })

  it('2番目の上限が最低落札価格に届かなければ、最低落札価格で決まったと言う', () => {
    expect(priceBasis({ second_highest_cap: 3500, final_price: 4000 })).toBe('reserve')
    expect(priceBasisText({ second_highest_cap: 3500, final_price: 4000 })).toMatch(/^2番目の上限が最低落札価格に届かなかった/)
  })
})

describe('countParticipants(本物の参加者と AI の練習相手を分けて数える)', () => {
  it('is_demo_bot を練習相手として数え、表示も分ける', () => {
    const room = makeRoom() // b1・b2 が練習相手、b3 が本物
    expect(countParticipants(room.participants)).toEqual({ people: 1, bots: 2 })
    expect(participantsLabel(room.participants)).toBe('1 人が参加中(ほかに AI の練習相手 2 人)')
    expect(participantsLabel(room.participants.filter((p) => !p.is_demo_bot))).toBe('1 人が参加中')
  })
})

describe('問い合わせの時間切れ', () => {
  it(`${AUCTION_TIMEOUT_MS / 1000} 秒たっても応答が無ければ切って、時間切れのエラーにする(次の周期で読み直せる)`, async () => {
    vi.useFakeTimers()
    let aborted = false
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_input: RequestInfo | URL, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              aborted = true
              reject(new DOMException('aborted', 'AbortError'))
            })
          }),
      ),
    )
    const pending = getAuction('123456').catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(AUCTION_TIMEOUT_MS - 1)
    expect(aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    const error = await pending
    expect(aborted).toBe(true)
    expect(error).toMatchObject({ code: 'timeout', message: TIMEOUT_MESSAGE })
  })
})

describe('useLiveAuction(古い応答を捨てる)', () => {
  it('決着(closed)を受けたあとに届いた open / closing の応答は捨てる', async () => {
    mockFetch({ 'GET /auctions/123456': () => jsonResponse(200, closedRoom(1_000)) })
    const { result } = renderHook(() => useLiveAuction('123456'))
    await waitFor(() => expect(result.current.room?.status).toBe('closed'))

    act(() => {
      result.current.accept(makeRoom({ status: 'closing' }))
      result.current.accept(makeRoom())
    })
    expect(result.current.room?.status).toBe('closed')
  })
})
