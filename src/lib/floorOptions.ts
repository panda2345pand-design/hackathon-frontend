import type { PriceEstimate } from '../types'

export type FloorStrategy = 'lower' | 'normal' | 'higher'

/** 最低価格の候補 1 つ(金額が同じになった候補は 1 つにまとめる) */
export interface FloorOption {
  /** まとめた候補の種類(ふつう と 高め が同じ金額なら ['normal', 'higher']) */
  strategies: FloorStrategy[]
  /** 画面に出す名前(「低め」、まとめたときは「ふつう・高め」) */
  label: string
  /** 最低価格(1 円以上の整数、出品価格以下) */
  amount: number
  /** 出品価格を超えたので、出品価格に合わせた */
  capped: boolean
  /** 1 行の理由 */
  reason: string
}

// 「早く売る」「粘る」とは呼ばない。売れる速さを約束するように読めるため(2026-12-07 日本語監修)
const LABEL: Record<FloorStrategy, string> = { lower: '低め', normal: 'ふつう', higher: '高め' }

/** 中間の候補を丸める単位。交渉の規則(backend の negotiation_rule)と同じ 100 円 */
const UNIT = 100

const CAPPED_REASON = '出品価格を超えるため、出品価格に合わせました(AI はこの最低価格を下回る金額では合意しません)'
const SAME_REASON = '出品価格と同じです(AI はこの最低価格を下回る金額では合意しません)'

/**
 * AI の価格の目安(予測と幅)と出品価格から、AI 交渉の最低価格の候補を 3 つ作る。
 *
 * - 低め = 目安の幅の下の端 / ふつう = 下の端と予測価格の中間 / 高め = 予測価格そのもの
 * - 交渉の規則では「買い手の上限 >= 最低価格」なら必ず合意するので、最低価格が低いほど合意できる買い手は増える
 *   (何 % とは言わない。買い手の上限の散らばりは学習していないため。言うのは「上限額の範囲が広がる/狭まる」まで)
 * - どの候補も出品価格を超えない。超えた候補は出品価格に合わせ、そう書く(見本の約半分は出品価格が目安の幅の外にある)
 * - 目安が無い・出品価格が未入力なら空の配列
 */
export function floorOptions(estimate: PriceEstimate | null, price: number | null): FloorOption[] {
  if (!estimate?.available || price === null || !Number.isInteger(price) || price < 1) return []
  const { predicted_price: predicted, low } = estimate
  if (predicted === null || low === null || predicted < 1 || low < 1) return []
  // 幅の下の端が目安より上に来ることはない作り(backend の predictor)だが、念のためそろえる
  const lowEnd = Math.min(low, predicted)
  const middle = Math.max(lowEnd, Math.floor((lowEnd + predicted) / 2 / UNIT) * UNIT)

  const raw: [FloorStrategy, number, string][] = [
    ['lower', lowEnd, '目安の幅の下の端です。最低価格が低いほど、合意できる買い手の上限額の範囲は広がります'],
    ['normal', middle, '目安の幅の下の端と、予測価格の中間です'],
    ['higher', predicted, '最低価格を予測価格と同じにする候補です。最低価格が高いほど、合意できる買い手の上限額の範囲は狭まります'],
  ]

  const options: FloorOption[] = []
  for (const [strategy, value, reason] of raw) {
    const capped = value > price
    const amount = Math.max(1, Math.floor(Math.min(value, price)))
    const last = options.at(-1)
    if (last && last.amount === amount) {
      last.strategies.push(strategy)
      last.label = last.strategies.map((s) => LABEL[s]).join('・')
      last.capped ||= capped
      if (capped) last.reason = CAPPED_REASON
      continue
    }
    options.push({ strategies: [strategy], label: LABEL[strategy], amount, capped, reason: capped ? CAPPED_REASON : amount === price ? SAME_REASON : reason })
  }
  return options
}
