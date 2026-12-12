import { Alert, Badge, Button, Chip, Group, Modal, NumberInput, SegmentedControl, Skeleton, Stack, Text } from '@mantine/core'
import { IconArrowsExchange, IconScale, IconSparkles } from '@tabler/icons-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { ApiError, autoNegotiate } from '../api'
import { errorMessage } from '../lib/errors'
import { formatPrice, parseYen } from '../lib/format'
import { prefersReducedMotion } from '../lib/motion'
import { bubbleCount, defaultMaxPrice } from '../lib/negotiation'
import { DEFAULT_PACE, PACES, isPace, paceInfo } from '../lib/paces'
import { DEFAULT_PERSONA, PERSONAS, isPersona, personaInfo } from '../lib/personas'
import type { AutoNegotiation, ItemDetail, NegotiationPace, NegotiationPersona, PriceEstimate } from '../types'
import { AiSourceBadge } from './AiSourceBadge'
import { BuyerGainBar } from './BuyerGainBar'
import { NegotiationAiInputs } from './NegotiationAiInputs'
import { NegotiationMeter } from './NegotiationMeter'
import { NegotiationTranscript } from './NegotiationTranscript'

interface AutoNegotiateModalProps {
  item: ItemDetail
  opened: boolean
  onClose: () => void
  /** 商品ページですでに読み込んである「適正価格の目安」。あれば上限を決めるヒントに出す */
  estimate?: PriceEstimate | null
  /** 交渉の結果が返ってきたとき(合意でも不成立でも)。親が「合意済み」の表示を読み直すのに使う */
  onSettled?: (result: AutoNegotiation) => void
  /** 「この金額で購入する」。親がこのモーダルを閉じて、購入の確認を開く */
  onPurchase: () => void
  /** 吹き出しを 1 個ずつ出す間隔(ミリ秒)。テストで短くするための引数 */
  stepMs?: number
}

interface Failure {
  title: string
  body: string
  /** すでに合意しているときは、購入へ進むボタンを出す */
  canPurchase?: boolean
}

/** API のエラーコードごとの説明。知らないコードは、サーバーの文をそのまま出す */
function toFailure(error: unknown): Failure {
  const code = error instanceof ApiError ? error.code : ''
  switch (code) {
    case 'own_item':
      return { title: '自分の商品です', body: '自分が出品した商品には、AI 交渉を使えません。' }
    case 'sold_out':
      return { title: '売り切れました', body: 'この商品は、たった今ほかの人に売れました。' }
    case 'auto_negotiation_disabled':
      return {
        title: 'AI 交渉を受け付けていません',
        body: '出品者が最低価格の設定を外しました。「価格交渉する」から、出品者に直接提案できます。',
      }
    case 'already_agreed':
      return {
        title: 'すでに合意しています',
        body: 'この商品は、すでに金額が決まっています。合意した金額で購入に進めます。',
        canPurchase: true,
      }
    case 'too_many_negotiations':
      return {
        title: 'AI 交渉回数の上限に達しました',
        body: 'AI 交渉は 1 つの商品につき 5 回までです。「価格交渉する」から、出品者に直接提案できます。',
      }
    default:
      return { title: '交渉を始められませんでした', body: errorMessage(error) }
  }
}

/** 「あなたの AI ⇄ 出品者の AI」の小さな図(何が起きるかをひと目で伝える) */
function Sides() {
  // 2 つの AI を、同じ形の白いカードで並べる。先頭の丸いマークは、やりとりの画面で AI に付くマークと同じ
  const side = (label: string, note: string) => (
    <Group gap="xs" wrap="nowrap" className="lit-card" p="sm" style={{ flex: 1, minWidth: 0 }}>
      <span className="ng-agent" style={{ marginTop: 0 }} aria-hidden />
      <div style={{ minWidth: 0 }}>
        <Text size="sm" fw={600} lh={1.4}>
          {label}
        </Text>
        <Text size="xs" c="dimmed" lh={1.4}>
          {note}
        </Text>
      </div>
    </Group>
  )
  return (
    // lit: ランディングで製品の画面の後ろに敷いている「空色の面」
    <Group gap="xs" wrap="nowrap" align="center" className="lit" p="sm">
      {side('あなたの AI', '上限を知っている')}
      <IconArrowsExchange size={20} style={{ flexShrink: 0 }} aria-hidden />
      {side('出品者の AI', '最低価格を知っている')}
    </Group>
  )
}

/** 交渉中・結果の画面の上に出す「いまのキャラ」の小さなバッジ */
function PersonaBadge({ persona }: { persona: string | null | undefined }) {
  const info = personaInfo(persona)
  return (
    <Badge variant="light" size="md" className="persona-badge" aria-label={`あなたの AI のキャラ:${info.label}`}>
      {info.emoji} あなたの AI:{info.label}
    </Badge>
  )
}

/**
 * AI 同士の価格交渉(このアプリの目玉)。
 * ① 買い手が「出せる上限」を自分の AI に預ける → ② サーバーで 2 つの AI が最大 4 往復する
 * → ③ 返ってきたやりとりを、チャットのように 1 個ずつ見せる → ④ 合意なら購入へ、不成立なら上限を変えてもう一度。
 * 合意するか・いくらかはサーバーの数字の規則が決める。画面は結果を順番に見せるだけで、金額は計算しない。
 */
export function AutoNegotiateModal({
  item,
  opened,
  onClose,
  estimate,
  onSettled,
  onPurchase,
  stepMs = 700,
}: AutoNegotiateModalProps) {
  const [maxInput, setMaxInput] = useState<number | string>(() => defaultMaxPrice(item.price))
  const [inputError, setInputError] = useState<string | null>(null)
  /** 買い手 AI のキャラ。口調だけが変わる(金額の規則には渡さない) */
  const [persona, setPersona] = useState<NegotiationPersona>(DEFAULT_PERSONA)
  /** 進め方。キャラと違い、金額の規則に渡す(買い手の AI の上げ方と、最後の往復の金額の位置の範囲が変わる) */
  const [pace, setPace] = useState<NegotiationPace>(DEFAULT_PACE)
  const [running, setRunning] = useState(false)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [result, setResult] = useState<AutoNegotiation | null>(null)
  /** いま見せている吹き出しの数 */
  const [visible, setVisible] = useState(0)
  const endRef = useRef<HTMLDivElement>(null)

  const total = result ? bubbleCount(result.rounds) : 0
  const playing = result !== null && visible < total

  // 吹き出しを 1 個ずつ増やす。全部出たら止まる
  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => setVisible((v) => v + 1), stepMs)
    return () => window.clearTimeout(timer)
  }, [playing, visible, stepMs])

  // 新しい吹き出しや結果が画面の外に出ないように、いちばん下まで動かす
  useEffect(() => {
    if (!result) return
    endRef.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [result, visible])

  /** 入力に戻る。入れた上限は残す(不成立のあと、少し上げてやり直しやすいように) */
  const backToForm = () => {
    setResult(null)
    setVisible(0)
    setFailure(null)
  }

  const close = () => {
    if (running) return
    backToForm()
    onClose()
  }

  const goPurchase = () => {
    backToForm()
    onPurchase()
  }

  const start = async (event: FormEvent) => {
    event.preventDefault()
    const maxPrice = parseYen(maxInput)
    if (maxPrice === null) {
      setInputError('出せる上限を 1 円以上の整数で入力してください')
      return
    }
    setInputError(null)
    setFailure(null)
    setRunning(true)
    try {
      const res = await autoNegotiate(item.id, maxPrice, persona, pace)
      setResult(res)
      // 動きを減らす設定の人には、最初から全部を見せる
      setVisible(prefersReducedMotion() ? bubbleCount(res.rounds) : Math.min(1, bubbleCount(res.rounds)))
      onSettled?.(res)
    } catch (error) {
      setFailure(toFailure(error))
    } finally {
      setRunning(false)
    }
  }

  const predicted = estimate?.available ? estimate.predicted_price : null
  const typedMax = parseYen(maxInput)
  const listPrice = result?.list_price ?? item.price
  const agreed = result?.outcome === 'agreed' ? result.agreed_price : null
  const saved = agreed !== null ? listPrice - agreed : 0
  // 買い手本人の得 = 入れた上限 − 合意額(取引しなかった場合と比べた得)。上限は買い手本人への応答にだけ入る。
  // 2 人の得の合計(上限 − 最低価格)や分け方の割合は、ここには出さない(サーバーも返さない。上限を知っている買い手が、最低価格を引き算で出せる)
  const myMax = typeof result?.max_price === 'number' ? result.max_price : null
  const belowMax = agreed !== null && myMax !== null ? myMax - agreed : null

  return (
    <Modal opened={opened} onClose={close} title="AI に交渉を任せる" centered size="md">
      <Stack gap="md">
        <Group justify="space-between" gap="xs" wrap="nowrap">
          <Text size="sm" c="dimmed" lineClamp={1} style={{ flex: 1 }}>
            {item.title}
          </Text>
          <Text size="sm" className="price" style={{ flexShrink: 0 }}>
            出品価格 <b>{formatPrice(item.price)}</b>
          </Text>
        </Group>

        {!result && !running && (
          <form onSubmit={start} noValidate>
            <Stack gap="md">
              <Sides />
              <Stack gap={4}>
                <Text size="sm" lh={1.7}>
                  あなたの AI と出品者の AI が、最大 4 往復で金額を話し合います。AI が提示した金額は、お互いに見えます。
                </Text>
                {/* 上限は、合意しても不成立でも、出品者の画面に「上限」としては出ない。あなたの AI は、上限そのものを提示しない
                    (2026-12-08 に規則を直した。それまでは、不成立のとき最後の提示が上限で、ここにもそう書いていた)。
                    合意額がちょうど上限になることはあるので、「同じ金額はどこにも出ない」とは書かない */}
                <Text size="xs" c="dimmed" lh={1.6}>
                  出品者の最低価格は、あなたには表示されません。
                  あなたの上限も、合意しても不成立でも、出品者には表示されません(合意額が、上限と同じ金額になることはあります)。
                </Text>
              </Stack>

              <div>
                <NumberInput
                  label="出せる上限(円)"
                  description="あなたの AI は、この金額より高くは買いません"
                  value={maxInput}
                  onChange={setMaxInput}
                  error={inputError}
                  min={1}
                  allowDecimal={false}
                  allowNegative={false}
                  thousandSeparator=","
                  prefix="¥"
                  inputMode="numeric"
                  data-autofocus
                  required
                />
                {predicted !== null && (
                  <Group gap={6} mt={6}>
                    <Text size="xs" c="dimmed" className="price">
                      AI の適正価格の目安:{formatPrice(predicted)}
                    </Text>
                    <Button variant="subtle" size="compact-xs" onClick={() => setMaxInput(predicted)}>
                      この金額を上限にする
                    </Button>
                  </Group>
                )}
                {typedMax !== null && typedMax >= item.price && (
                  <Text size="xs" c="dimmed" mt={6}>
                    上限が出品価格以上なので、出品価格の {formatPrice(item.price)} で合意します(それより高くは買いません)。
                  </Text>
                )}
              </div>

              <div>
                <Text size="sm" fw={500} mb={6} id="pace-label">
                  進め方
                </Text>
                <SegmentedControl
                  aria-labelledby="pace-label"
                  value={pace}
                  onChange={(value) => setPace(isPace(value) ? value : DEFAULT_PACE)}
                  data={PACES.map((p) => ({ value: p.id, label: p.label }))}
                  size="sm"
                  fullWidth
                />
                <Text size="xs" c="dimmed" mt={6} lh={1.6}>
                  {paceInfo(pace).description}
                  金額は公開した規則が決めます(違いは「AI のしくみ」の成績表)。
                </Text>
              </div>

              <fieldset className="persona-picker">
                <Text component="legend" size="sm" fw={500} mb={6}>
                  あなたの AI のキャラ
                </Text>
                <Chip.Group
                  multiple={false}
                  value={persona}
                  onChange={(value) => setPersona(isPersona(value) ? value : DEFAULT_PERSONA)}
                >
                  <div className="persona-picker__chips">
                    {PERSONAS.map((p) => (
                      <Chip key={p.id} value={p.id} variant="outline" radius="xl" size="sm">
                        {p.emoji} {p.label}
                      </Chip>
                    ))}
                  </div>
                </Chip.Group>
                <Text size="xs" c="dimmed" mt={6}>
                  {personaInfo(persona).sample}
                </Text>
                {/* キャラで得や損が出ると思われないように、選ぶ場所のすぐ下に書く */}
                <Text size="xs" fw={500} mt={8} className="persona-picker__fair">
                  <IconScale size={14} aria-hidden />
                  どのキャラを選んでも、金額は公開した規則が決めるので偏りません
                </Text>
              </fieldset>

              {failure && (
                <Alert color="red" variant="light" role="alert" title={failure.title}>
                  {failure.body}
                  {failure.canPurchase && (
                    <Group mt="sm">
                      <Button size="xs" onClick={goPurchase}>
                        合意した金額で購入に進む
                      </Button>
                    </Group>
                  )}
                </Alert>
              )}

              <Group justify="flex-end">
                <Button variant="default" onClick={close}>
                  やめる
                </Button>
                <Button type="submit" leftSection={<IconSparkles size={16} aria-hidden />}>
                  交渉を始める
                </Button>
              </Group>
            </Stack>
          </form>
        )}

        {running && (
          // 結果が返るまで、吹き出しと同じ形の枠を出しておく(届いたときに画面が大きく動かないように)
          <Stack gap="sm" role="status" aria-label="2 つの AI が交渉しています">
            <Group justify="center">
              <PersonaBadge persona={persona} />
            </Group>
            <Text size="sm" c="dimmed" ta="center">
              2 つの AI が交渉しています…
            </Text>
            <Skeleton height={64} width="70%" radius="md" style={{ alignSelf: 'flex-end' }} />
            <Skeleton height={64} width="70%" radius="md" />
            <Skeleton height={64} width="70%" radius="md" style={{ alignSelf: 'flex-end' }} />
          </Stack>
        )}

        {result && (
          <Stack gap="md">
            {/* 応答に persona が無い(古いバックエンド)ときは、選んだキャラを出す */}
            <Group gap="xs">
              <PersonaBadge persona={result.persona ?? persona} />
              <Badge variant="outline" size="md" aria-label={`進め方:${paceInfo(result.pace ?? pace).label}`}>
                進め方:{paceInfo(result.pace ?? pace).label}
              </Badge>
            </Group>
            {typeof result.max_price === 'number' && (
              <Text size="xs" c="dimmed" className="price">
                あなたの上限:{formatPrice(result.max_price)}
                {/* 提示のどれかが上限と同じなら、その金額は出品者の記録にも出ている */}
                {result.rounds.some((r) => r.buyer_offer === result.max_price)
                  ? '(この金額は、あなたの提示として出品者にも表示されています)'
                  : '(出品者には表示されません)'}
              </Text>
            )}

            {/* 歩み寄りメーター: 吹き出しと同じ速さで、2 つの提示額が 1 本の線の上で近づく(やりとりの log の外に置く) */}
            <NegotiationMeter
              rounds={result.rounds}
              listPrice={listPrice}
              visibleCount={visible}
              outcome={result.outcome}
              agreedPrice={result.agreed_price}
              labels={{ buyer: 'あなた側', seller: '出品者側' }}
            />

            <NegotiationTranscript rounds={result.rounds} viewer="buyer" visibleCount={visible} />

            {playing && (
              <Group justify="center">
                <Button variant="subtle" color="gray" size="xs" onClick={() => setVisible(total)}>
                  すべて表示
                </Button>
              </Group>
            )}

            {!playing && agreed !== null && (
              // ng-deal: 合意のカード(緑のうすい面 + 緑の細い枠)。ランディングの「合意」と同じ描き方
              <div className="ng-deal nego-bubble nego-deal-climax" role="status">
                <Group gap="sm" align="center">
                  <Badge size="lg" variant="light">
                    合意
                  </Badge>
                  <Text className="price ng-deal__amt" component="span">
                    {formatPrice(agreed)}
                  </Text>
                </Group>
                {belowMax !== null && belowMax >= 0 && (
                  <Text size="sm" mt={6} fw={600} className="price">
                    {belowMax > 0
                      ? `あなたが入れた上限 ${formatPrice(myMax)} より ${formatPrice(belowMax)} 安く買えます`
                      : `あなたが入れた上限 ${formatPrice(myMax)} ちょうどの金額です`}
                  </Text>
                )}
                <Text size="sm" mt={belowMax !== null && belowMax >= 0 ? 2 : 6} className="price">
                  {saved > 0
                    ? `出品価格 ${formatPrice(listPrice)} より ${formatPrice(saved)} 安い(${Math.round((saved / listPrice) * 100)}% 引き)`
                    : `出品価格 ${formatPrice(listPrice)} と同じ金額です`}
                </Text>
                {myMax !== null && (
                  <div style={{ marginTop: 12 }}>
                    <BuyerGainBar agreed={agreed} max={myMax} list={listPrice} />
                  </div>
                )}
                <Text size="xs" c="dimmed" mt={myMax !== null ? 10 : 6}>
                  購入はまだ確定していません。あとで購入するときは、マイページの「出した価格交渉」から進めます。
                </Text>
              </div>
            )}

            {!playing && result.outcome === 'no_deal' && (
              <div className="ng-nodeal nego-bubble" role="status">
                <Group gap="sm" align="center">
                  <Badge size="lg" color="gray" variant="light">
                    不成立
                  </Badge>
                  <Text fw={600}>今回は金額が合いませんでした</Text>
                </Group>
                <Text size="sm" mt={6}>
                  {result.rounds.length} 往復しても、2 つの AI の金額が折り合いませんでした。上限を上げると合意できることがあります。
                </Text>
              </div>
            )}

            {/* どう決めたかと、せりふの出どころは、演出の途中でもいつも見せる(このアプリの方針: 正直に出す) */}
            <div className="ng-rule">
              <Text size="xs" fw={500} c="dimmed" mb={4}>
                合意の決め方(数字の規則)
              </Text>
              <Text size="sm" lh={1.7}>
                {result.rule}
              </Text>
              <Group gap="xs" mt="xs" align="center">
                <Text size="xs" c="dimmed">
                  せりふ:
                </Text>
                <AiSourceBadge source={result.source} />
              </Group>
              <NegotiationAiInputs inputs={result.ai_inputs} />
            </div>

            {!playing && (
              <Group justify="flex-end">
                {agreed !== null ? (
                  <>
                    <Button variant="default" onClick={close}>
                      あとで
                    </Button>
                    <Button onClick={goPurchase}>この金額で購入する</Button>
                  </>
                ) : (
                  <>
                    <Button variant="default" onClick={close}>
                      閉じる
                    </Button>
                    <Button onClick={backToForm}>上限を変えてもう一度</Button>
                  </>
                )}
              </Group>
            )}
            <div ref={endRef} />
          </Stack>
        )}
      </Stack>
    </Modal>
  )
}
