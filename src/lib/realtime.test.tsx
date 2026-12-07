import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setTokenProvider } from '../api'
import { FakeWebSocket } from '../test/fakeWebSocket'
import {
  PING_MS,
  REALTIME_URL,
  RETRY_MS,
  type RealtimeEvent,
  useRealtimeConnection,
  useRealtimeEvent,
  useRealtimeReady,
} from './realtime'

const events: RealtimeEvent[] = []

function Probe() {
  useRealtimeConnection()
  const ready = useRealtimeReady()
  useRealtimeEvent((event) => events.push(event))
  return <p>{ready ? 'つながっている' : 'つながっていない'}</p>
}

/** タブが隠れた・見えた、をまねる */
function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

/** 画面を出して、サーバーが接続を受け入れ、認証が通ったところまで進める */
async function connect() {
  render(<Probe />)
  await advance(0)
  const ws = FakeWebSocket.last()
  await act(async () => ws.serverOpen())
  act(() => ws.serverSend({ type: 'ready' }))
  return ws
}

beforeEach(() => {
  vi.useFakeTimers()
  events.length = 0
  setTokenProvider(() => Promise.resolve('dev:alice'))
})

afterEach(() => {
  vi.useRealTimers()
  setTokenProvider(() => Promise.resolve(null))
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
})

describe('realtime(WebSocket)', () => {
  it('トークンは URL に入れず、つながってから最初のメッセージで送る。ready が来たら「つながっている」になる', async () => {
    render(<Probe />)
    await advance(0)
    const ws = FakeWebSocket.last()
    expect(ws.url).toBe(REALTIME_URL)
    expect(ws.url).toBe('ws://localhost:8000/ws')
    expect(ws.sent).toEqual([])

    await act(async () => ws.serverOpen())
    expect(ws.sent).toEqual([{ type: 'auth', token: 'dev:alice' }])
    expect(screen.getByText('つながっていない')).toBeInTheDocument()

    act(() => ws.serverSend({ type: 'ready' }))
    expect(screen.getByText('つながっている')).toBeInTheDocument()
  })

  it('お知らせの合図を、聞いている部品に渡す。知らない形のメッセージは無視する', async () => {
    const ws = await connect()
    act(() => ws.serverSend({ type: 'notification', notification_type: 'auto_negotiation_agreed', item_id: 'i1' }))
    act(() => ws.serverSend({ type: 'something_else' }))
    act(() => ws.onmessage?.({ data: 'JSON ではない' }))
    expect(events).toEqual([{ type: 'notification', notification_type: 'auto_negotiation_agreed', item_id: 'i1' }])
  })

  it('切れたら(本番は最長 5 分で切れる)1 秒後につなぎ直し、もう一度トークンを送る', async () => {
    const first = await connect()
    act(() => first.serverClose(1006))
    expect(screen.getByText('つながっていない')).toBeInTheDocument()
    expect(FakeWebSocket.instances).toHaveLength(1)

    await advance(RETRY_MS[0])
    expect(FakeWebSocket.instances).toHaveLength(2)
    const second = FakeWebSocket.last()
    await act(async () => second.serverOpen())
    expect(second.sent).toEqual([{ type: 'auth', token: 'dev:alice' }])
    act(() => second.serverSend({ type: 'ready' }))
    expect(screen.getByText('つながっている')).toBeInTheDocument()
  })

  it('つながらないことが続くと、待ち時間を 1 → 2 → 5 → 10 → 30 秒と長くする', async () => {
    render(<Probe />)
    await advance(0)
    for (const [index, wait] of [...RETRY_MS, RETRY_MS.at(-1) ?? 0].entries()) {
      expect(FakeWebSocket.instances).toHaveLength(index + 1)
      act(() => FakeWebSocket.last().serverClose(1006))
      await advance(wait - 1)
      expect(FakeWebSocket.instances).toHaveLength(index + 1)
      await advance(1)
    }
    expect(FakeWebSocket.instances).toHaveLength(RETRY_MS.length + 2)
  })

  it('つながり直したら「読み直して」(resync)を配る。最初の接続では配らない', async () => {
    const first = await connect()
    expect(events).toEqual([])

    // 切れているあいだの合図は届かない。つながり直した時に、まとめて読み直してもらう
    act(() => first.serverClose(1006))
    await advance(RETRY_MS[0])
    const second = FakeWebSocket.last()
    await act(async () => second.serverOpen())
    expect(events).toEqual([]) // 認証が通る(ready)までは配らない
    act(() => second.serverSend({ type: 'ready' }))
    expect(events).toEqual([{ type: 'resync' }])
  })

  it('タブが隠れているあいだに切っていた接続が、見えてつながり直したときも resync を配る', async () => {
    await connect()
    setVisibility('hidden')
    setVisibility('visible')
    const second = FakeWebSocket.last()
    await act(async () => second.serverOpen())
    act(() => second.serverSend({ type: 'ready' }))
    expect(events).toEqual([{ type: 'resync' }])
  })

  it('タブが隠れたら切り、見えたらすぐつなぐ', async () => {
    const ws = await connect()
    setVisibility('hidden')
    expect(ws.readyState).toBe(FakeWebSocket.CLOSED)
    expect(screen.getByText('つながっていない')).toBeInTheDocument()
    await advance(60_000)
    expect(FakeWebSocket.instances).toHaveLength(1)

    setVisibility('visible')
    expect(FakeWebSocket.instances).toHaveLength(2)
  })

  it('25 秒ごとに ping を送り、返事が無ければ切ってつなぎ直す', async () => {
    const ws = await connect()
    await advance(PING_MS)
    expect(ws.sent.at(-1)).toEqual({ type: 'ping' })
    act(() => ws.serverSend({ type: 'pong' }))
    await advance(PING_MS)
    expect(ws.readyState).toBe(FakeWebSocket.OPEN) // 返事があったので、つないだまま

    await advance(PING_MS) // 前の ping に返事が無い
    expect(ws.readyState).toBe(FakeWebSocket.CLOSED)
    await advance(RETRY_MS[0])
    expect(FakeWebSocket.instances).toHaveLength(2)
  })

  it('通信が切れていてブラウザが「閉じた」と言ってこなくても、ping の返事が無ければつなぎ直す', async () => {
    const ws = await connect()
    ws.close = () => {} // 閉じたことが伝わってこない(onclose が呼ばれない)状態をまねる
    await advance(PING_MS * 2)
    expect(screen.getByText('つながっていない')).toBeInTheDocument()
    await advance(RETRY_MS[0])
    expect(FakeWebSocket.instances).toHaveLength(2)
  })

  it('ログインしていない(トークンが無い)ときは、何も送らずに切る', async () => {
    setTokenProvider(() => Promise.resolve(null))
    render(<Probe />)
    await advance(0)
    const ws = FakeWebSocket.last()
    await act(async () => ws.serverOpen())
    expect(ws.sent).toEqual([])
    expect(ws.readyState).toBe(FakeWebSocket.CLOSED)
  })

  it('画面を閉じたら切り、つなぎ直さない', async () => {
    render(<Probe />)
    await advance(0)
    const ws = FakeWebSocket.last()
    await act(async () => ws.serverOpen())
    act(() => ws.serverSend({ type: 'ready' }))
    expect(screen.getByText('つながっている')).toBeInTheDocument()
    cleanup()
    expect(ws.readyState).toBe(FakeWebSocket.CLOSED)
    await advance(120_000)
    expect(FakeWebSocket.instances).toHaveLength(1)
  })
})
