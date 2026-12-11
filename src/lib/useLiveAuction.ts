import { useCallback, useEffect, useRef, useState } from 'react'
import { type AuctionRoom, getAuction, parseServerMs, type ReplayFrame, replayFrame, replayStartMs } from './auctionApi'

/** 受付中・締め処理中に読み直す間隔(参加者が次々に出てくるように短くする) */
export const POLL_MS = 800

function pageVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden'
}

/**
 * 競りの部屋を 0.8 秒ごとに読み直す。タブが見えていないあいだは読まない(電池と通信を減らす)。
 * 決着(closed)したら読み直しをやめる。
 * offsetMs は「サーバーの時計 − この端末の時計」。締切までの残り秒と、競りの再生を全端末でそろえるのに使う。
 */
export function useLiveAuction(code: string) {
  const [room, setRoom] = useState<AuctionRoom | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [offsetMs, setOffsetMs] = useState(0)
  const [visible, setVisible] = useState(pageVisible)
  const inFlight = useRef(false)

  const accept = useCallback((next: AuctionRoom) => {
    const server = parseServerMs(next.server_now)
    if (server !== null) setOffsetMs(server - Date.now())
    setRoom(next)
    setError(null)
  }, [])

  const reload = useCallback((): Promise<void> => {
    if (inFlight.current) return Promise.resolve()
    inFlight.current = true
    return getAuction(code)
      .then(accept, (e: unknown) => setError(e))
      .finally(() => {
        inFlight.current = false
      })
  }, [code, accept])

  useEffect(() => {
    const onChange = () => setVisible(pageVisible())
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const status = room?.status
  useEffect(() => {
    if (!visible || status === 'closed') return
    const id = window.setInterval(() => void reload(), POLL_MS)
    return () => window.clearInterval(id)
  }, [visible, status, reload])

  return { room, error, offsetMs, reload, accept }
}

/**
 * 部屋の状態から「サーバーのいまの時刻」と「競りの再生の場面」を出す。
 * 再生中は 0.05 秒ごと、それ以外は 0.25 秒ごとに描き直し、再生が終わったら止める。
 */
export function useStageClock(room: AuctionRoom | null, offsetMs: number): { serverNow: number; frame: ReplayFrame | null } {
  const [now, setNow] = useState(() => Date.now())
  const result = room?.status === 'closed' ? room.result : null
  const start = room ? replayStartMs(room) : null
  const serverNow = now + offsetMs
  const frame = result && start !== null ? replayFrame(result, serverNow - start) : null
  const running = Boolean(room) && !(room?.status === 'closed' && (!frame || frame.phase === 'done'))
  const fast = frame !== null && frame.phase !== 'done'
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => setNow(Date.now()), fast ? 50 : 250)
    return () => window.clearInterval(id)
  }, [running, fast])
  return { serverNow, frame }
}

/** 締切までの残り秒(0 より小さくしない) */
export function secondsLeft(room: AuctionRoom | null, serverNow: number): number {
  const closes = parseServerMs(room?.entry_closes_at)
  if (closes === null) return 0
  return Math.max(0, Math.ceil((closes - serverNow) / 1000))
}
