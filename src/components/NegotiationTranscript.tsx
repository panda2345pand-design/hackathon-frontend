import { Stack } from '@mantine/core'
import { formatPrice } from '../lib/format'
import type { NegotiationRound } from '../types'
import { PersonaAvatar } from './PersonaAvatar'

type Side = 'buyer' | 'seller'

/** 最後の往復(サーバーの規則の往復の数と同じ) */
const LAST_ROUND = 4

/**
 * 最後の往復で合意した記録か。この往復の金額だけは、2 つの AI の歩み寄りではなく規則が決める
 * (買い手の AI がその金額を出し、売り手の AI が同じ金額で受ける形で記録される)。不成立の記録では金額が違うので false。
 */
function settledByRule(round: NegotiationRound): boolean {
  return round.round === LAST_ROUND && round.buyer_offer === round.seller_ask
}

interface NegotiationTranscriptProps {
  rounds: NegotiationRound[]
  /** 見ている人。自分側の AI を右、相手側の AI を左に出す */
  viewer: Side
  /** 先頭から何個の吹き出しを見せるか(1 往復 = 2 個)。省くと全部 */
  visibleCount?: number
  /** 吹き出しの主の呼び名を差しかえる(規則の試し台のように、見ている人がどちらの席でもないとき) */
  names?: Record<Side, string>
  /** 吹き出しの主のキャラ(買い手 AI のキャラなど)。渡した側には、AI のマークの代わりにキャラの顔を出す。口調だけの情報で、金額には関係しない */
  personas?: Partial<Record<Side, string | null | undefined>>
}

const NAMES: Record<Side, Record<Side, string>> = {
  // viewer → 吹き出しの主 → 呼び名
  buyer: { buyer: 'あなたの AI', seller: '出品者の AI' },
  seller: { buyer: '買い手の AI', seller: 'あなたの AI' },
}

/** 1 往復を「買い手の吹き出し → 売り手の吹き出し」の 2 個にほどく */
function toBubbles(rounds: NegotiationRound[]) {
  return rounds.flatMap((r) => [
    { key: `${r.round}-buyer`, round: r.round, side: 'buyer' as const, amount: r.buyer_offer, message: r.buyer_message },
    {
      key: `${r.round}-seller`,
      round: r.round,
      side: 'seller' as const,
      amount: r.seller_ask,
      message: r.seller_message,
      // 売り手の吹き出しの下に「規則が決めた」と添えるか
      ruleNote: settledByRule(r),
    },
  ])
}

/**
 * AI 同士のやりとりをチャットの形で見せる。金額はサーバーが決めた値、せりふは Gemini(または定型文)。
 * role="log" にして、あとから増えた吹き出しを読み上げソフトが順に読めるようにしている。
 *
 * 見た目はランディングページの交渉の画面と同じ(色と形は index.css の .ng-* にまとめてある):
 * - 自分の AI = 右側の灰色の吹き出し、金額は緑
 * - 相手の AI = 左側。吹き出しの面は付けず、インク色の丸いマークを先頭に置く
 * - 「1 往復目」の区切り = 線を引かず、中央に小さな文字だけ
 * - 最後(4 往復目)で合意した記録には、その下に同じ小さな文字で「最後の往復の金額は規則が決めました」と添える
 */
export function NegotiationTranscript({ rounds, viewer, visibleCount, names, personas }: NegotiationTranscriptProps) {
  const bubbles = toBubbles(rounds).slice(0, visibleCount ?? Number.POSITIVE_INFINITY)

  return (
    <Stack gap="sm" role="log" aria-label="AI 同士のやりとり" aria-live="polite">
      {bubbles.map((bubble) => {
        const mine = bubble.side === viewer
        const who = (names ?? NAMES[viewer])[bubble.side]
        const persona = personas?.[bubble.side]
        const hasPersona = persona !== undefined
        const body = (
          <div style={{ minWidth: 0 }}>
            {mine && hasPersona ? (
              <span className="ng-who ng-who--persona">
                <PersonaAvatar persona={persona} size={28} />
                {who}
              </span>
            ) : (
              <span className="ng-who">{who}</span>
            )}
            <span className="ng-amt price">{formatPrice(bubble.amount)}</span>
            {bubble.message && <span className="ng-text">{bubble.message}</span>}
          </div>
        )
        return (
          <Stack key={bubble.key} gap="sm">
            {bubble.side === 'buyer' && <div className="ng-day nego-bubble">{bubble.round} 往復目</div>}
            <div
              className={`nego-bubble ${mine ? 'ng-msg--me' : 'ng-msg--other'}`}
              role="group"
              aria-label={`${bubble.round} 往復目・${who}:${formatPrice(bubble.amount)}`}
            >
              {!mine && (hasPersona ? <PersonaAvatar persona={persona} size={28} /> : <span className="ng-agent" aria-hidden />)}
              {body}
            </div>
            {'ruleNote' in bubble && bubble.ruleNote && (
              <div className="ng-day nego-bubble" role="note">
                最後の往復の金額は規則が決めました
              </div>
            )}
          </Stack>
        )
      })}
    </Stack>
  )
}
