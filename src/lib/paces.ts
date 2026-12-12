import type { NegotiationPace } from '../types'

export interface PaceInfo {
  id: NegotiationPace
  label: string
  /** 選ぶときに出す説明(バックエンドの negotiation_rule.PACE_TEXT と同じ考え方。金額は入れない) */
  description: string
}

/**
 * 進め方。変わるのは買い手の AI の上げ方と、最後の往復の金額の位置の範囲だけ(公開した規則の違い)。
 * 買い手が得をする向き(じっくり)は無い:最低価格を言い当てられる割合が上がるため(backend の docs/negotiation_report.md)。
 * 売り手の AI の動き・最大 4 往復・「限度が重なれば必ず合意」はどれも同じ。選ばなければバランス(進め方を足す前と同じ)
 */
export const PACES: readonly PaceInfo[] = [
  {
    id: 'quick',
    label: '早くまとめる',
    description: '上限の近くまで早めに上げ、相手に多めに譲ります。合意額は高めです。売り手の提示に届けば 4 往復を待たずに合意します。',
  },
  { id: 'balanced', label: 'バランス', description: 'ふだんの進め方です。合意額は、最低価格と上限のあいだのおよそ真ん中です。' },
]

export const DEFAULT_PACE: NegotiationPace = 'balanced'

export function paceInfo(id: string | null | undefined): PaceInfo {
  return PACES.find((p) => p.id === id) ?? PACES[1]
}

export function isPace(value: string): value is NegotiationPace {
  return PACES.some((p) => p.id === value)
}
