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
  const [failures, setFailures] = useState(0)
  const inFlight = useRef(false)
  const settled = useRef(false)

  const accept = useCallback((next: AuctionRoom) => {
    // 決着(closed)を受けたあとに、先に出ていた読み直しの古い応答(open / closing)が遅れて届いても捨てる。
    // 捨てないと、3・2・1 の途中で一瞬「締めの表示」に戻る
    if (settled.current && next.status !== 'closed') return
    if (next.status === 'closed') settled.current = true
    const server = parseServerMs(next.server_now)
    if (server !== null) setOffsetMs(server - Date.now())
    setRoom(next)
    setError(null)
    setFailures(0)
  }, [])

  const reload = useCallback((): Promise<void> => {
    if (inFlight.current) return Promise.resolve()
    inFlight.current = true
    return getAuction(code)
      .then(accept, (e: unknown) => {
        setError(e)
        setFailures((n) => n + 1)
      })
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
    settled.current = false
    void reload()
  }, [reload])

  const status = room?.status
  useEffect(() => {
    if (!visible || status === 'closed') return
    const id = window.setInterval(() => void reload(), POLL_MS)
    return () => window.clearInterval(id)
  }, [visible, status, reload])

  // 部屋を一度読めたあとで、続けて読めなかったら「つながりにくい」と出す(読み直しは止めずに続ける)
  const unstable = room !== null && failures >= UNSTABLE_AFTER_FAILURES

  return { room, error, offsetMs, reload, accept, unstable }
}

/** 何回続けて読めなかったら「つながりにくくなっています」を出すか(0.8 秒ごとなので約 2.4 秒) */
export const UNSTABLE_AFTER_FAILURES = 3

export const UNSTABLE_MESSAGE = 'つながりにくくなっています。自動で読み直しています…'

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

/**
 * いま参加を受け付けているか。締切時刻(サーバーの時計)を過ぎたら、サーバーの返事を待たずに false にする。
 * 締め(全員分の実況を Gemini に 1 回で書かせる)は最大 10 秒かかり、締めを頼んだ端末はそのあいだ読み直さない。
 * status だけを見ると「締切まで 0:00」のまま止まって見えるので、締切を過ぎたらすぐ締めの表示に切り替える。
 * 再生は closed_at(サーバーが締めを終えた時刻)から数えるので、ここを早めても大画面とスマホの場面はずれない。
 */
export function acceptingEntries(room: AuctionRoom | null, serverNow: number): boolean {
  return room?.status === 'open' && secondsLeft(room, serverNow) > 0
}
