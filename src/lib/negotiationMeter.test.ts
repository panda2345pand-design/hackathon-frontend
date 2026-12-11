import { describe, expect, it } from 'vitest'
import type { NegotiationRound } from '../types'
import { computeMeterState } from './negotiationMeter'

const round = (n: number, buyer: number, seller: number): NegotiationRound => ({
  round: n,
  buyer_offer: buyer,
  buyer_message: '',
  seller_ask: seller,
  seller_message: '',
})

// 通常の合意(3 往復目で買い手の提示が売り手の提示を超え、中間で合意)
const NORMAL = [round(1, 4900, 6300), round(2, 5300, 6000), round(3, 5900, 5700)]

describe('computeMeterState(歩み寄りメーター)', () => {
  it('通常の合意:1 個目は出品価格から始まり、最後に合意額で 2 つのピンが重なる', () => {
    const base = { rounds: NORMAL, listPrice: 6500, outcome: 'agreed' as const, agreedPrice: 5800 }

    const first = computeMeterState({ ...base, visibleCount: 1 })
    expect(first).toMatchObject({
      currentRound: 1,
      status: 'negotiating',
      buyerPrice: 4900,
      sellerPrice: 6500,
      sellerHasSpoken: false,
      buyerPct: 0,
      sellerPct: 100,
      gapYen: 1600,
      convergedPct: null,
      agreedPrice: null,
    })

    const second = computeMeterState({ ...base, visibleCount: 2 })
    expect(second).toMatchObject({ sellerHasSpoken: true, sellerPrice: 6300, gapYen: 1400 })
    expect(second?.sellerPct).toBeCloseTo(87.5)

    const last = computeMeterState({ ...base, visibleCount: 6 })
    expect(last).toMatchObject({
      currentRound: 3,
      status: 'agreed',
      buyerPrice: 5800,
      sellerPrice: 5800,
      gapWidthPct: 0,
      gapYen: 0,
      agreedPrice: 5800,
    })
    expect(last?.buyerPct).toBeCloseTo(56.25)
    expect(last?.sellerPct).toBe(last?.buyerPct)
    expect(last?.convergedPct).toBe(last?.buyerPct)
  })

  it('途中で買い手の提示が売り手を超えても、差は負にならない', () => {
    const crossed = computeMeterState({
      rounds: NORMAL,
      listPrice: 6500,
      visibleCount: 5, // 3 往復目の買い手 ¥5,900 と、2 往復目の売り手 ¥6,000
      outcome: 'agreed',
      agreedPrice: 5800,
    })
    expect(crossed?.gapYen).toBe(100)
    const crossedOver = computeMeterState({
      rounds: [round(1, 4000, 6000), round(2, 6100, 5900)],
      listPrice: 6500,
      visibleCount: 3, // 買い手 ¥6,100 > 売り手 ¥6,000
      outcome: 'agreed',
      agreedPrice: 6000,
    })
    expect(crossedOver?.status).toBe('negotiating')
    expect(crossedOver?.gapYen).toBe(0)
    expect(crossedOver?.gapWidthPct).toBeGreaterThanOrEqual(0)
  })

  it('4 往復目で規則が決めた合意:最後の 1 個が出るまでは結果を見せない', () => {
    const rounds = [round(1, 3000, 4800), round(2, 3500, 4700), round(3, 4100, 4500), round(4, 4300, 4300)]
    const base = { rounds, listPrice: 4500, outcome: 'agreed' as const, agreedPrice: 4300 }

    const seventh = computeMeterState({ ...base, visibleCount: 7 })
    expect(seventh).toMatchObject({ status: 'negotiating', currentRound: 4, buyerPrice: 4300, sellerPrice: 4500, gapYen: 200 })
    expect(seventh?.agreedPrice).toBeNull()

    const eighth = computeMeterState({ ...base, visibleCount: 8 })
    expect(eighth).toMatchObject({ status: 'agreed', gapYen: 0, agreedPrice: 4300 })
  })

  it('1 往復目ですぐ合意:1 個目から差が出て、合意額で重なる', () => {
    const base = {
      rounds: [round(1, 6000, 5800)],
      listPrice: 6500,
      outcome: 'agreed' as const,
      agreedPrice: 5900,
    }
    const first = computeMeterState({ ...base, visibleCount: 1 })
    expect(first?.status).toBe('negotiating')
    expect(first?.buyerPct).toBeCloseTo(28.57, 1)
    expect(first?.sellerPct).toBe(100)
    expect(first?.gapYen).toBe(500)

    const last = computeMeterState({ ...base, visibleCount: 2 })
    expect(last?.status).toBe('agreed')
    expect(last?.convergedPct).toBeCloseTo(14.29, 1)
  })

  it('差が 0(すべて同じ金額)でも 0 で割らず、真ん中に置く', () => {
    const base = { rounds: [round(1, 6500, 6500)], listPrice: 6500, outcome: 'agreed' as const, agreedPrice: 6500 }
    const first = computeMeterState({ ...base, visibleCount: 1 })
    expect(first).toMatchObject({ buyerPct: 50, sellerPct: 50, gapWidthPct: 0, gapYen: 0 })
    const last = computeMeterState({ ...base, visibleCount: 2 })
    expect(last).toMatchObject({ status: 'agreed', convergedPct: 50, agreedPrice: 6500 })
    expect(Number.isNaN(last?.buyerPct)).toBe(false)
  })

  it('不成立:最後まで出ると no_deal になり、公開された提示の差だけを残す', () => {
    const rounds = [round(1, 2500, 6300), round(2, 2700, 6000), round(3, 2900, 5700), round(4, 3000, 5500)]
    const base = { rounds, listPrice: 6500, outcome: 'no_deal' as const, agreedPrice: null }

    expect(computeMeterState({ ...base, visibleCount: 7 })?.status).toBe('negotiating')
    const last = computeMeterState({ ...base, visibleCount: 8 })
    expect(last).toMatchObject({
      status: 'no_deal',
      buyerPrice: 3000,
      sellerPrice: 5500,
      gapYen: 2500,
      convergedPct: null,
      agreedPrice: null,
    })
    expect(last?.buyerPct).toBeCloseTo(12.5)
    expect(last?.sellerPct).toBeCloseTo(75)
    expect(last?.gapWidthPct).toBeCloseTo(62.5)
  })

  it('やりとりが無い・まだ 1 個も出ていないときは何も出さない', () => {
    expect(computeMeterState({ rounds: [], listPrice: 6500, visibleCount: 3, outcome: 'no_deal', agreedPrice: null })).toBeNull()
    expect(computeMeterState({ rounds: NORMAL, listPrice: 6500, visibleCount: 0, outcome: 'agreed', agreedPrice: 5800 })).toBeNull()
  })

  it('見えている数が全体より多くても、最後の状態にそろえる', () => {
    const over = computeMeterState({ rounds: NORMAL, listPrice: 6500, visibleCount: 99, outcome: 'agreed', agreedPrice: 5800 })
    expect(over?.status).toBe('agreed')
  })
})
