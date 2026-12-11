import { Alert, Badge, Button, Group, NumberInput, Paper, SimpleGrid, Skeleton, Stack, Text, Title } from '@mantine/core'
import { IconSparkles } from '@tabler/icons-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { previewNegotiation } from '../api'
import { NegotiationAiInputs } from '../components/NegotiationAiInputs'
import { NegotiationMeter } from '../components/NegotiationMeter'
import { NegotiationTranscript } from '../components/NegotiationTranscript'
import { errorMessage } from '../lib/errors'
import { formatPrice, parseYen } from '../lib/format'
import { prefersReducedMotion } from '../lib/motion'
import { bubbleCount } from '../lib/negotiation'
import type { NegotiationPreview, NegotiationPreviewInput } from '../types'

/** サーバーと同じ上限(docs/api.md の「規則の試し台」) */
const MAX_YEN = 9_999_999

type Field = 'list_price' | 'min_price' | 'max_price'
type Values = Record<Field, number | string>
type Errors = Partial<Record<Field, string>>

const LABELS: Record<Field, string> = {
  list_price: '出品価格',
  min_price: '売り手の最低価格',
  max_price: '買い手の上限',
}

/**
 * 見本の数字。デモで入力の手間を省くため(どちらの結果になるかは「上限 >= 最低価格」だけで決まる)。
 * 「不成立になる例」は、両方が歩み寄って近づくが、あと少し(¥300)届かない数字にしてある
 * (2026-12-07 の夜までは上限 ¥3,500 で、買い手が 4 往復とも ¥3,500 のままだった)
 */
const SAMPLES: { label: string; values: NegotiationPreviewInput }[] = [
  { label: '合意する例', values: { list_price: 5000, min_price: 4000, max_price: 4500 } },
  { label: '不成立になる例', values: { list_price: 5000, min_price: 4200, max_price: 3900 } },
  { label: '上限 = 最低価格の例', values: { list_price: 5000, min_price: 4000, max_price: 4000 } },
]

const NAMES = { buyer: '買い手の AI', seller: '売り手の AI' }

/** 入力を確かめる。サーバーも同じことを確かめるが、送る前に欄の下で分かるようにする */
function validate(values: Values): { input: NegotiationPreviewInput | null; errors: Errors } {
  const errors: Errors = {}
  const parsed = {} as NegotiationPreviewInput
  for (const field of Object.keys(LABELS) as Field[]) {
    const n = parseYen(values[field])
    if (n === null) errors[field] = `${LABELS[field]}を 1 円以上の整数で入力してください`
    else if (n > MAX_YEN) errors[field] = `${formatPrice(MAX_YEN)} 以下で入力してください`
    else parsed[field] = n
  }
  if (!errors.list_price && !errors.min_price && parsed.min_price > parsed.list_price) {
    // 最低価格の欄の下に出すので、欄の名前は繰り返さない(欄の幅で折り返さない長さにする)
    errors.min_price = '出品価格以下にしてください'
  }
  return { input: Object.keys(errors).length === 0 ? parsed : null, errors }
}

/**
 * 規則の試し台(ログインなし)。
 * 出品価格・売り手の最低価格・買い手の上限の 3 つを自分で決めて「試す」を押すと、本番と同じ規則で 2 つの AI が交渉する。
 * 本物の交渉はログイン・商品・回数の上限が要るので、規則そのものを何度でも確かめられる場所として分けた。
 * 金額はサーバーの規則が決め、画面は結果を順番に見せるだけ(AutoNegotiateModal と同じ見せ方)。
 */
export function PlaygroundPage({ stepMs = 500 }: { stepMs?: number }) {
  const [values, setValues] = useState<Values>(SAMPLES[0].values)
  const [errors, setErrors] = useState<Errors>({})
  const [running, setRunning] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const [result, setResult] = useState<NegotiationPreview | null>(null)
  /** 結果を出したときの入力(結果の下に並べて、自分で見比べられるようにする) */
  const [tried, setTried] = useState<NegotiationPreviewInput | null>(null)
  const [visible, setVisible] = useState(0)
  const endRef = useRef<HTMLDivElement>(null)
  /** 何回目の「試す」か。通信中に別の見本を押したら、前の応答は捨てる(古い結果で上書きしない) */
  const reqIdRef = useRef(0)
  /** ?autoplay=1(トップの案内から来た人)で、自動の再生を 1 回だけにする */
  const autoplayedRef = useRef(false)
  const [searchParams, setSearchParams] = useSearchParams()
  const shouldAutoplay = searchParams.get('autoplay') === '1'

  const total = result ? bubbleCount(result.rounds) : 0
  const playing = result !== null && visible < total

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => setVisible((v) => v + 1), stepMs)
    return () => window.clearTimeout(timer)
  }, [playing, visible, stepMs])

  useEffect(() => {
    if (!result || visible === 0) return
    endRef.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [result, visible])

  const setField = (field: Field) => (value: number | string) => setValues((v) => ({ ...v, [field]: value }))

  const run = async (input: NegotiationPreviewInput) => {
    const reqId = ++reqIdRef.current
    setErrors({})
    setFailure(null)
    setResult(null)
    setVisible(0)
    setRunning(true)
    try {
      const res = await previewNegotiation(input)
      if (reqId !== reqIdRef.current) return
      setTried(input)
      setResult(res)
      setVisible(prefersReducedMotion() ? bubbleCount(res.rounds) : Math.min(1, bubbleCount(res.rounds)))
    } catch (error) {
      if (reqId !== reqIdRef.current) return
      setFailure(errorMessage(error))
    } finally {
      if (reqId === reqIdRef.current) setRunning(false)
    }
  }

  // トップの案内から ?autoplay=1 で来たら、見本の「合意する例」を 1 回だけ自動で流す。
  // URL からは消しておく(再読み込み・戻るで、もう一度流れないように)
  useEffect(() => {
    if (!shouldAutoplay || autoplayedRef.current) return
    autoplayedRef.current = true
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('autoplay')
        return next
      },
      { replace: true },
    )
    void run(SAMPLES[0].values)
    // run は描画ごとに作り直されるが、ここで流すのは最初の 1 回だけなので依存に入れない
  }, [shouldAutoplay, setSearchParams])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const { input, errors: found } = validate(values)
    if (!input) {
      // 前の結果を残すと、いま入れた(間違った)数字の結果に見えるので消す。通信中の応答も捨てる
      reqIdRef.current++
      setRunning(false)
      setErrors(found)
      setFailure(null)
      setResult(null)
      setVisible(0)
      return
    }
    void run(input)
  }

  const trySample = (sample: NegotiationPreviewInput) => {
    setValues(sample)
    void run(sample)
  }

  const agreed = result?.outcome === 'agreed' ? result.agreed_price : null

  const yenInput = (field: Field, description: string) => (
    <NumberInput
      label={`${LABELS[field]}(円)`}
      description={description}
      value={values[field]}
      onChange={setField(field)}
      error={errors[field]}
      min={1}
      max={MAX_YEN}
      allowDecimal={false}
      allowNegative={false}
      thousandSeparator=","
      prefix="¥"
      inputMode="numeric"
      required
    />
  )

  return (
    <Stack gap="xl" maw={720} mx="auto">
      <Stack gap="xs">
        <Title order={1} size="h2">
          AI 交渉の試し台
        </Title>
        <Text c="dimmed" lh={1.7}>
          出品価格・売り手の最低価格・買い手の上限を入力して「試す」を押すと、本番と同じ規則で 2 つの AI が交渉します。
          ログインなしで、何度でも試せます。
        </Text>
      </Stack>

      <Paper withBorder p="lg" component="section" aria-label="条件を入力する">
        <form onSubmit={submit} noValidate>
          <Stack gap="md">
            <Text size="sm" lh={1.7}>
              本番では、売り手の最低価格は、買い手に表示されません。買い手の上限も、合意しても不成立でも、出品者に表示されません(合意額が、上限と同じ金額になることはあります)。ここでは、売り手と買い手それぞれの条件を決めて試せます。
            </Text>
            <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
              {yenInput('list_price', '商品ページに出る金額')}
              {yenInput('min_price', 'これより安くは売らない')}
              {yenInput('max_price', 'これより高くは買わない')}
            </SimpleGrid>

            <Stack gap={6}>
              <Text size="xs" c="dimmed">
                見本の数字で試す
              </Text>
              <Group gap="xs">
                {SAMPLES.map((sample) => (
                  <Button
                    key={sample.label}
                    variant="default"
                    size="sm"
                    disabled={running}
                    onClick={() => trySample(sample.values)}
                  >
                    {sample.label}
                  </Button>
                ))}
              </Group>
            </Stack>

            {failure && (
              <Alert color="red" variant="light" role="alert" title="交渉を試せませんでした">
                {failure}
              </Alert>
            )}

            <Group justify="flex-end">
              <Button type="submit" loading={running} leftSection={<IconSparkles size={16} aria-hidden />}>
                試す
              </Button>
            </Group>
            <Text size="xs" c="dimmed">
              入力した数字は保存されません。本物の商品の最低価格は使いません。
            </Text>
          </Stack>
        </form>
      </Paper>

      {running && (
        <Stack gap="sm" role="status" aria-label="2 つの AI が交渉しています">
          <Skeleton height={64} width="70%" radius="md" style={{ alignSelf: 'flex-end' }} />
          <Skeleton height={64} width="70%" radius="md" />
        </Stack>
      )}

      {result && tried && (
        <Stack gap="md" component="section" aria-label="交渉の結果">
          <Text size="xs" c="dimmed" className="price">
            試した条件:出品価格 {formatPrice(tried.list_price)}・最低価格 {formatPrice(tried.min_price)}・上限{' '}
            {formatPrice(tried.max_price)}
          </Text>

          {/* 歩み寄りメーター: 吹き出しと同じ速さで、2 つの提示額が 1 本の線の上で近づく(やりとりの log の外に置く) */}
          <NegotiationMeter
            rounds={result.rounds}
            listPrice={result.list_price}
            visibleCount={visible}
            outcome={result.outcome}
            agreedPrice={result.agreed_price}
            labels={{ buyer: '買い手側', seller: '売り手側' }}
          />

          <NegotiationTranscript rounds={result.rounds} viewer="buyer" names={NAMES} visibleCount={visible} />

          {playing && (
            <Group justify="center">
              <Button variant="subtle" color="gray" size="xs" onClick={() => setVisible(total)}>
                すべて表示
              </Button>
            </Group>
          )}

          {!playing && agreed !== null && (
            <div className="ng-deal nego-bubble nego-deal-climax" role="status">
              <Group gap="sm" align="center">
                <Badge size="lg" variant="light">
                  合意
                </Badge>
                <Text className="price ng-deal__amt" component="span">
                  {formatPrice(agreed)}
                </Text>
              </Group>
              {/* 画面で数字を見比べた結果だけを書く(規則を信じて決め打ちの文にしない) */}
              {tried.min_price <= agreed && agreed <= tried.max_price && (
                <Text size="sm" mt={6} className="price">
                  最低価格 {formatPrice(tried.min_price)} 以上・上限 {formatPrice(tried.max_price)} 以下の金額です。
                </Text>
              )}
            </div>
          )}

          {!playing && result.outcome === 'no_deal' && (
            <div className="ng-nodeal nego-bubble" role="status">
              <Group gap="sm" align="center">
                <Badge size="lg" color="gray" variant="light">
                  不成立
                </Badge>
                <Text fw={600}>金額が合いませんでした</Text>
              </Group>
              {/* 試し台では、両方の数字を入れた本人が見ているので、どれだけ届かなかったかを出す(本番の交渉では、相手の限度額に関わるので出さない) */}
              {tried.max_price < tried.min_price ? (
                <Text size="sm" mt={6} className="price">
                  {result.rounds.length} 往復しても折り合いませんでした。買い手の上限 {formatPrice(tried.max_price)} が、売り手の最低価格{' '}
                  {formatPrice(tried.min_price)} に {formatPrice(tried.min_price - tried.max_price)} 届きませんでした。
                </Text>
              ) : (
                <Text size="sm" mt={6}>
                  {result.rounds.length} 往復しても折り合いませんでした。
                </Text>
              )}
              <Text size="xs" c="dimmed" mt={4}>
                実際の交渉では、相手の限度額に関わる金額は表示しません。
              </Text>
            </div>
          )}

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
              {/* 試し台は Gemini を呼ばない(サーバーの source もいつも fallback)。「未接続」ではないので、そのまま書く */}
              <Badge variant="light" color="gray">
                定型文(試し台では Gemini を使いません)
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" mt={4}>
              本物の Gemini のせりふは、ログイン後に商品ページの「AI に交渉を任せる」から試せます。
            </Text>
            <NegotiationAiInputs inputs={result.ai_inputs} preview />
          </div>
          <div ref={endRef} />
        </Stack>
      )}
    </Stack>
  )
}
