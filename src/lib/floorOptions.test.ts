import { describe, expect, it } from 'vitest'
import type { PriceEstimate } from '../types'
import { floorOptions } from './floorOptions'

const estimate = (predicted: number | null, low: number | null, high: number | null): PriceEstimate => ({
  predicted_price: predicted,
  low,
  high,
  currency: 'JPY',
  basis: [],
  model: null,
  available: predicted !== null,
})

const amounts = (price: number | null, e = estimate(4200, 3500, 5000)) => floorOptions(e, price).map((o) => [o.label, o.amount, o.capped])

describe('floorOptions(最低価格の候補)', () => {
  it('出品価格が目安より高ければ、幅の下の端・中間・目安の 3 つ(中間は 100 円単位に切り捨て)', () => {
    expect(amounts(5000)).toEqual([
      ['低め', 3500, false],
      ['ふつう', 3800, false],
      ['高め', 4200, false],
    ])
  })

  it('出品価格を目安と同じにすると、高めは出品価格と同じ(値下げしない)と書く', () => {
    const options = floorOptions(estimate(4200, 3500, 5000), 4200)
    expect(options.map((o) => o.amount)).toEqual([3500, 3800, 4200])
    expect(options[2].reason).toBe('出品価格と同じです(AI はこの最低価格を下回る金額では合意しません)')
  })

  it('出品価格を超える候補は出品価格に合わせ、同じ金額になった候補は 1 つにまとめる', () => {
    const options = floorOptions(estimate(4200, 3500, 5000), 3700)
    expect(options.map((o) => [o.label, o.amount, o.capped])).toEqual([
      ['低め', 3500, false],
      ['ふつう・高め', 3700, true],
    ])
    expect(options[1].reason).toBe('出品価格を超えるため、出品価格に合わせました(AI はこの最低価格を下回る金額では合意しません)')
  })

  it('出品価格が目安の幅より安いと、候補は出品価格 1 つだけになる', () => {
    expect(amounts(3000)).toEqual([['低め・ふつう・高め', 3000, true]])
  })

  it('どの候補も出品価格以下・1 円以上の整数', () => {
    for (const price of [1, 99, 150, 3499, 3500, 3801, 4199, 4200, 9999]) {
      for (const o of floorOptions(estimate(4200, 3500, 5000), price)) {
        expect(Number.isInteger(o.amount)).toBe(true)
        expect(o.amount).toBeGreaterThanOrEqual(1)
        expect(o.amount).toBeLessThanOrEqual(price)
      }
    }
  })

  it('目安が無い・未接続・出品価格が未入力なら候補を出さない', () => {
    expect(floorOptions(null, 3000)).toEqual([])
    expect(floorOptions(estimate(null, null, null), 3000)).toEqual([])
    expect(floorOptions(estimate(4200, 3500, 5000), null)).toEqual([])
  })

  it('幅の下の端と目安が同じなら、その金額の候補にまとめる', () => {
    expect(amounts(5000, estimate(4200, 4200, 5000))).toEqual([
      ['低め・ふつう・高め', 4200, false],
    ])
  })

  it('合意の見込み(% や 何人中何人)は理由に書かない', () => {
    for (const o of floorOptions(estimate(4200, 3500, 5000), 5000)) expect(o.reason).not.toMatch(/%|％|人中/)
  })
})
