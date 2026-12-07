import { useEffect, useEffectEvent, useSyncExternalStore } from 'react'
import { getAuthToken } from '../api'
import { API_URL } from '../config'

/**
 * 画面の部品に渡す合図。文や金額は入っていないので、受け取った部品が今までどおり API で読み直す。
 * - notification: サーバーから届いた「お知らせができた」(どの商品の、どの種類か)
 * - resync: 切れていた接続がつながり直した。切れているあいだの合図は届いていないので、
 *   「何かあったかもしれないから、いま出しているものを読み直して」という意味(サーバーからは届かない。この画面の中だけの合図)
 */
export type RealtimeEvent =
  | {
      type: 'notification'
      /** お知らせの種類(offer_received / auto_negotiation_agreed など) */
      notification_type: string
      item_id: string | null
    }
  | { type: 'resync' }

/** この合図で、商品 itemId を出している部品は読み直すべきか(その商品のお知らせ、または、つながり直した) */
export function concernsItem(event: RealtimeEvent, itemId: string): boolean {
  return event.type === 'resync' || event.item_id === itemId
}

type EventListener = (event: RealtimeEvent) => void

/** http://… → ws://…、https://… → wss://… */
export const REALTIME_URL = `${API_URL.replace(/^http/, 'ws')}/ws`

/**
 * 切れたあと、つなぎ直すまでの待ち時間(失敗が続くほど長くする)。1 回つながれば最初に戻る。
 * 本番(Cloud Run)は 1 本の接続を最長 5 分で切るので、切れるのはふつうのこと。切れているあいだはベルが 30 秒ごとに読みにいく。
 * サーバーの同時接続が上限のときは、つなぐ段階で断られる。そのときも同じ待ち方で、30 秒おきまでのばす。
 */
export const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000]
/** つながっているかを確かめる ping の間隔。次の ping までに何も届かなければ、切れたものとしてつなぎ直す */
export const PING_MS = 25_000

let wanted = false
let socket: WebSocket | null = null
let ready = false
/** start してから、1 回でもつながったか。2 回目からの ready は「つながり直した」として部品に知らせる */
let connectedOnce = false
let attempt = 0
let retryTimer: number | undefined
let pingTimer: number | undefined
const eventListeners = new Set<EventListener>()
const readyListeners = new Set<() => void>()

function setReady(value: boolean) {
  if (ready === value) return
  ready = value
  for (const listener of readyListeners) listener()
}

function emit(event: RealtimeEvent) {
  for (const listener of eventListeners) listener(event)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function parse(data: unknown): Record<string, unknown> {
  if (typeof data !== 'string') return {}
  try {
    const value = JSON.parse(data) as unknown
    return isRecord(value) ? value : {}
  } catch {
    return {}
  }
}

function open() {
  window.clearTimeout(retryTimer)
  if (!wanted || socket || document.visibilityState !== 'visible') return
  let ws: WebSocket
  try {
    ws = new WebSocket(REALTIME_URL)
  } catch {
    return // WebSocket が使えない環境。ベルは 30 秒ごとの読みにいきで動く
  }
  socket = ws
  let waitingForReply = false

  ws.onopen = () => {
    // トークンは URL に入れず、つながってから最初のメッセージで送る(URL はサーバーのログに残るため)
    getAuthToken().then(
      (token) => {
        if (socket !== ws) return
        if (!token) {
          ws.close()
          return
        }
        ws.send(JSON.stringify({ type: 'auth', token }))
      },
      () => ws.close(),
    )
  }

  ws.onmessage = (message) => {
    if (socket !== ws) return
    waitingForReply = false
    const data = parse(message.data)
    if (data.type === 'ready') {
      attempt = 0
      setReady(true)
      // つながり直したとき: 切れているあいだの合図は届いていない(サーバーはためておかない)ので、
      // 聞いている部品に「読み直して」と知らせる。最初の接続では知らせない(部品は開いた時に読んだばかり)
      if (connectedOnce) emit({ type: 'resync' })
      connectedOnce = true
      window.clearInterval(pingTimer)
      pingTimer = window.setInterval(() => {
        if (waitingForReply) {
          // 前の ping に返事が無い。通信が切れているので、つなぎ直す。
          // 通信が切れていると、ブラウザが onclose を呼ぶまで時間がかかることがあるので、待たずに自分で片づける
          ws.close()
          dropped()
          return
        }
        waitingForReply = true
        ws.send(JSON.stringify({ type: 'ping' }))
      }, PING_MS)
    } else if (data.type === 'notification') {
      emit({
        type: 'notification',
        notification_type: typeof data.notification_type === 'string' ? data.notification_type : '',
        item_id: typeof data.item_id === 'string' ? data.item_id : null,
      })
    }
  }

  /** この接続が切れたあとの片づけと、つなぎ直しの予約。同じ接続について 2 回呼ばれても、2 回目は何もしない */
  const dropped = () => {
    if (socket !== ws) return
    socket = null
    window.clearInterval(pingTimer)
    setReady(false)
    if (!wanted || document.visibilityState !== 'visible') return
    const delay = RETRY_MS[Math.min(attempt, RETRY_MS.length - 1)]
    attempt += 1
    retryTimer = window.setTimeout(open, delay)
  }

  ws.onclose = () => dropped()
}

function shut() {
  window.clearTimeout(retryTimer)
  window.clearInterval(pingTimer)
  const ws = socket
  socket = null // 先に手放す。このあとの onclose では、つなぎ直さない
  ws?.close()
  setReady(false)
}

/** タブが隠れたら切り(見ていないタブで接続を持ち続けない)、見えたらすぐつなぐ。通信が戻ったときも、待たずにつなぐ */
function reconnectNow() {
  if (!wanted) return
  if (document.visibilityState !== 'visible') {
    shut()
    return
  }
  if (socket) return
  attempt = 0
  open()
}

function start() {
  wanted = true
  attempt = 0
  connectedOnce = false
  document.addEventListener('visibilitychange', reconnectNow)
  window.addEventListener('online', reconnectNow)
  // すぐには開かない。画面の作り直し(開発時の StrictMode など)で、すぐ stop されることがあるため
  retryTimer = window.setTimeout(open, 0)
}

function stop() {
  wanted = false
  document.removeEventListener('visibilitychange', reconnectNow)
  window.removeEventListener('online', reconnectNow)
  shut()
}

function subscribeReady(listener: () => void) {
  readyListeners.add(listener)
  return () => {
    readyListeners.delete(listener)
  }
}

/** ログインしているあいだ、サーバーと WebSocket でつなぐ(アプリで 1 本)。ヘッダーのベルが呼ぶ。 */
export function useRealtimeConnection(): void {
  useEffect(() => {
    start()
    return stop
  }, [])
}

/** いまつながっていて、合図を受け取れるか。false のあいだは、画面が自分で読みにいく */
export function useRealtimeReady(): boolean {
  return useSyncExternalStore(subscribeReady, () => ready)
}

/** 合図が届いたら handler を呼ぶ。つながっていなければ何も起きない(画面はふつうに動く) */
export function useRealtimeEvent(handler: EventListener): void {
  const onEvent = useEffectEvent(handler)
  useEffect(() => {
    const listener: EventListener = (event) => onEvent(event)
    eventListeners.add(listener)
    return () => {
      eventListeners.delete(listener)
    }
  }, [])
}
