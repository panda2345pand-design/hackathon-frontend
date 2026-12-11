import {
  Alert,
  Badge,
  Button,
  Group,
  Paper,
  PasswordInput,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core'
import { type FormEvent, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/context'
import { auctionMemberModeEnabled } from '../config'
import { type ActiveAuction, type AuctionMode, createAuction, listActiveAuctions } from '../lib/auctionApi'
import { errorMessage } from '../lib/errors'
import { formatPrice, parseYen } from '../lib/format'

const PRICE_MAX = 9_999_999
const LOBBY_REFRESH_MS = 5000

/** デモ用の見本(1 クリックで入力)。price は目安の値段 */
const PRESETS = [
  { label: 'ワイヤレスイヤホン', price: 6500, description: 'ノイズキャンセリング付き。ケース・充電ケーブルあり。使用 3 か月。' },
  { label: '27インチ 4Kモニター', price: 28000, description: 'USB-C 給電対応。ドット抜けなし。元箱あり。' },
  { label: 'シティサイクル', price: 12000, description: '26インチ・6段変速。前カゴ・鍵つき。手渡しのみ。' },
] as const

/** 目安の値段から、開始価格(半分)と最低落札価格(8 割)を 100 円単位で決める */
function pricesFrom(price: number): { start: string; reserve: string } {
  const round100 = (n: number) => String(Math.max(100, Math.round(n / 100) * 100))
  return { start: round100(price * 0.5), reserve: round100(price * 0.8) }
}

interface FormValues {
  title: string
  description: string
  start: string
  reserve: string
  duration: string
  mode: AuctionMode
  seedBots: boolean
}

type FormErrors = Partial<Record<'title' | 'start' | 'reserve', string>>

function initialValues(params: URLSearchParams): FormValues {
  const price = parseYen(params.get('price') ?? '')
  const fromPrice = price ? pricesFrom(price) : { start: '', reserve: '' }
  const start = parseYen(params.get('start') ?? '')
  return {
    title: (params.get('title') ?? '').slice(0, 80),
    description: '',
    start: start ? String(start) : fromPrice.start,
    reserve: fromPrice.reserve || (start ? String(start) : ''),
    duration: '90',
    mode: 'guest',
    seedBots: true,
  }
}

function statusLabel(a: ActiveAuction): { label: string; color: string } {
  if (a.status === 'open') return { label: '受付中', color: 'nego' }
  if (a.status === 'closing') return { label: '締切', color: 'yellow' }
  return { label: '終了', color: 'gray' }
}

/** 番号で参加 + 開催中の一覧(ログインなしで見られる) */
function JoinLobby() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [auctions, setAuctions] = useState<ActiveAuction[] | null>(null)
  const [listError, setListError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = () =>
      listActiveAuctions().then(
        (res) => {
          if (cancelled) return
          setAuctions(res.auctions)
          setListError(null)
        },
        (e: unknown) => {
          if (!cancelled) setListError(errorMessage(e))
        },
      )
    void load()
    const id = window.setInterval(() => void load(), LOBBY_REFRESH_MS)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [])

  const join = (event: FormEvent) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(code)) {
      setCodeError('6桁の番号を入力してください')
      return
    }
    navigate(`/live/${code}`)
  }

  return (
    <section className="la-lobby-hero" aria-labelledby="lobby-title">
      <Stack gap="md">
        <div>
          <span className="la-live" style={{ marginBottom: 10 }}>
            LIVE
          </span>
          <Title order={1} id="lobby-title" mt={10} c="white">
            AI ライブ競り
          </Title>
          <Text mt={6} style={{ color: 'rgb(236 253 245 / 0.75)' }}>
            会場のみんながスマホで「上限」と「キャラ」を 1 回入れるだけ。大画面で AI 代理人がキャラの口調で競り合います。落札額を決めるのは AI ではなく、公開した規則(2番目に高い上限)です。
          </Text>
        </div>
        <form onSubmit={join} noValidate>
          <Group align="flex-start" gap="sm" wrap="wrap">
            <TextInput
              aria-label="参加番号(6桁)"
              placeholder="参加番号 6桁"
              inputMode="numeric"
              value={code}
              onChange={(e) => {
                setCode(e.currentTarget.value.replace(/[^\d]/g, '').slice(0, 6))
                setCodeError(null)
              }}
              error={codeError}
              size="md"
              style={{ flex: '1 1 180px', maxWidth: 260 }}
              styles={{ input: { letterSpacing: '0.2em', fontWeight: 700 } }}
            />
            <Button type="submit" size="md" color="nego">
              番号で参加する
            </Button>
          </Group>
        </form>

        <div>
          <Text fw={700} c="white" mb={8}>
            開催中・直近のライブ競り
          </Text>
          {listError ? (
            <Text size="sm" style={{ color: 'rgb(236 253 245 / 0.75)' }}>
              一覧を読み込めませんでした({listError})
            </Text>
          ) : auctions === null ? (
            <Text size="sm" style={{ color: 'rgb(236 253 245 / 0.75)' }}>
              読み込んでいます…
            </Text>
          ) : auctions.length === 0 ? (
            <Text size="sm" style={{ color: 'rgb(236 253 245 / 0.75)' }}>
              いま開催中のライブ競りはありません。下のフォームから開催できます。
            </Text>
          ) : (
            <div className="la-lobby-list">
              {auctions.map((a) => {
                const s = statusLabel(a)
                return (
                  <Paper key={a.join_code} p="md" radius="lg" data-testid="lobby-card">
                    <Group justify="space-between" gap={6} wrap="nowrap">
                      <Badge color={s.color} variant="light">
                        {s.label}
                      </Badge>
                      <Text size="xs" c="dimmed" className="la-num">
                        番号 {a.join_code}
                      </Text>
                    </Group>
                    <Text fw={700} mt={8} lineClamp={2}>
                      {a.title}
                    </Text>
                    <Text size="sm" c="dimmed">
                      開始 {formatPrice(a.start_price)}・{a.participant_count} 人参加
                      {a.mode === 'guest' ? '・体験モード' : ''}
                    </Text>
                    <Group gap={8} mt="sm">
                      <Button component={Link} to={`/live/${a.join_code}`} size="xs" disabled={a.status !== 'open'}>
                        スマホで参加
                      </Button>
                      <Button component={Link} to={`/live/${a.join_code}/screen`} size="xs" variant="light">
                        大画面で見る
                      </Button>
                    </Group>
                  </Paper>
                )
              })}
            </div>
          )}
        </div>
      </Stack>
    </section>
  )
}

/** 新しいライブ競りを開催する(ログインした人だけ) */
function CreateForm() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const memberMode = auctionMemberModeEnabled()
  // 商品とつなぐ(item_id)のは、落札額で購入へ進む本番購入モードのためだけ。体験モードだけのときは送らない
  const itemId = memberMode ? params.get('item_id') : null
  const imageUrl = params.get('image_url')
  const [values, setValues] = useState<FormValues>(() => initialValues(params))
  const [errors, setErrors] = useState<FormErrors>({})
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const next: FormErrors = {}
    const title = values.title.trim()
    if (!title) next.title = '商品名を入力してください'
    else if (title.length > 80) next.title = '80文字以内で入力してください'
    const start = parseYen(values.start)
    const reserve = parseYen(values.reserve)
    if (start === null) next.start = '開始価格を 1 円以上の整数で入力してください'
    else if (start > PRICE_MAX) next.start = `${formatPrice(PRICE_MAX)} 以下で入力してください`
    if (reserve === null) next.reserve = '最低落札価格を 1 円以上の整数で入力してください'
    else if (reserve > PRICE_MAX) next.reserve = `${formatPrice(PRICE_MAX)} 以下で入力してください`
    else if (start !== null && reserve < start) next.reserve = '開始価格以上にしてください'
    setErrors(next)
    if (Object.keys(next).length > 0 || start === null || reserve === null) return

    setSending(true)
    setFailure(null)
    try {
      const created = await createAuction({
        item_id: itemId,
        title,
        description: values.description.trim() || undefined,
        image_url: imageUrl,
        start_price: start,
        reserve_price: reserve,
        duration_seconds: Number(values.duration),
        mode: memberMode ? values.mode : 'guest',
        // 本番購入モードでは AI の練習相手を入れない(練習相手の上限で、本物の買い手の支払額が上がってしまうため)
        seed_demo_bots: (!memberMode || values.mode === 'guest') && values.seedBots,
      })
      navigate(`/live/${created.join_code}/screen`)
    } catch (e) {
      setFailure(errorMessage(e))
      setSending(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-labelledby="create-title">
      <Stack gap="md">
        <div>
          <Text size="sm" fw={600} mb={6}>
            デモ用の見本(1 クリックで入力)
          </Text>
          <Group gap="xs">
            {PRESETS.map((p) => (
              <Button
                key={p.label}
                variant="default"
                size="sm"
                onClick={() => {
                  const prices = pricesFrom(p.price)
                  setValues((prev) => ({
                    ...prev,
                    title: p.label,
                    description: p.description,
                    start: prices.start,
                    reserve: prices.reserve,
                  }))
                  setErrors({})
                }}
              >
                {p.label} {formatPrice(p.price)}
              </Button>
            ))}
          </Group>
        </div>
        {memberMode && itemId ? (
          <Alert color="nego" variant="light">
            出品中の商品とつないで開催します(本番購入モードでは、落札額で購入へ進めます)
          </Alert>
        ) : null}
        <TextInput
          label="商品名"
          value={values.title}
          onChange={(e) => set('title', e.currentTarget.value)}
          error={errors.title}
          maxLength={80}
        />
        <Textarea
          label="説明(任意)"
          description="AI 専属店員の実演トークの材料になります"
          value={values.description}
          onChange={(e) => set('description', e.currentTarget.value)}
          maxLength={400}
          autosize
          minRows={2}
        />
        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
          <TextInput
            label="開始価格(円)"
            inputMode="numeric"
            leftSection="¥"
            value={values.start}
            onChange={(e) => set('start', e.currentTarget.value.replace(/[^\d]/g, ''))}
            error={errors.start}
          />
          {/* 大画面に映したまま開催しても会場に見えないよう、ふだんは伏せ字にする(目のボタンで表示) */}
          <PasswordInput
            label="最低落札価格(円)"
            description="これに届かなければ不成立。参加者には見えません"
            inputWrapperOrder={['label', 'input', 'description', 'error']}
            inputMode="numeric"
            autoComplete="off"
            leftSection="¥"
            visibilityToggleButtonProps={{ 'aria-label': '最低落札価格の表示を切り替える' }}
            value={values.reserve}
            onChange={(e) => set('reserve', e.currentTarget.value.replace(/[^\d]/g, ''))}
            error={errors.reserve}
          />
        </SimpleGrid>
        <div>
          <Text size="sm" fw={600} mb={6}>
            受付の長さ
          </Text>
          <SegmentedControl
            value={values.duration}
            onChange={(v) => set('duration', v)}
            data={[
              { value: '60', label: '60 秒' },
              { value: '90', label: '90 秒' },
              { value: '120', label: '120 秒' },
            ]}
          />
        </div>
        {memberMode ? (
          <div>
            <Text size="sm" fw={600} mb={6}>
              モード
            </Text>
            <SegmentedControl
              value={values.mode}
              onChange={(v) => set('mode', v as AuctionMode)}
              data={[
                { value: 'guest', label: '体験モード' },
                { value: 'member', label: '本番購入モード', disabled: !itemId },
              ]}
            />
            <Text size="xs" c="dimmed" mt={6}>
              {values.mode === 'guest'
                ? '体験モード: ログインなしで会場の全員が参加できます。お金は動きません'
                : '本番購入モード: ログインした会員だけが参加でき、落札した人は落札額で購入へ進めます'}
              {!itemId ? '(本番購入モードは、出品中の商品ページから開催したときに選べます)' : ''}
            </Text>
          </div>
        ) : (
          <Text size="xs" c="dimmed">
            体験モード: ログインなしで会場の全員が参加できます。お金は動きません
          </Text>
        )}
        {!memberMode || values.mode === 'guest' ? (
          <Switch
            checked={values.seedBots}
            onChange={(e) => set('seedBots', e.currentTarget.checked)}
            label="AI の練習相手 3 人を入れる"
            description="参加者が少なくても競りになるよう、AI だけの参加者を足します。大画面には「AI の練習相手」と表示します(体験モードだけ)"
          />
        ) : null}
        {failure ? (
          <Alert color="red" role="alert">
            {failure}
          </Alert>
        ) : null}
        {/* スマホ幅では 2 行に折り返す(1 行のままだと文字が切れる) */}
        <Button type="submit" size="lg" loading={sending} h="auto" py="sm" styles={{ label: { whiteSpace: 'normal' } }}>
          ライブ競りを開始して大画面を開く
        </Button>
      </Stack>
    </form>
  )
}

/**
 * ライブ競りの入口(/live/new)。
 * 上は番号で参加・開催中の一覧(だれでも)、下は新しく開催するフォーム(ログインした人だけ)。
 * 商品ページから ?item_id=&title=&price= を付けて来ると、フォームが埋まった状態で開く。
 */
export function LiveAuctionCreatePage() {
  const { status } = useAuth()
  const location = useLocation()
  return (
    <Stack gap="xl" py="lg">
      <JoinLobby />
      <Paper withBorder radius="lg" p={{ base: 'md', sm: 'xl' }}>
        <Title order={2} id="create-title" mb="md">
          新しいライブ競りを開催する
        </Title>
        {status === 'signedIn' ? (
          <CreateForm />
        ) : status === 'loading' ? (
          <Text c="dimmed">ログイン状態を確認しています…</Text>
        ) : (
          <Stack gap="sm" align="flex-start">
            <Text>開催するにはログインしてください。参加はログインなしでできます。</Text>
            <Button component={Link} to="/login" state={{ from: location.pathname + location.search }}>
              ログインして開催する
            </Button>
          </Stack>
        )}
      </Paper>
    </Stack>
  )
}
