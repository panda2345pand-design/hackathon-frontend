import type { PriceEstimate } from '../types'
import { formatPrice } from './format'

export type FloorStrategy = 'quick' | 'normal' | 'patient'

/** 最低価格の候補 1 つ(金額が同じになった候補は 1 つにまとめる) */
export interface FloorOption {
  /** まとめた候補の種類(ふつう と 粘る が同じ金額なら ['normal', 'patient']) */
  strategies: FloorStrategy[]
  /** 画面に出す名前(「早く売る」、まとめたときは「ふつう・粘る」) */
  label: string
  /** 最低価格(1 円以上の整数、出品価格以下) */
  amount: number
  /** 出品価格を超えたので、出品価格に合わせた */
  capped: boolean
  /** 1 行の理由 */
  reason: string
}

const LABEL: Record<FloorStrategy, string> = { quick: '早く売る', normal: 'ふつう', patient: '粘る' }

/** 中間の候補を丸める単位。交渉の規則(backend の negotiation_rule)と同じ 100 円 */
const UNIT = 100

const CAPPED_REASON = '出品価格を超えるため、出品価格に合わせました(AI は値下げしません)'
const SAME_REASON = '出品価格と同じです(AI は値下げしません)'

/**
 * AI の価格の目安(予測と幅)と出品価格から、AI 交渉の最低価格の候補を 3 つ作る。
 *
 * - 早く売る = 目安の幅の下の端 / ふつう = 下の端と目安の中間 / 粘る = 目安そのもの
 * - 交渉の規則では「買い手の上限 >= 最低価格」なら必ず合意するので、最低価格が低いほど合意できる買い手は増える
 *   (何 % とは言わない。買い手の上限の散らばりは学習していないため)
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
    ['quick', lowEnd, `AI の目安の幅の下の端。値下げの幅が広いぶん、合意できる買い手が増えます`],
    ['normal', middle, `目安の幅の下の端と、AI の目安(${formatPrice(predicted)})の中間です`],
    ['patient', predicted, `AI の目安より安くは売りません。合意できる買い手は減ります`],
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
