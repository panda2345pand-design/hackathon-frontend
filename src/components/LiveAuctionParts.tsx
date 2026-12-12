import { useEffect, useMemo, useState } from 'react'
import {
  type AuctionEvent,
  type AuctionParticipant,
  type AuctionResult,
  DENSE_AGENTS_AFTER,
  personaInfo,
  priceBasisText,
  type ReplayFrame,
} from '../lib/auctionApi'
import { formatPrice } from '../lib/format'
import { qrSvg } from '../lib/qrSvg'
import { PersonaAvatar } from './PersonaAvatar'

/** 参加用 URL の QR コード(外部ライブラリなし・src/lib/qrSvg.ts で作る) */
export function LiveQrCode({ url, className }: { url: string; className?: string }) {
  // 中身は自前で作った SVG(数字と記号だけの path)なので、そのまま差し込んでよい。
  // QR に入りきらない長い URL(154 バイト超)では作れないので、大画面ごと落ちないよう URL の文字だけを出す
  const svg = useMemo(() => {
    try {
      return qrSvg(url, { dark: '#091915' })
    } catch {
      return null
    }
  }, [url])
  if (svg === null) {
    return (
      <div className={`la-qr la-qr-fallback ${className ?? ''}`} data-testid="live-qr-fallback">
        QR コードを作れませんでした。下の番号か URL で参加してください
      </div>
    )
  }
  return (
    <div
      className={`la-qr ${className ?? ''}`}
      role="img"
      aria-label={`参加用の QR コード(${url})`}
      data-testid="live-qr"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}

export function LiveBadge({ live = true }: { live?: boolean }) {
  return (
    <span className="la-live" data-off={live ? 'false' : 'true'}>
      LIVE
    </span>
  )
}

export function PersonaBadge({ persona }: { persona: string | null | undefined }) {
  const info = personaInfo(persona)
  return (
    <span className="la-badge" data-persona={info.id}>
      {info.label}
    </span>
  )
}

export type AgentState = 'waiting' | 'dropped' | 'duel' | 'winner'

/**
 * 参加者の AI 代理人のカード。上限は出さない(サーバーも返さない。降りた人は、降りた値段が実況に出る)。
 * 開催者が足した AI だけの参加者(is_demo_bot)は「AI の練習相手」の印を付けて、本物の参加者と見分けられるようにする
 */
export function AgentCard({
  participant,
  state = 'waiting',
  line,
}: {
  participant: AuctionParticipant
  state?: AgentState
  line?: string | null
}) {
  const info = personaInfo(participant.persona)
  const bubble = line ?? participant.note
  return (
    <div className="la-agent" data-state={state} data-demo={participant.is_demo_bot ? 'true' : 'false'} data-testid="agent-card">
      <div className="la-agent-head">
        <PersonaAvatar persona={info.id} size={40} className="la-agent-avatar" />
        <div style={{ minWidth: 0 }}>
          <div className="la-agent-name">{participant.nickname}</div>
          <PersonaBadge persona={participant.persona} />
          {participant.is_demo_bot ? <span className="la-demo-tag">AI の練習相手</span> : null}
        </div>
      </div>
      {bubble ? <div className="la-bubble">{bubble}</div> : null}
    </div>
  )
}

/** 締切までの残り秒。10 秒を切ったらゴールドで脈打つ */
export function RemainingTimer({ seconds, fontSize }: { seconds: number; fontSize: number }) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return (
    <span
      className="la-timer"
      data-urgent={seconds <= 10 ? 'true' : 'false'}
      style={{ fontSize }}
      role="timer"
      aria-label={`締切まで残り ${seconds} 秒`}
    >
      {m}:{String(s).padStart(2, '0')}
    </span>
  )
}

/** 部屋を読めない状態が続いたときの小さな知らせ(読み直しは裏で続いている) */
export function ConnectionNotice({ message }: { message: string }) {
  return (
    <div className="la-notice" role="status">
      {message}
    </div>
  )
}

/** 締めの表示で順に出す、いま AI がしていること */
const CLOSING_STEPS = [
  '全員の上限を、公開した規則で比べています',
  '2番目に高い上限から、落札額を決めています',
  'AI 代理人のひとことと実況を書いています',
] as const

/** 締めの表示で、次の一文に進むまでの時間 */
const CLOSING_STEP_MS = 1800

/**
 * 締切から結果が届くまでの表示(最大 10 秒ほど)。無言に見えないよう、木槌・流れる帯・いま AI がしていることを順に出す。
 * 大画面とスマホの両方で使う。
 */
export function ClosingPanel({ participants, compact = false }: { participants: number; compact?: boolean }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setStep((s) => (s + 1) % CLOSING_STEPS.length), CLOSING_STEP_MS)
    return () => window.clearInterval(id)
  }, [])
  return (
    <section className="la-card la-closing" data-compact={compact ? 'true' : 'false'} aria-label="締切後の準備">
      <div className="la-closing-gavel" aria-hidden="true">
        🔨
      </div>
      <div className="la-closing-title" role="status">
        締切！AI が結果をまとめています
      </div>
      <div className="la-muted la-closing-sub">{participants} 人の AI 代理人の上限がそろいました</div>
      <div className="la-closing-bar" aria-hidden="true">
        <span />
      </div>
      <div className="la-closing-step" key={step} data-testid="closing-step">
        {CLOSING_STEPS[step]}…
      </div>
      <div className="la-muted la-closing-note">まもなく、大画面とスマホで同時に競りが始まります</div>
    </section>
  )
}

/** 実況の帯に出す一文 */
function eventText(e: AuctionEvent): string {
  if (e.kind === 'drop' && e.nickname) return `${e.nickname}「${e.line}」 ${formatPrice(e.price)} で降りました`
  return e.line
}

/** 再生中の、代理人ごとの見え方 */
function agentStateOf(
  p: AuctionParticipant,
  frame: ReplayFrame,
  result: AuctionResult,
): { state: AgentState; line: string | null } {
  const drop = frame.dropped.get(p.bid_id)
  if (drop) return { state: 'dropped', line: drop.line }
  if (frame.phase === 'done' && result.winner_bid_id === p.bid_id) {
    const sold = result.events.find((e) => e.kind === 'sold')
    return { state: 'winner', line: sold?.line ?? null }
  }
  if (frame.duel && frame.phase !== 'countdown') return { state: 'duel', line: null }
  return { state: 'waiting', line: null }
}

/** 木槌の落札バナー(不成立なら落ち着いた結果) */
export function SoldBanner({ result, compact = false }: { result: AuctionResult; compact?: boolean }) {
  if (result.outcome !== 'sold') {
    return (
      <section className="la-sold" data-outcome="no_sale" aria-label="競りの結果">
        <div style={{ fontSize: compact ? 22 : 34, fontWeight: 800 }}>今回は不成立でした</div>
        <p className="la-muted" style={{ margin: '8px 0 0' }}>
          条件に届かなかったため、だれも買っていません。お金は動いていません。
        </p>
        {result.commentary.length > 0 ? (
          <p className="la-muted" style={{ margin: '8px 0 0' }}>
            {result.commentary.join(' ')}
          </p>
        ) : null}
      </section>
    )
  }
  const info = personaInfo(result.winner_persona)
  return (
    <section className="la-sold" data-outcome="sold" aria-label="競りの結果">
      <span className="la-gavel" aria-hidden="true">
        🔨
      </span>
      <div style={{ fontSize: compact ? 18 : 24, fontWeight: 800, letterSpacing: '0.1em' }} className="la-gold">
        落札！
      </div>
      <div className="la-clock-price" style={{ fontSize: compact ? 48 : 'clamp(56px, 8vw, 104px)' }}>
        {formatPrice(result.final_price)}
      </div>
      <div style={{ marginTop: 8, fontSize: compact ? 16 : 24, fontWeight: 700 }}>
        <span className="la-winner">
          <PersonaAvatar persona={info.id} size={compact ? 32 : 48} />
          {result.winner_nickname} さん({info.label})の AI 代理人
        </span>
      </div>
      <p style={{ margin: '10px 0 0', fontSize: compact ? 14 : 18, fontWeight: 700 }}>
        {priceBasisText(result)}
      </p>
      {result.commentary.length > 0 ? (
        <div style={{ marginTop: 10, fontSize: compact ? 13 : 16 }} className="la-muted">
          {result.commentary.map((line) => (
            <p key={line} style={{ margin: '2px 0' }}>
              {line}
            </p>
          ))}
        </div>
      ) : null}
    </section>
  )
}

/**
 * 競りの再生(大画面とスマホで共通)。3・2・1 → 価格クロックが上がる → 脱落の実況 → 一騎打ち → 木槌。
 * 金額も順番もサーバーの結果(result.events)どおり。画面は時刻に合わせて見せるだけ。
 */
export function ReplayView({
  participants,
  result,
  frame,
  compact = false,
}: {
  participants: AuctionParticipant[]
  result: AuctionResult
  frame: ReplayFrame
  compact?: boolean
}) {
  return (
    <div className="la-replay" aria-live="polite">
      {frame.duel && frame.phase === 'running' ? <div className="la-spotlight" aria-hidden="true" /> : null}
      {frame.phase === 'done' && result.outcome === 'sold' ? <div className="la-flash" aria-hidden="true" /> : null}

      {frame.phase === 'countdown' ? (
        <div className="la-clock">
          <div className="la-muted" style={{ fontSize: compact ? 16 : 22, fontWeight: 700 }}>
            締切！AI 代理人の競りが始まります
          </div>
          <div key={frame.countdown} className="la-countdown" style={{ fontSize: compact ? 96 : 200 }}>
            {frame.countdown}
          </div>
        </div>
      ) : frame.phase === 'running' ? (
        <div className="la-clock">
          <div className="la-muted" style={{ fontSize: compact ? 14 : 20, fontWeight: 700 }}>
            いまの値段
          </div>
          <div
            className="la-clock-price"
            style={{ fontSize: compact ? 64 : 'clamp(80px, 12vw, 168px)' }}
            data-testid="price-clock"
          >
            {formatPrice(frame.price)}
          </div>
          {frame.duel ? (
            <div style={{ marginTop: 10 }}>
              <span className="la-duel">⚡ 一騎打ち</span>
            </div>
          ) : null}
          {frame.latest ? (
            <div key={frame.happened.length} className="la-ticker" style={{ fontSize: compact ? 15 : 22, marginTop: 10 }}>
              {eventText(frame.latest)}
            </div>
          ) : (
            <div className="la-ticker la-muted" style={{ fontSize: compact ? 15 : 22, marginTop: 10 }}>
              上限を超えた AI 代理人から降りていきます
            </div>
          )}
        </div>
      ) : (
        <SoldBanner result={result} compact={compact} />
      )}

      {participants.length > 0 ? (
        <div
          className="la-agents"
          data-dense={!compact && participants.length > DENSE_AGENTS_AFTER ? 'true' : 'false'}
          style={compact ? { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } : undefined}
        >
          {participants.map((p) => {
            const { state, line } = agentStateOf(p, frame, result)
            return <AgentCard key={p.bid_id} participant={p} state={state} line={line} />
          })}
        </div>
      ) : null}
    </div>
  )
}
