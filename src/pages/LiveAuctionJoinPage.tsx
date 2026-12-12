import { Alert, Button, Group, Loader, NumberInput, Stack, Text, TextInput } from '@mantine/core'
import { type FormEvent, useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/context'
import { AuctionWhatIf } from '../components/AuctionWhatIf'
import { ClosingPanel, ConnectionNotice, LiveBadge, RemainingTimer, ReplayView } from '../components/LiveAuctionParts'
import {
  type AuctionPersona,
  type AuctionResult,
  type AuctionRoom,
  type AuctionStrategy,
  CAP_MAX,
  CAP_STEP,
  CAP_STEP_MESSAGE,
  ceilToStep,
  getMyAuctionResult,
  loadAuctionToken,
  type MyAuctionResult,
  participantsLabel,
  PERSONAS,
  personaInfo,
  placeAuctionBid,
  priceBasis,
  saveAuctionToken,
  STRATEGIES,
  strategyInfo,
} from '../lib/auctionApi'
import { errorMessage } from '../lib/errors'
import { formatPrice, parseYen } from '../lib/format'
import { acceptingEntries, secondsLeft, UNSTABLE_MESSAGE, useLiveAuction, useStageClock } from '../lib/useLiveAuction'

const NICKNAME_MAX = 12
/** 自分の結果(/me)を読み直す回数と間隔 */
const ME_RETRY_LIMIT = 4
const ME_RETRY_MS = 2000
const NOTE_MAX = 30

interface Seat {
  nickname: string
  persona: AuctionPersona
  /** 戦略(せりふの演出だけ)。古い backend では無い */
  strategy?: AuctionStrategy
  cap: number | null
  /** 送ったひとこと(/me は返さないので、入れ直しで消えないようにこの端末で持つ) */
  note?: string
}

type FormErrors = Partial<Record<'nickname' | 'cap' | 'note', string>>

/** 上限の目安のボタン(どれも 100 円単位):開始価格・AI の相場・相場の 2 割増し */
function capPresets(room: AuctionRoom): number[] {
  const min = Math.max(CAP_STEP, ceilToStep(room.start_price))
  const values = [min]
  if (room.ai_market_price) values.push(ceilToStep(room.ai_market_price), ceilToStep(room.ai_market_price * 1.2))
  return [...new Set(values.filter((v) => v >= min && v <= CAP_MAX))].sort((a, b) => a - b)
}

/** 入札フォーム。上限は送ったあとも本人の画面にだけ出す */
function BidForm({
  room,
  initial,
  token,
  onPlaced,
  onCancel,
}: {
  room: AuctionRoom
  initial: Seat | null
  token: string | null
  onPlaced: (seat: Seat, token: string) => void
  onCancel?: () => void
}) {
  const [nickname, setNickname] = useState(initial?.nickname ?? '')
  const [cap, setCap] = useState<number | string>(initial?.cap ?? '')
  const [persona, setPersona] = useState<AuctionPersona>(initial?.persona ?? 'standard')
  const [strategy, setStrategy] = useState<AuctionStrategy>(initial?.strategy ?? 'normal')
  const [note, setNote] = useState(initial?.note ?? '')
  const [errors, setErrors] = useState<FormErrors>({})
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const next: FormErrors = {}
    const name = nickname.trim()
    if (!name) next.nickname = 'ニックネームを入力してください'
    else if ([...name].length > NICKNAME_MAX) next.nickname = `${NICKNAME_MAX}文字以内で入力してください`
    const capYen = parseYen(cap)
    if (capYen === null) next.cap = '上限金額を入力してください'
    else if (capYen % CAP_STEP !== 0) {
      const lower = Math.floor(capYen / CAP_STEP) * CAP_STEP
      const upper = lower + CAP_STEP
      next.cap = `上限金額は 100 円単位で入力してください(例: ${lower > 0 ? `${formatPrice(lower)} か ` : ''}${formatPrice(upper)})`
    } else if (capYen < room.start_price) next.cap = `開始価格(${formatPrice(room.start_price)})以上で入力してください`
    else if (capYen > CAP_MAX) next.cap = `${formatPrice(CAP_MAX)} 以下で入力してください`
    if ([...note.trim()].length > NOTE_MAX) next.note = `${NOTE_MAX}文字以内で入力してください`
    setErrors(next)
    if (Object.keys(next).length > 0 || capYen === null) return

    setSending(true)
    setFailure(null)
    try {
      const placed = await placeAuctionBid(room.join_code, {
        nickname: name,
        cap: capYen,
        persona,
        strategy,
        note: note.trim(),
        // 別のタブで先に参加していたら、その合言葉で送る(同じ人が 2 席取らないように)
        guest_token: loadAuctionToken(room.join_code) ?? token,
      })
      saveAuctionToken(room.join_code, placed.guest_token)
      onPlaced(
        {
          nickname: placed.nickname,
          persona: placed.persona,
          strategy: placed.strategy ?? strategy,
          cap: placed.cap,
          note: note.trim(),
        },
        placed.guest_token,
      )
    } catch (e) {
      if (e instanceof ApiError && e.code === 'invalid_cap') setErrors({ cap: CAP_STEP_MESSAGE })
      setFailure(errorMessage(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="la-sheet" onSubmit={submit} noValidate aria-label="AI 代理人に任せる">
      <Stack gap="md">
        <Text fw={800} size="lg">
          AI 代理人に任せる
        </Text>
        <TextInput
          label="ニックネーム"
          placeholder="例: ふうた"
          value={nickname}
          onChange={(e) => setNickname(e.currentTarget.value)}
          error={errors.nickname}
          maxLength={NICKNAME_MAX}
          description={`${NICKNAME_MAX}文字まで。大画面に出ます`}
          size="md"
        />
        <div>
          <NumberInput
            label="上限金額(円)"
            description="100 円単位。矢印で 100 円ずつ変えられます"
            placeholder={`${ceilToStep(room.start_price)} 以上`}
            inputMode="numeric"
            value={cap}
            onChange={setCap}
            step={CAP_STEP}
            min={CAP_STEP}
            max={CAP_MAX}
            clampBehavior="none"
            allowDecimal={false}
            allowNegative={false}
            thousandSeparator=","
            error={errors.cap}
            leftSection="¥"
            size="md"
          />
          <Group gap={6} mt={8} aria-label="上限の目安から入れる">
            {capPresets(room).map((v) => (
              <Button key={v} type="button" size="compact-sm" variant="light" onClick={() => setCap(v)}>
                {formatPrice(v)}
              </Button>
            ))}
          </Group>
        </div>
        <div>
          <Text size="sm" fw={600} mb={6} id="persona-label">
            代理人のキャラ
          </Text>
          <div className="la-persona-chips" role="radiogroup" aria-labelledby="persona-label">
            {PERSONAS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={persona === p.id}
                className="la-persona-chip"
                onClick={() => setPersona(p.id)}
              >
                <span aria-hidden="true" style={{ fontSize: 20 }}>
                  {p.emoji}
                </span>
                {p.label}
              </button>
            ))}
          </div>
          <Text size="xs" c="dimmed" mt={6}>
            キャラが変えるのは口調だけ。金額は規則が決めるので、どれを選んでも損得は同じです
          </Text>
        </div>
        <div>
          <Text size="sm" fw={600} mb={6} id="strategy-label">
            戦略
          </Text>
          <div className="la-persona-chips la-strategy-chips" role="radiogroup" aria-labelledby="strategy-label">
            {STRATEGIES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={strategy === s.id}
                className="la-persona-chip"
                onClick={() => setStrategy(s.id)}
              >
                {s.label}
                <span className="la-strategy-hint">{s.hint}</span>
              </button>
            ))}
          </div>
          <Text size="xs" c="dimmed" mt={6}>
            戦略が変えるのも実況の演出だけ。勝ち負けと払う額は上限だけで決まります
          </Text>
        </div>
        <TextInput
          label="ひとこと(任意)"
          placeholder="例: 娘のクリスマスに!"
          value={note}
          onChange={(e) => setNote(e.currentTarget.value)}
          error={errors.note}
          maxLength={NOTE_MAX}
          description={`${NOTE_MAX}文字まで。大画面の吹き出しに出ます`}
          size="md"
        />
        {failure ? (
          <Alert color="red" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Button type="submit" size="lg" loading={sending} fullWidth>
          {initial ? 'この内容で入れ直す' : 'この上限で参加する'}
        </Button>
        {onCancel ? (
          <Button variant="subtle" onClick={onCancel}>
            変えずに戻る
          </Button>
        ) : null}
        <Text size="sm" c="dimmed">
          勝った人の上限は誰にも見えません。降りた人は、降りた値段が大画面に出ます。勝ったら「2番目に高い上限」で買えるので、本当に出せる額をそのまま入れるのが一番得です
        </Text>
      </Stack>
    </form>
  )
}

/** 決着のあとの、自分の結果 */
function MyResult({
  me,
  result,
  mode,
  onClose,
}: {
  me: MyAuctionResult
  result: AuctionResult
  mode: AuctionRoom['mode']
  onClose: () => void
}) {
  const guestNote =
    mode === 'guest' ? (
      <p style={{ margin: '12px 0 0', fontSize: 13, opacity: 0.85 }}>体験モードのため実際のお金は動きません</p>
    ) : null

  if (!me.joined) {
    return (
      <div className="la-card" role="status">
        この競りには参加していません。
      </div>
    )
  }
  if (me.won) {
    return (
      <div className="la-celebrate" role="dialog" aria-modal="true" aria-label="落札しました">
        <div className="la-celebrate-inner">
          <div style={{ fontSize: 22, fontWeight: 800 }}>🎉 落札</div>
          <div className="la-celebrate-price">{formatPrice(me.final_price)}！</div>
          <p style={{ fontSize: 18, fontWeight: 700, margin: '12px 0 0' }}>
            {me.saved_yen && me.saved_yen > 0
              ? `上限より ${formatPrice(me.saved_yen)} 安く買えました`
              : '上限の金額で落札しました'}
          </p>
          <p style={{ margin: '4px 0 0', fontSize: 14 }}>
            {priceBasis(result) === 'second' ? '(決めたのは2番目の人の上限)' : '(決めたのは出品者の最低落札価格)'}
          </p>
          {guestNote}
          <div style={{ display: 'grid', gap: 10, marginTop: 22 }}>
            {me.can_purchase && me.item_id ? (
              <Link className="la-btn" data-tone="gold" to={`/items/${encodeURIComponent(me.item_id)}`}>
                この金額で購入へ進む
              </Link>
            ) : null}
            <button type="button" className="la-btn" data-tone="ghost" onClick={onClose}>
              閉じて競りの結果を見る
            </button>
          </div>
        </div>
      </div>
    )
  }
  return (
    <section className="la-card" aria-label="あなたの結果" style={{ textAlign: 'center' }}>
      <div style={{ fontSize: 20, fontWeight: 800 }}>
        {me.dropped_at_price !== null
          ? `${formatPrice(me.dropped_at_price)} で降りました。`
          : '今回は落札できませんでした。'}
      </div>
      <p style={{ margin: '6px 0 0', fontSize: 16 }}>お支払いはありません</p>
      {guestNote}
    </section>
  )
}

/** 自分の結果の下に出す「もし上限を別の額にしていたら」(本人の /me にだけ来る) */
function MyWhatIf({ me }: { me: MyAuctionResult }) {
  return me.joined && me.what_if && me.what_if.rows.length > 0 ? <AuctionWhatIf whatIf={me.what_if} /> : null
}

/**
 * スマホの参加画面(/live/:code・ログインなし・幅 400px が基準)。
 * 上限とキャラを 1 回入れるだけで、あとは AI 代理人が競る。締切のあとは大画面と同じ場面を再生し、最後に自分の結果を出す。
 */
export function LiveAuctionJoinPage() {
  const { code = '' } = useParams()
  const location = useLocation()
  const { status: authStatus } = useAuth()
  const { room, error, offsetMs, reload, unstable } = useLiveAuction(code)
  const { serverNow, frame } = useStageClock(room, offsetMs)
  const [token, setToken] = useState<string | null>(() => loadAuctionToken(code))
  const [seat, setSeat] = useState<Seat | null>(null)
  const [editing, setEditing] = useState(false)
  const [me, setMe] = useState<MyAuctionResult | null>(null)
  const [celebrateClosed, setCelebrateClosed] = useState(false)

  const signedIn = authStatus === 'signedIn'
  const status = room?.status
  const canAskMe = Boolean(token) || signedIn

  // 入れたことがある端末なら、自分の席(ニックネーム・キャラ・上限)を読み直す
  const isOpen = status === 'open'
  useEffect(() => {
    if (!canAskMe || !isOpen) return
    let cancelled = false
    getMyAuctionResult(code, token).then(
      (res) => {
        if (cancelled || !res.joined || !res.nickname) return
        setSeat(
          (prev) =>
            prev ?? {
              nickname: res.nickname ?? '',
              persona: res.persona ?? 'standard',
              strategy: res.strategy ?? 'normal',
              cap: res.my_cap,
            },
        )
      },
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [code, isOpen, canAskMe, token])

  // 決着したら自分の結果を読む(見せるのは再生が終わってから)。
  // 回線が一瞬切れて読めなかった勝者にも祝福と「購入へ進む」が出るよう、失敗したら間をおいて読み直す
  useEffect(() => {
    if (status !== 'closed' || !canAskMe) return
    let cancelled = false
    let timer: number | undefined
    const load = (attempt: number) => {
      getMyAuctionResult(code, token).then(
        (res) => {
          if (!cancelled) setMe(res)
        },
        () => {
          if (!cancelled && attempt < ME_RETRY_LIMIT) timer = window.setTimeout(() => load(attempt + 1), ME_RETRY_MS)
        },
      )
    }
    load(1)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [status, code, token, canAskMe])

  if (!room) {
    return (
      <main className="la-stage">
        <div className="la-phone" style={{ textAlign: 'center', paddingTop: 80 }}>
          {error ? (
            <div className="la-card">
              <h1 style={{ margin: 0, fontSize: 22 }}>ライブ競りが見つかりません</h1>
              <p className="la-muted">{errorMessage(error)}</p>
              <Link className="la-btn" to="/live/new">
                番号を入れ直す
              </Link>
            </div>
          ) : (
            <Loader color="teal" aria-label="ライブ競りを読み込んでいます" />
          )}
        </div>
      </main>
    )
  }

  const left = secondsLeft(room, serverNow)
  const memberOnly = room.mode === 'member' && !signedIn
  const replayDone = frame?.phase === 'done'

  return (
    <main className="la-stage">
      <div className="la-phone">
        <header style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <LiveBadge live={room.status !== 'closed'} />
          <Link to="/" style={{ fontWeight: 800, textDecoration: 'none' }}>
            Nego ライブ競り
          </Link>
          <span className="la-muted la-num" style={{ marginLeft: 'auto', fontSize: 13 }}>
            番号 {room.join_code}
          </span>
        </header>

        {unstable ? <ConnectionNotice message={UNSTABLE_MESSAGE} /> : null}
        {room.image_url ? <img className="la-phone-photo" src={room.image_url} alt={room.title} /> : null}
        <section>
          <h1 style={{ margin: 0, fontSize: 24, lineHeight: 1.25 }}>{room.title}</h1>
          <div style={{ display: 'flex', gap: 18, marginTop: 8 }}>
            <div>
              <div className="la-muted" style={{ fontSize: 12 }}>
                開始価格
              </div>
              <div className="la-num" style={{ fontSize: 20, fontWeight: 800 }}>
                {formatPrice(room.start_price)}
              </div>
            </div>
            {room.ai_market_price ? (
              <div>
                <div className="la-muted" style={{ fontSize: 12 }}>
                  AI の相場
                </div>
                <div className="la-num la-gold" style={{ fontSize: 20, fontWeight: 800 }}>
                  {formatPrice(room.ai_market_price)}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {acceptingEntries(room, serverNow) ? (
          <>
            {room.sales_pitch ? (
              <div className="la-pitch">
                <div className="la-pitch-label">🎤 AI 専属店員の実演</div>
                <p style={{ margin: '6px 0 0', fontSize: 15, lineHeight: 1.6 }}>{room.sales_pitch}</p>
              </div>
            ) : null}
            <div className="la-card" style={{ textAlign: 'center', padding: 14 }}>
              <div className="la-muted" style={{ fontSize: 13 }}>
                締切まで
              </div>
              <RemainingTimer seconds={left} fontSize={64} />
              <div className="la-muted" style={{ fontSize: 13, marginTop: 4 }}>
                いま {participantsLabel(room.participants)}
              </div>
            </div>

            {memberOnly ? (
              <div className="la-sheet">
                <Text fw={700}>この競りはログインした会員だけが参加できます</Text>
                <Button component={Link} to="/login" state={{ from: location.pathname }} mt="md" fullWidth>
                  ログインして参加する
                </Button>
              </div>
            ) : seat && !editing ? (
              <section className="la-card" aria-label="あなたの AI 代理人" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 40 }} aria-hidden="true">
                  {personaInfo(seat.persona).emoji}
                </div>
                <div style={{ fontSize: 20, fontWeight: 800 }}>あなたの AI 代理人が席に着きました</div>
                <p style={{ margin: '8px 0 0' }}>
                  {seat.nickname} さん({personaInfo(seat.persona).label}・{strategyInfo(seat.strategy).label})
                </p>
                {seat.cap !== null ? (
                  <p className="la-muted" style={{ margin: '4px 0 0', fontSize: 14 }}>
                    上限 {formatPrice(seat.cap)}(あなたにだけ表示)
                  </p>
                ) : null}
                <p style={{ margin: '12px 0 0', fontSize: 15 }}>
                  締切になったら、大画面とこの画面で競りが始まります
                </p>
                <button
                  type="button"
                  className="la-btn"
                  data-tone="ghost"
                  style={{ marginTop: 14 }}
                  onClick={() => setEditing(true)}
                >
                  上限・キャラ・戦略を変える
                </button>
              </section>
            ) : (
              <BidForm
                room={room}
                initial={seat}
                token={token}
                onCancel={seat ? () => setEditing(false) : undefined}
                onPlaced={(next, nextToken) => {
                  setSeat(next)
                  setToken(nextToken)
                  setEditing(false)
                  void reload()
                }}
              />
            )}
          </>
        ) : room.status !== 'closed' || !room.result || !frame ? (
          <ClosingPanel participants={room.participants.length} compact />
        ) : (
          <>
            <ReplayView participants={room.participants} result={room.result} frame={frame} compact />
            {replayDone && me && !(me.won && celebrateClosed) ? (
              <MyResult me={me} result={room.result} mode={room.mode} onClose={() => setCelebrateClosed(true)} />
            ) : null}
            {replayDone && me?.won && celebrateClosed ? (
              <section className="la-card" style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 800 }}>あなたが {formatPrice(me.final_price)} で落札しました</div>
                {me.can_purchase && me.item_id ? (
                  <Link
                    className="la-btn"
                    data-tone="gold"
                    style={{ marginTop: 12 }}
                    to={`/items/${encodeURIComponent(me.item_id)}`}
                  >
                    この金額で購入へ進む
                  </Link>
                ) : null}
              </section>
            ) : null}
            {replayDone && me && !(me.won && !celebrateClosed) ? <MyWhatIf me={me} /> : null}
            {replayDone && !canAskMe ? (
              <div className="la-card la-muted" style={{ textAlign: 'center' }}>
                この端末からは参加していません。
              </div>
            ) : null}
          </>
        )}
      </div>
    </main>
  )
}
