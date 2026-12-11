import { formatPrice } from '../lib/format'
import { computeMeterState } from '../lib/negotiationMeter'
import type { NegotiationOutcome, NegotiationRound } from '../types'

interface NegotiationMeterProps {
  rounds: NegotiationRound[]
  listPrice: number
  /** いま見せている吹き出しの数(親の演出と同じ値。メーターは自分ではタイマーを持たない) */
  visibleCount: number
  outcome: NegotiationOutcome
  agreedPrice: number | null
  /** 下の段の呼び名(本番の買い手の画面は「あなた側 / 出品者側」、試し台は「買い手側 / 売り手側」) */
  labels: { buyer: string; seller: string }
}

/**
 * 歩み寄りメーター。2 つの AI の提示額が、1 本の線の上で近づいていく様子を見せる。
 * 金額の文字は動く線の上に置かず、下の段の左右に固定する(スマホの幅で重ならないように)。
 * 使う数字は、画面にすでに出ている提示額・出品価格・合意額だけ(最低価格と上限は受け取らない)。
 */
export function NegotiationMeter({ rounds, listPrice, visibleCount, outcome, agreedPrice, labels }: NegotiationMeterProps) {
  const state = computeMeterState({ rounds, listPrice, visibleCount, outcome, agreedPrice })
  if (!state) return null

  const { status } = state
  const title =
    status === 'agreed' ? '2つの AI が一致' : status === 'no_deal' ? '今回は折り合わず' : `${state.currentRound} 往復目・歩み寄り中`
  const pill =
    status === 'agreed'
      ? `一致 ${formatPrice(state.agreedPrice)}`
      : status === 'no_deal' && state.gapYen === 0
        ? '届かず'
        : `差 ${formatPrice(state.gapYen)}`
  const sellerText = state.sellerHasSpoken
    ? `${labels.seller} ${formatPrice(state.sellerPrice)}`
    : `出品価格 ${formatPrice(listPrice)}`

  return (
    <div
      className={`ng-meter${status === 'agreed' ? ' ng-meter--agreed' : status === 'no_deal' ? ' ng-meter--nodeal' : ''}`}
      role="group"
      aria-label="2つの AI の歩み寄り状況"
    >
      <div className="ng-meter__head">
        <span className="ng-meter__title">{title}</span>
        <span className="ng-meter__pill price">{pill}</span>
      </div>
      <div className="ng-meter__track" aria-hidden>
        <div className="ng-meter__stage">
          <span className="ng-meter__rail" />
          <span className="ng-meter__gap" style={{ left: `${state.gapLeftPct}%`, width: `${state.gapWidthPct}%` }} />
          {state.convergedPct !== null ? (
            <span className="ng-meter__converged" style={{ left: `${state.convergedPct}%` }} />
          ) : (
            <>
              <span className="ng-meter__pin ng-meter__pin--seller" style={{ left: `${state.sellerPct}%` }} />
              <span className="ng-meter__pin ng-meter__pin--buyer" style={{ left: `${state.buyerPct}%` }} />
            </>
          )}
        </div>
      </div>
      <div className="ng-meter__sides">
        <span className="ng-meter__side price">
          <span className="ng-meter__dot ng-meter__dot--buyer" aria-hidden />
          {`${labels.buyer} ${formatPrice(state.buyerPrice)}`}
        </span>
        <span className="ng-meter__side price">
          {sellerText}
          <span className="ng-meter__dot ng-meter__dot--seller" aria-hidden />
        </span>
      </div>
    </div>
  )
}
