import { Loader } from '@mantine/core'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AgentCard, LiveBadge, LiveQrCode, RemainingTimer, ReplayView } from '../components/LiveAuctionParts'
import { closeAuctionNow, joinUrl } from '../lib/auctionApi'
import { errorMessage } from '../lib/errors'
import { formatPrice } from '../lib/format'
import { secondsLeft, useLiveAuction, useStageClock } from '../lib/useLiveAuction'

/**
 * 会場のプロジェクターに映す大画面(1280×720 を基準)。ログインなしで開ける。
 * 受付中は QR と番号を大きく出し、参加した AI 代理人が 0.8 秒ごとに増えていく。
 * 締切のあとは、サーバーが決めた競りの結果を、締切時刻(サーバーの時計)から数えて再生する。
 * どの端末も同じ時刻から数えるので、スマホと大画面で同じ場面になる。
 */
export function LiveAuctionScreenPage() {
  const { code = '' } = useParams()
  const { room, error, offsetMs, accept } = useLiveAuction(code)
  const { serverNow, frame } = useStageClock(room, offsetMs)
  const [closing, setClosing] = useState(false)
  const [closeError, setCloseError] = useState<string | null>(null)

  if (!room) {
    return (
      <main className="la-stage la-screen" style={{ placeItems: 'center', justifyContent: 'center' }}>
        {error ? (
          <div className="la-card" style={{ textAlign: 'center', maxWidth: 520, margin: '0 auto' }}>
            <h1 style={{ margin: 0 }}>ライブ競りが見つかりません</h1>
            <p className="la-muted">{errorMessage(error)}</p>
            <Link className="la-btn" to="/live/new">
              ライブ競りの入口へ
            </Link>
          </div>
        ) : (
          <div style={{ textAlign: 'center' }}>
            <Loader color="teal" aria-label="ライブ競りを読み込んでいます" />
          </div>
        )}
      </main>
    )
  }

  const left = secondsLeft(room, serverNow)
  const url = joinUrl(room.join_code)
  const isOpen = room.status === 'open'

  const startNow = async () => {
    setClosing(true)
    setCloseError(null)
    try {
      accept(await closeAuctionNow(room.join_code))
    } catch (e) {
      setCloseError(errorMessage(e))
    } finally {
      setClosing(false)
    }
  }

  const again = new URLSearchParams({ title: room.title, start: String(room.start_price) })
  if (room.item_id) again.set('item_id', room.item_id)

  return (
    <main className="la-stage la-screen">
      <header className="la-screen-top">
        <LiveBadge live={room.status !== 'closed'} />
        <h1 className="la-screen-title">{room.title}</h1>
        <div style={{ display: 'flex', gap: 18, alignItems: 'baseline', flexWrap: 'wrap' }}>
          <div>
            <div className="la-muted" style={{ fontSize: 13 }}>
              開始価格
            </div>
            <div className="la-num" style={{ fontSize: 26, fontWeight: 800 }}>
              {formatPrice(room.start_price)}
            </div>
          </div>
          {room.ai_market_price ? (
            <div>
              <div className="la-muted" style={{ fontSize: 13 }}>
                AI の相場
              </div>
              <div className="la-num la-gold" style={{ fontSize: 26, fontWeight: 800 }}>
                {formatPrice(room.ai_market_price)}
              </div>
            </div>
          ) : null}
          {isOpen ? (
            <div style={{ textAlign: 'right' }}>
              <div className="la-muted" style={{ fontSize: 13 }}>
                締切まで
              </div>
              <RemainingTimer seconds={left} fontSize={56} />
            </div>
          ) : null}
        </div>
        {isOpen && room.created_by_me ? (
          <button type="button" className="la-btn" data-tone="gold" onClick={startNow} disabled={closing}>
            {closing ? '開始しています…' : '今すぐ競りを開始！'}
          </button>
        ) : null}
      </header>
      {closeError ? (
        <p role="alert" className="la-gold" style={{ margin: 0 }}>
          {closeError}
        </p>
      ) : null}

      {isOpen ? (
        <div className="la-screen-body">
          <section className="la-card" style={{ display: 'grid', gap: 10, textAlign: 'center' }} aria-label="参加のしかた">
            <div style={{ fontSize: 20, fontWeight: 800 }}>スマホで読み取って参加</div>
            <LiveQrCode url={url} className="la-screen-qr" />
            <div>
              <div className="la-muted" style={{ fontSize: 14 }}>
                参加番号
              </div>
              <div className="la-code" style={{ fontSize: 48 }} data-testid="join-code">
                {room.join_code}
              </div>
              <div className="la-muted" style={{ fontSize: 14, wordBreak: 'break-all' }}>
                {url}
              </div>
            </div>
            {room.sales_pitch ? (
              <div className="la-pitch" style={{ textAlign: 'left' }}>
                <div className="la-pitch-label">🎤 AI 専属店員の実演</div>
                <p style={{ margin: '6px 0 0', fontSize: 16, lineHeight: 1.55 }}>{room.sales_pitch}</p>
              </div>
            ) : null}
          </section>

          <section aria-label="参加した AI 代理人">
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 12 }}>
              <span className="la-code" style={{ fontSize: 44, letterSpacing: 0 }}>
                {room.participants.length}
              </span>
              <span style={{ fontSize: 20, fontWeight: 700 }}>人の AI 代理人が席に着いています</span>
            </div>
            {room.participants.length === 0 ? (
              <div className="la-card la-muted" style={{ fontSize: 18 }}>
                最初の参加者を待っています…QR を読み取って、上限とキャラを入れるだけです。
              </div>
            ) : (
              <div className="la-agents">
                {room.participants.map((p) => (
                  <AgentCard key={p.bid_id} participant={p} />
                ))}
              </div>
            )}
            <p className="la-muted" style={{ marginTop: 14, fontSize: 15 }}>
              上限はだれにも見えません。勝った人は「2番目の人の上限」で買えるので、正直に入れるのが一番得です。
            </p>
          </section>
        </div>
      ) : room.status === 'closing' || !room.result || !frame ? (
        <section className="la-card" style={{ textAlign: 'center', padding: 48 }}>
          <Loader color="teal" />
          <div style={{ fontSize: 28, fontWeight: 800, marginTop: 16 }}>締切！AI 代理人が競りの準備をしています…</div>
        </section>
      ) : (
        <>
          <ReplayView participants={room.participants} result={room.result} frame={frame} />
          {frame.phase === 'done' ? (
            <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link className="la-btn" data-tone="ghost" to={`/live/new?${again.toString()}`}>
                同じ条件でもう一度開催
              </Link>
              <p className="la-muted" style={{ margin: 0, alignSelf: 'center' }}>
                {room.result.rule_summary}
              </p>
            </div>
          ) : null}
        </>
      )}
    </main>
  )
}
