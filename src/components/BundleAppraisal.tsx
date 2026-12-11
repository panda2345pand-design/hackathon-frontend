import { Alert, Button, Checkbox, Group, Loader, Modal, Stack, Text } from '@mantine/core'
import { IconAlertTriangle } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { aiAppraisePhoto, aiBundlePrice, type AppraisedItem, type AppraisePhotoResponse, type BundlePrice } from '../api/assist'
import { bundleDescription, bundleTitle, mostCommonCategory, worstCondition } from '../lib/bundleDraft'
import { errorMessage } from '../lib/errors'
import { formatPrice } from '../lib/format'
import { categoryLabel, conditionLabel } from '../lib/labels'
import '../styles/assist.css'
import type { UploadedImage } from '../types'
import { AiSourceBadge } from './AiSourceBadge'

/** 出品フォームに入れる内容。null の項目は変えない。最低価格は持たない(出品者が自分で入れる) */
export interface AppraisalDraft {
  title: string
  description: string | null
  category: string | null
  condition: string | null
  brand: string
  price: number | null
}

interface BundleAppraisalProps {
  opened: boolean
  onClose: () => void
  photo: UploadedImage
  /** GET /categories の conditions(右ほど悪い) */
  conditions: string[]
  /** 「セットで出品フォームに入れる」 */
  onApplyBundle: (draft: AppraisalDraft) => void
  /** 「この品だけ入れる」 */
  onApplyItem: (draft: AppraisalDraft) => void
}

const NEED_TWO = '2点以上選ぶとセット価格を出します'
const NO_ESTIMATE = '目安が出ない品があるため、セット価格は出せません。価格はご自分で決めてください'

const estimateOf = (item: AppraisedItem) => (item.estimate.available ? item.estimate.predicted_price : null)

/** 写真に番号の枠を重ねる。box は [ymin, xmin, ymax, xmax](0〜1000) */
function PhotoBoxes({ url, items, checked }: { url: string; items: AppraisedItem[]; checked: Set<number> }) {
  const boxed = items.filter((item) => item.box !== null)
  return (
    <div className="assist-photo-wrap">
      <div className="assist-photo">
        <img src={url} alt="査定した写真" />
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true" data-testid="appraisal-boxes">
          {boxed.map((item) => {
            const [ymin, xmin, ymax, xmax] = item.box!
            return (
              <rect
                key={item.index}
                x={xmin}
                y={ymin}
                width={xmax - xmin}
                height={ymax - ymin}
                fill="none"
                stroke="#02765D"
                strokeWidth={3}
                vectorEffect="non-scaling-stroke"
                opacity={checked.has(item.index) ? 1 : 0.3}
              />
            )
          })}
        </svg>
        {/* 番号の札は文字がゆがまないよう、SVG ではなく位置だけ合わせた HTML で出す */}
        {boxed.map((item) => (
          <span
            key={item.index}
            className="assist-number"
            aria-hidden="true"
            style={{
              position: 'absolute',
              top: `${item.box![0] / 10}%`,
              left: `${item.box![1] / 10}%`,
              lineHeight: 1,
              opacity: checked.has(item.index) ? 1 : 0.4,
            }}
          >
            {item.index}
          </span>
        ))}
      </div>
    </div>
  )
}

function BundleSummary({ bundle }: { bundle: BundlePrice }) {
  return (
    <Stack gap={4}>
      {bundle.price !== null && bundle.discount !== null ? (
        <Text size="sm" fw={600}>
          単品の目安の合計 {formatPrice(bundle.sum)} → セット価格 {formatPrice(bundle.price)}({bundle.count} 点・
          {Math.round(bundle.discount_rate * 100)}% 引き・差額 {formatPrice(bundle.discount)})
        </Text>
      ) : (
        <Text size="sm" fw={600}>
          単品の目安の合計 {formatPrice(bundle.sum)}(合計が小さいため、セット価格は出していません)
        </Text>
      )}
      <Text size="xs" c="dimmed">
        {bundle.rule_text}
      </Text>
      {bundle.mixed_note && (
        <Alert color="yellow" variant="light" p="xs" icon={<IconAlertTriangle size={16} aria-hidden />}>
          <Text size="xs">{bundle.mixed_note}</Text>
        </Alert>
      )}
    </Stack>
  )
}

function AppraisalBody({ onClose, photo, conditions, onApplyBundle, onApplyItem }: Omit<BundleAppraisalProps, 'opened'>) {
  const [result, setResult] = useState<AppraisePhotoResponse | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  // 「もう一度試す」で増やして、読み取りをやり直す
  const [attempt, setAttempt] = useState(0)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [bundle, setBundle] = useState<BundlePrice | null>(null)
  const [bundleMessage, setBundleMessage] = useState<string | null>(null)
  const [bundleLoading, setBundleLoading] = useState(false)
  // チェックを続けて変えたとき、古い返事で表示を上書きしないための番号
  const requestId = useRef(0)

  useEffect(() => {
    let alive = true
    aiAppraisePhoto(photo.id)
      .then((res) => {
        if (!alive) return
        setResult(res)
        setChecked(new Set(res.items.map((item) => item.index)))
        setBundle(res.bundle)
        setBundleMessage(res.bundle_note)
      })
      .catch((error: unknown) => {
        if (alive) setFailed(errorMessage(error))
      })
    return () => {
      alive = false
    }
  }, [photo.id, attempt])

  const selected = (result?.items ?? []).filter((item) => checked.has(item.index))

  const toggle = async (index: number) => {
    if (!result) return
    const next = new Set(checked)
    if (next.has(index)) next.delete(index)
    else next.add(index)
    setChecked(next)

    const id = ++requestId.current
    const items = result.items.filter((item) => next.has(item.index))
    setBundle(null)
    if (items.length <= 1) {
      setBundleMessage(NEED_TWO)
      setBundleLoading(false)
      return
    }
    const prices = items.map(estimateOf)
    if (prices.some((price) => price === null)) {
      setBundleMessage(NO_ESTIMATE)
      setBundleLoading(false)
      return
    }
    setBundleMessage(null)
    setBundleLoading(true)
    try {
      const res = await aiBundlePrice(prices as number[])
      if (id === requestId.current) setBundle(res)
    } catch (error) {
      if (id === requestId.current) setBundleMessage(`セット価格を出せませんでした(${errorMessage(error)})`)
    } finally {
      if (id === requestId.current) setBundleLoading(false)
    }
  }

  const applyBundle = () => {
    onApplyBundle({
      title: bundleTitle(selected),
      description: bundleDescription(selected, conditionLabel),
      category: mostCommonCategory(selected),
      condition: worstCondition(selected, conditions),
      brand: '',
      price: bundle?.price ?? null,
    })
  }

  const applyItem = (item: AppraisedItem) => {
    onApplyItem({
      title: item.title,
      description: null,
      category: item.category,
      condition: item.condition,
      brand: item.brand ?? '',
      price: estimateOf(item),
    })
  }

  if (failed) {
    return (
      <Stack gap="md">
        <Alert color="red" variant="light" role="alert" title="写真を査定できませんでした">
          {failed}
        </Alert>
        <Group justify="flex-end" gap="xs">
          <Button variant="default" onClick={onClose}>
            閉じる
          </Button>
          <Button
            onClick={() => {
              setFailed(null)
              setAttempt((n) => n + 1)
            }}
          >
            もう一度試す
          </Button>
        </Group>
      </Stack>
    )
  }

  if (!result) {
    return (
      <Group gap="sm" py="lg" justify="center" role="status">
        <Loader size="sm" />
        <Text size="sm" c="dimmed">
          写真に写った品を探しています(最大 15 秒ほど)
        </Text>
      </Group>
    )
  }

  if (!result.available) {
    // no_items は Gemini が答えたうえで品が無かった場合なので、「AI 未接続」とは言わない
    const noItems = result.reason === 'no_items'
    return (
      <Stack gap="md">
        {noItems ? (
          <Stack gap={4}>
            <Text size="sm">写真から、出品できそうな品を見つけられませんでした。1品ずつ入力してください</Text>
            {result.excluded_count > 0 && (
              <Text size="sm" c="dimmed">
                出品できない品の可能性があるものを {result.excluded_count} 点外しました
              </Text>
            )}
          </Stack>
        ) : (
          <>
            <Group gap="xs">
              <AiSourceBadge source="fallback" />
            </Group>
            <Text size="sm">
              {result.reason === 'no_answer'
                ? '写真を時間内に読み取れませんでした。1品ずつ入力してください'
                : '写真から品を読み取れませんでした(AI 未接続)。1品ずつ入力してください'}
            </Text>
          </>
        )}
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            閉じる
          </Button>
        </Group>
      </Stack>
    )
  }

  return (
    <Stack gap="md">
      <Group gap="xs">
        <AiSourceBadge source={result.source} />
        <Text size="xs" c="dimmed">
          品の名前・カテゴリ・状態は AI が写真から読み取りました。目安額は価格予測モデル、セット価格は決まった規則で出しています
        </Text>
      </Group>

      <PhotoBoxes url={photo.url} items={result.items} checked={checked} />

      {result.excluded_count > 0 && (
        <Text size="sm" c="dimmed">
          出品できない品の可能性があるものを {result.excluded_count} 点外しました
        </Text>
      )}

      <Stack gap={6} role="group" aria-label="写真に写った品">
        {result.items.map((item) => {
          const price = estimateOf(item)
          const meta = [categoryLabel(item.category), conditionLabel(item.condition)].filter(Boolean).join('・')
          return (
            <div key={item.index} className="assist-item" data-off={!checked.has(item.index)}>
              <Group gap="sm" wrap="nowrap" align="flex-start">
                <Checkbox
                  mt={2}
                  checked={checked.has(item.index)}
                  onChange={() => void toggle(item.index)}
                  aria-label={`${item.index}. ${item.title}をセットに入れる`}
                />
                <span className="assist-number" aria-hidden="true">
                  {item.index}
                </span>
                <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                  <Text size="sm" fw={600}>
                    {item.title}
                  </Text>
                  {meta && (
                    <Text size="xs" c="dimmed">
                      {meta}
                    </Text>
                  )}
                  <Text size="sm">
                    {price !== null
                      ? `目安 ${formatPrice(price)}(よくある幅 ${formatPrice(item.estimate.low)}〜${formatPrice(item.estimate.high)})`
                      : '目安なし'}
                  </Text>
                  <Group>
                    <Button variant="light" size="compact-xs" onClick={() => applyItem(item)}>
                      この品だけ入れる
                    </Button>
                  </Group>
                </Stack>
              </Group>
            </div>
          )
        })}
      </Stack>

      <Text size="xs" c="dimmed">
        {result.data_note}
      </Text>

      <div aria-live="polite">
        {bundleLoading ? (
          <Group gap="xs">
            <Loader size="xs" />
            <Text size="sm" c="dimmed">
              セット価格を計算しています
            </Text>
          </Group>
        ) : bundle ? (
          <BundleSummary bundle={bundle} />
        ) : (
          bundleMessage && (
            <Text size="sm" c="dimmed">
              {bundleMessage}
            </Text>
          )
        )}
      </div>

      <Group justify="flex-end" gap="xs">
        <Button variant="default" onClick={onClose}>
          閉じる
        </Button>
        <Button onClick={applyBundle} disabled={selected.length < 2 || bundleLoading}>
          セットで出品フォームに入れる
        </Button>
      </Group>
    </Stack>
  )
}

/** 写真 1 枚に写った品をまとめて査定する。品は AI が見つけ、値段は予測モデル、セット価格は backend の規則が決める */
export function BundleAppraisal({ opened, onClose, ...rest }: BundleAppraisalProps) {
  // 一度開いた写真の結果は残す(閉じて開き直しても Gemini を呼び直さない)。写真が変われば読み直す。
  // 外側を押す・Esc では閉じない
  const [startedFor, setStartedFor] = useState<string | null>(null)
  if (opened && startedFor !== rest.photo.id) setStartedFor(rest.photo.id)
  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title="写真 1 枚でまとめて査定"
      size="lg"
      keepMounted
      keepMountedMode="display-none"
      // 開く動きを無くす。display: none のまま Mantine がフォーカスの行き先を探して見つけられず、
      // キーボードの位置が窓の後ろに残るのを防ぐ
      transitionProps={{ duration: 0 }}
      closeOnClickOutside={false}
      closeOnEscape={false}
      closeButtonProps={{ 'aria-label': '閉じる' }}
    >
      {startedFor === rest.photo.id && <AppraisalBody key={rest.photo.id} onClose={onClose} {...rest} />}
    </Modal>
  )
}
