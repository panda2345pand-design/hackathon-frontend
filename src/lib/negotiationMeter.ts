import type { NegotiationOutcome, NegotiationRound } from '../types'

export type MeterStatus = 'negotiating' | 'agreed' | 'no_deal'

export interface MeterState {
  /** いま見えている最新の往復の番号 */
  currentRound: number
  /** 再生の途中は必ず 'negotiating'(最後の吹き出しが出るまで、結果を先に見せない) */
  status: MeterStatus
  /** 買い手側の、いま見えている提示額 */
  buyerPrice: number
  /** 売り手側の、いま見えている提示額(売り手がまだ話していない間は出品価格) */
  sellerPrice: number
  /** 売り手の AI が 1 回以上話したか(false のあいだ、右のラベルは「出品価格」) */
  sellerHasSpoken: boolean
  /** ピンの位置(0〜100 の %) */
  buyerPct: number
  sellerPct: number
  /** 2 つのピンのあいだの帯(左端と幅、0〜100 の %。負にならない) */
  gapLeftPct: number
  gapWidthPct: number
  /** いまの差(円。0 以上。合意したら 0) */
  gapYen: number
  /** 合意したときの着地点(合意のときだけ数値) */
  convergedPct: number | null
  /** 合意額(合意のときだけ数値) */
  agreedPrice: number | null
}

/**
 * メーターに渡すもの。画面にすでに出ている数字だけ。
 * 売り手の最低価格・買い手の上限は、型の上でも受け取らない(メーターから相手の限度額が漏れないように)
 */
export interface ComputeMeterInput {
  rounds: NegotiationRound[]
  listPrice: number
  visibleCount: number
  outcome: NegotiationOutcome
  agreedPrice: number | null
}

/**
 * 歩み寄りメーターの位置と状態を計算する(React に依存しない純粋関数)。
 * 目盛りの両端は、公開された提示額・出品価格・合意額の最小と最大で、再生のあいだ変えない(ピンが逆戻りしないように)。
 */
export function computeMeterState({
  rounds,
  listPrice,
  visibleCount,
  outcome,
  agreedPrice,
}: ComputeMeterInput): MeterState | null {
  if (rounds.length === 0 || visibleCount <= 0) return null

  const totalBubbles = rounds.length * 2
  const visible = Math.min(visibleCount, totalBubbles)
  const isFinished = visible >= totalBubbles

  const prices = [listPrice, ...rounds.flatMap((r) => [r.buyer_offer, r.seller_ask])]
  if (agreedPrice !== null) prices.push(agreedPrice)
  const scaleMin = Math.min(...prices)
  const span = Math.max(...prices) - scaleMin
  const toPct = (price: number): number => {
    if (span <= 0) return 50
    return Math.max(0, Math.min(100, ((price - scaleMin) / span) * 100))
  }

  const buyerIndex = Math.floor((visible - 1) / 2)
  const sellerHasSpoken = visible >= 2
  const buyerPrice = rounds[buyerIndex].buyer_offer
  const sellerPrice = sellerHasSpoken ? rounds[Math.floor((visible - 2) / 2)].seller_ask : listPrice
  const currentRound = rounds[buyerIndex].round

  if (isFinished && outcome === 'agreed' && agreedPrice !== null) {
    const pct = toPct(agreedPrice)
    return {
      currentRound,
      status: 'agreed',
      buyerPrice: agreedPrice,
      sellerPrice: agreedPrice,
      sellerHasSpoken,
      buyerPct: pct,
      sellerPct: pct,
      gapLeftPct: pct,
      gapWidthPct: 0,
      gapYen: 0,
      convergedPct: pct,
      agreedPrice,
    }
  }

  const buyerPct = toPct(buyerPrice)
  const sellerPct = toPct(sellerPrice)
  return {
    currentRound,
    status: isFinished && outcome === 'no_deal' ? 'no_deal' : 'negotiating',
    buyerPrice,
    sellerPrice,
    sellerHasSpoken,
    buyerPct,
    sellerPct,
    gapLeftPct: Math.min(buyerPct, sellerPct),
    gapWidthPct: Math.abs(sellerPct - buyerPct),
    gapYen: Math.max(0, sellerPrice - buyerPrice),
    convergedPct: null,
    agreedPrice: null,
  }
}
