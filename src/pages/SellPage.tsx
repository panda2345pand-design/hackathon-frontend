import {
  Alert,
  Button,
  Group,
  NativeSelect,
  NumberInput,
  Paper,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core'
import { useForm } from '@mantine/form'
import { IconBan, IconLock, IconMessageCircleQuestion, IconPackages, IconSparkles } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, aiDescribe, aiDescribeImage, aiPrice, createItem, getCategories } from '../api'
import { bundleAppraisalEnabled } from '../api/assist'
import { AiSourceBadge } from '../components/AiSourceBadge'
import { BundleAppraisal, type AppraisalDraft } from '../components/BundleAppraisal'
import { ImagePicker } from '../components/ImagePicker'
import { StoryInterview } from '../components/StoryInterview'
import { PriceEstimatePanel } from '../components/PriceEstimatePanel'
import { notifyError, notifySuccess } from '../lib/errors'
import { floorOptions } from '../lib/floorOptions'
import { formatPrice, parseYen } from '../lib/format'
import { categoryLabel, conditionLabel } from '../lib/labels'
import { useApi } from '../lib/useApi'
import type { AiSource, PriceEstimate, UploadedImage } from '../types'

interface SellFormValues {
  title: string
  category: string
  condition: string
  brand: string
  price: number | string
  /** AI 交渉の最低価格(任意)。空なら AI 交渉なし */
  min_price: number | string
  description: string
}

/** 写真から AI が読み取れる項目(API の項目名と、画面での呼び名) */
const PHOTO_FIELDS = [
  ['title', '商品名'],
  ['category', 'カテゴリ'],
  ['condition', '状態'],
  ['brand', 'ブランド'],
  ['description', '商品の説明'],
] as const
type PhotoField = (typeof PHOTO_FIELDS)[number][0]
type PhotoValues = Record<PhotoField, string>

const PHOTO_LABEL = Object.fromEntries(PHOTO_FIELDS) as Record<PhotoField, string>

/** 「写真から入力する」の結果。何を入れて、何をそのままにしたかを画面に出すために覚えておく */
interface PhotoFill {
  source: AiSource
  /** 空だったので入れた項目 */
  filled: PhotoField[]
  /** すでに入力があったので、入れずに取ってある AI の案(「上書きする」で使う) */
  pending: Partial<PhotoValues>
  /** 入れる前の値(「元に戻す」で使う) */
  before: PhotoValues
}

/** 写真の査定から入れる項目(最低価格は入れない。出品者が自分で入れる) */
type AppraisalValues = Pick<SellFormValues, 'title' | 'description' | 'category' | 'condition' | 'brand' | 'price'>

/** AI に渡すのに必要な項目(商品名・カテゴリ・状態) */
const AI_FIELDS = ['title', 'category', 'condition'] as const

const required = (label: string) => (value: string) => (value.trim() ? null : `${label}を入力してください`)

export function SellPage() {
  const navigate = useNavigate()
  const options = useApi(getCategories)

  const form = useForm<SellFormValues>({
    initialValues: {
      title: '',
      category: '',
      condition: '',
      brand: '',
      price: '',
      min_price: '',
      description: '',
    },
    validate: {
      title: required('商品名'),
      category: (value) => (value ? null : 'カテゴリを選んでください'),
      condition: (value) => (value ? null : '状態を選んでください'),
      price: (value) => (parseYen(value) === null ? '価格を 1 円以上の整数で入力してください' : null),
      min_price: (value, values) => {
        // 空のままなら AI 交渉なし(任意の項目)
        if (value === '') return null
        const minPrice = parseYen(value)
        if (minPrice === null) return '最低価格を 1 円以上の整数で入力してください'
        const price = parseYen(values.price)
        return price !== null && minPrice > price ? '最低価格は、価格以下にしてください' : null
      },
      description: required('商品の説明'),
    },
  })

  const [describing, setDescribing] = useState(false)
  const [describeSource, setDescribeSource] = useState<AiSource | null>(null)
  const [previousDescription, setPreviousDescription] = useState<string | null>(null)
  const [interviewOpen, setInterviewOpen] = useState(false)
  /** インタビューの文を入れる前の説明と、入れたかたまり(「インタビューの文を外す」で使う) */
  const [beforeStory, setBeforeStory] = useState<{ description: string; sections: string[] } | null>(null)
  const [pricing, setPricing] = useState(false)
  const [estimate, setEstimate] = useState<PriceEstimate | null>(null)
  const [photo, setPhoto] = useState<UploadedImage | null>(null)
  const [readingPhoto, setReadingPhoto] = useState(false)
  const [photoFill, setPhotoFill] = useState<PhotoFill | null>(null)
  const [appraisalOpen, setAppraisalOpen] = useState(false)
  /** 写真の査定から入れる前の値(「査定の内容を外す」で使う) */
  const [beforeAppraisal, setBeforeAppraisal] = useState<AppraisalValues | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [prohibited, setProhibited] = useState<string | null>(null)
  const prohibitedRef = useRef<HTMLDivElement>(null)
  const priceRef = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  /** 今の写真の id。読み取りの結果が返ったときに、まだ同じ写真かを確かめる */
  const currentPhotoId = useRef<string | null>(null)
  const priceSeq = useRef(0)

  // 出品禁止の理由が出たら、見える位置まで動かして読み上げ位置も合わせる
  useEffect(() => {
    if (!prohibited) return
    prohibitedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    prohibitedRef.current?.focus({ preventScroll: true })
  }, [prohibited])

  /** AI を呼ぶ前に、商品名・カテゴリ・状態が入っているかを確かめる */
  const aiInput = () => {
    const invalid = AI_FIELDS.map((field) => form.validateField(field).hasError).some(Boolean)
    if (invalid) return null
    const { title, category, condition, brand } = form.getValues()
    return { title: title.trim(), category, condition, brand: brand.trim() || undefined }
  }

  const describe = async () => {
    const input = aiInput()
    if (!input) return
    setDescribing(true)
    try {
      const res = await aiDescribe(input)
      const current = form.getValues().description
      setPreviousDescription(current.trim() ? current : null)
      form.setFieldValue('description', res.description)
      form.clearFieldError('description')
      setDescribeSource(res.source)
    } catch (error) {
      notifyError(error, '説明文を作れませんでした')
    } finally {
      setDescribing(false)
    }
  }

  const undoDescribe = () => {
    if (previousDescription === null) return
    form.setFieldValue('description', previousDescription)
    setPreviousDescription(null)
    setDescribeSource(null)
  }

  /** AI インタビューを開く。商品名だけは要る(カテゴリ・状態は任意) */
  const openInterview = () => {
    if (form.validateField('title').hasError) {
      // スマホでは商品名の欄が画面の外にあるので、エラーが見える位置まで動かす
      titleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      titleRef.current?.focus({ preventScroll: true })
      return
    }
    setInterviewOpen(true)
  }

  /** 出品者が「説明文に入れる」を押したときだけ、説明を書きかえる */
  const applyStory = (next: string, section: string) => {
    const current = form.getValues().description
    setBeforeStory((prev) => ({ description: prev?.description ?? current, sections: [...(prev?.sections ?? []), section] }))
    form.setFieldValue('description', next)
    form.clearFieldError('description')
    setInterviewOpen(false)
  }

  /** 入れた【出品者に聞きました】のかたまりだけを外す(あとで手で書き足した分は残す) */
  const undoStory = () => {
    if (beforeStory === null) return
    let description = form.getValues().description
    for (const section of beforeStory.sections) {
      const at = description.lastIndexOf(section)
      if (at < 0) {
        // かたまりを手で書きかえていたら、入れる前の説明に戻す
        description = beforeStory.description
        break
      }
      const start = description.slice(0, at).endsWith('\n\n') ? at - 2 : at
      description = description.slice(0, start) + description.slice(at + section.length)
    }
    form.setFieldValue('description', description)
    setBeforeStory(null)
    // もう片方の「元に戻す」の控えは古くなるので捨てる
    setBeforeAppraisal(null)
  }

  /** scroll: 画面の上のほう(写真の欄)から呼んだとき、結果が見える位置まで動かす */
  const askPrice = async ({ scroll = false } = {}) => {
    const input = aiInput()
    if (!input) return
    setPricing(true)
    if (scroll) priceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    const seq = ++priceSeq.current
    try {
      const res = await aiPrice(input)
      // 続けて聞いたときは、最後に聞いた分だけを出す(遅れて返った古い目安で上書きしない)
      if (seq === priceSeq.current) setEstimate(res)
    } catch (error) {
      notifyError(error, '価格の目安を取得できませんでした')
    } finally {
      setPricing(false)
    }
  }

  const photoValues = (): PhotoValues => {
    const { title, category, condition, brand, description } = form.getValues()
    return { title, category, condition, brand, description }
  }

  /** 写真を AI に見せて、空いている項目だけを埋める。すでに入力がある項目は、聞かずに書きかえない。
   * thenPrice:写真を撮った直後に自動で呼んだとき。商品名・カテゴリ・状態がそろえば、続けて価格の目安も出す */
  const readPhoto = async (target: UploadedImage | null = photo, { thenPrice = false } = {}) => {
    if (!target) return
    setReadingPhoto(true)
    let ready = false
    try {
      const res = await aiDescribeImage(target.id)
      // 待つ間に写真を変えた・外したら、古い写真の結果は使わない(新しい写真の結果と混ざらないように)
      if (currentPhotoId.current !== target.id) return
      const before = photoValues()
      const filled: PhotoField[] = []
      const pending: Partial<PhotoValues> = {}
      for (const [field] of PHOTO_FIELDS) {
        const suggestion = res[field]?.trim()
        if (!suggestion) continue
        // カテゴリと状態は、選択肢にある値だけを使う(無い値を入れると選択欄が空に見えるため)
        if (field === 'category' && !options.data?.categories.includes(suggestion)) continue
        if (field === 'condition' && !options.data?.conditions.includes(suggestion)) continue
        if (!before[field].trim()) {
          form.setFieldValue(field, suggestion)
          form.clearFieldError(field)
          filled.push(field)
        } else if (before[field].trim() !== suggestion) {
          pending[field] = suggestion
        }
      }
      setPhotoFill({ source: res.source, filled, pending, before })
      const now = form.getValues()
      ready = res.source === 'gemini' && AI_FIELDS.every((field) => now[field].trim() !== '')
    } catch (error) {
      if (currentPhotoId.current === target.id) notifyError(error, '写真を読み取れませんでした')
    } finally {
      if (currentPhotoId.current === target.id) setReadingPhoto(false)
    }
    if (thenPrice && ready && currentPhotoId.current === target.id) await askPrice()
  }

  /** そのままにしていた項目も、AI の案で書きかえる */
  const overwriteFromPhoto = () => {
    if (!photoFill) return
    const fields = PHOTO_FIELDS.map(([field]) => field).filter((field) => photoFill.pending[field] !== undefined)
    for (const field of fields) {
      form.setFieldValue(field, photoFill.pending[field] ?? '')
      form.clearFieldError(field)
    }
    setPhotoFill({ ...photoFill, filled: [...photoFill.filled, ...fields], pending: {} })
  }

  const undoPhotoFill = () => {
    if (!photoFill) return
    for (const [field] of PHOTO_FIELDS) form.setFieldValue(field, photoFill.before[field])
    setPhotoFill(null)
  }

  /** 写真の査定の結果をフォームに入れる。null の項目は変えない。最低価格の欄は触らない */
  const applyAppraisal = (draft: AppraisalDraft, isBundle: boolean) => {
    const { title, description, category, condition, brand, price } = form.getValues()
    // 続けて入れても、最初に入れる前の値に戻せるようにする
    setBeforeAppraisal((prev) => prev ?? { title, description, category, condition, brand, price })
    const set = (field: keyof AppraisalValues, value: string | number) => {
      form.setFieldValue(field, value)
      form.clearFieldError(field)
    }
    set('title', draft.title)
    if (draft.description !== null) set('description', draft.description)
    if (draft.category && options.data?.categories.includes(draft.category)) set('category', draft.category)
    if (draft.condition && options.data?.conditions.includes(draft.condition)) set('condition', draft.condition)
    set('brand', draft.brand)
    if (draft.price !== null) set('price', draft.price)
    setAppraisalOpen(false)
    if (isBundle) {
      notifySuccess(
        draft.price !== null
          ? '価格は規則で出した案です。自由に直せます'
          : 'セット価格は出ていません。価格はご自分で決めてください',
        'セットの内容を入れました',
      )
    }
  }

  const undoAppraisal = () => {
    if (!beforeAppraisal) return
    for (const [field, value] of Object.entries(beforeAppraisal)) form.setFieldValue(field, value)
    setBeforeAppraisal(null)
    // もう片方の「元に戻す」の控えは古くなるので捨てる
    setBeforeStory(null)
  }

  const changePhoto = (next: UploadedImage | null) => {
    currentPhotoId.current = next?.id ?? null
    setReadingPhoto(false)
    setPhoto(next)
    // 別の写真になったら、前の写真の読み取り結果の表示は消す(入力した内容は残す)
    setPhotoFill(null)
    // 写真を撮る(選ぶ)だけで、AI が空いている欄を埋め、価格の目安まで出す。入っている欄は書きかえない(直す欄はそのまま残す)
    if (next) void readPhoto(next, { thenPrice: true })
  }

  const submit = async (values: SellFormValues) => {
    const price = parseYen(values.price)
    if (price === null) return
    setSubmitting(true)
    setProhibited(null)
    try {
      const created = await createItem({
        title: values.title.trim(),
        description: values.description.trim(),
        category: values.category,
        condition: values.condition,
        price,
        brand: values.brand.trim() || undefined,
        image_url: photo?.url,
        // 空なら送らない(= AI 交渉なし)
        min_price: parseYen(values.min_price) ?? undefined,
      })
      notifySuccess('商品を出品しました', '出品完了')
      navigate(`/items/${created.id}`)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'prohibited') {
        // 出品禁止: 理由を大きく出し、入力内容はそのまま残す
        setProhibited(error.message)
      } else if (error instanceof ApiError && error.code === 'invalid_min_price') {
        form.setFieldError('min_price', error.message)
      } else {
        notifyError(error, '出品できませんでした')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const predicted = estimate?.available ? estimate.predicted_price : null
  // 最低価格の候補(低め/ふつう/高め)。どれも価格以下(最低価格は価格以下という決まりのため)
  const typedPrice = parseYen(form.values.price)
  const floorCandidates = floorOptions(estimate, typedPrice)
  const typedMinPrice = parseYen(form.values.min_price)
  // 写真から入れたあと、そのまま価格の目安へ進めるか(AI に渡す 3 項目がそろっているか)
  const readyForPrice = AI_FIELDS.every((field) => form.values[field].trim() !== '')
  const pendingLabels = photoFill
    ? PHOTO_FIELDS.filter(([field]) => photoFill.pending[field] !== undefined).map(([, label]) => label)
    : []
  // value は API に送る英語のまま、見える文字(label)だけ日本語にする
  const selectData = (placeholder: string, values: string[] | undefined, toLabel: (value: string) => string) => [
    { value: '', label: placeholder, disabled: true },
    ...(values ?? []).map((v) => ({ value: v, label: toLabel(v) })),
  ]

  return (
    <Stack gap="lg" maw={720} mx="auto">
      <div>
        <Title order={1} size="h2">
          出品する
        </Title>
        <Text size="sm" c="dimmed" mt={4}>
          写真を撮るだけで、AI が商品名・カテゴリ・状態・説明と価格の目安を入れます。内容を確かめて、直してから出品してください。
        </Text>
      </div>

      {prohibited && (
        <Alert
          ref={prohibitedRef}
          tabIndex={-1}
          color="red"
          variant="filled"
          role="alert"
          icon={<IconBan size={22} aria-hidden />}
          title="この商品は出品できません"
          withCloseButton
          closeButtonLabel="閉じる"
          onClose={() => setProhibited(null)}
        >
          <Text size="md" fw={600} c="white">
            {prohibited}
          </Text>
          <Text size="sm" c="white" mt={4}>
            入力した内容はそのまま残っています。内容を直すと、もう一度出品できます。
          </Text>
        </Alert>
      )}

      {options.error !== null && (
        <Alert color="red" variant="light" role="alert" title="カテゴリを読み込めませんでした">
          <Button variant="white" size="xs" mt={4} onClick={options.reload}>
            もう一度読み込む
          </Button>
        </Alert>
      )}

      <Paper withBorder p={{ base: 'md', sm: 'xl' }}>
        <form onSubmit={form.onSubmit(submit)} noValidate aria-label="出品フォーム">
          <Stack gap="md">
            <div>
              <ImagePicker
                image={photo}
                onChange={changePhoto}
                hero
                label="① 商品の写真を撮る(任意)"
                description="写真がなくても、下の欄に手で入力して出品できます"
              >
                <Button
                  variant="light"
                  size="xs"
                  onClick={() => readPhoto()}
                  loading={readingPhoto}
                  leftSection={<IconSparkles size={14} aria-hidden />}
                >
                  写真からもう一度入力する
                </Button>
                {bundleAppraisalEnabled() && (
                  <Button
                    variant="light"
                    size="xs"
                    onClick={() => setAppraisalOpen(true)}
                    leftSection={<IconPackages size={14} aria-hidden />}
                  >
                    写真 1 枚でまとめて査定
                  </Button>
                )}
              </ImagePicker>
              {photo && bundleAppraisalEnabled() && (
                <BundleAppraisal
                  opened={appraisalOpen}
                  onClose={() => setAppraisalOpen(false)}
                  photo={photo}
                  conditions={options.data?.conditions ?? []}
                  onApplyBundle={(draft) => applyAppraisal(draft, true)}
                  onApplyItem={(draft) => applyAppraisal(draft, false)}
                />
              )}
              {beforeAppraisal && (
                <Group gap="xs" mt="xs">
                  <Text size="sm" c="dimmed">
                    写真の査定から入力しました。実物と違うところは直してください。
                  </Text>
                  <Button variant="subtle" color="gray" size="xs" onClick={undoAppraisal}>
                    査定の内容を外す(元に戻す)
                  </Button>
                </Group>
              )}
              {readingPhoto && (
                <Text size="sm" c="dimmed" mt="xs" role="status">
                  AI が写真から商品名・カテゴリ・状態・説明を入れています…
                </Text>
              )}
              {photoFill && (
                <Alert variant="light" color={photoFill.source === 'gemini' ? undefined : 'gray'} mt="xs" role="status" p="sm">
                  <Stack gap={6}>
                    <Group gap="xs">
                      <AiSourceBadge source={photoFill.source} />
                    </Group>
                    {photoFill.source === 'fallback' ? (
                      <Text size="sm">
                        AI につながっていないため、写真からは入力できませんでした。入力欄は何も変えていません。
                      </Text>
                    ) : photoFill.filled.length > 0 ? (
                      <Text size="sm">
                        写真から「{photoFill.filled.map((field) => PHOTO_LABEL[field]).join('・')}
                        」を入力しました。実物と違うところは直してください。
                      </Text>
                    ) : (
                      pendingLabels.length === 0 && <Text size="sm">写真からは、新しく入力できる内容が見つかりませんでした。</Text>
                    )}
                    {pendingLabels.length > 0 && (
                      <Text size="sm">
                        「{pendingLabels.join('・')}」は、すでに入力があるのでそのままにしています。
                      </Text>
                    )}
                    {(pendingLabels.length > 0 || photoFill.filled.length > 0) && (
                      <Group gap="xs">
                        {pendingLabels.length > 0 && (
                          <Button variant="default" size="xs" onClick={overwriteFromPhoto}>
                            AI の案で上書きする
                          </Button>
                        )}
                        {photoFill.filled.length > 0 && readyForPrice && (
                          <Button
                            size="xs"
                            onClick={() => askPrice({ scroll: true })}
                            loading={pricing}
                            leftSection={<IconSparkles size={14} aria-hidden />}
                          >
                            続けて価格の目安を見る
                          </Button>
                        )}
                        {photoFill.filled.length > 0 && (
                          <Button variant="subtle" color="gray" size="xs" onClick={undoPhotoFill}>
                            入力を元に戻す
                          </Button>
                        )}
                      </Group>
                    )}
                  </Stack>
                </Alert>
              )}
            </div>

            <TextInput
              ref={titleRef}
              label="商品名"
              placeholder="例: ワイヤレスイヤホン ブラック"
              maxLength={80}
              required
              {...form.getInputProps('title')}
            />

            <Group grow align="flex-start" gap="md" preventGrowOverflow={false} wrap="wrap">
              <NativeSelect
                label="カテゴリ"
                required
                disabled={options.loading}
                data={selectData(options.loading ? '読み込み中…' : '選んでください', options.data?.categories, categoryLabel)}
                style={{ minWidth: 200 }}
                {...form.getInputProps('category')}
              />
              <NativeSelect
                label="状態"
                required
                disabled={options.loading}
                data={selectData(options.loading ? '読み込み中…' : '選んでください', options.data?.conditions, conditionLabel)}
                style={{ minWidth: 200 }}
                {...form.getInputProps('condition')}
              />
            </Group>

            <TextInput label="ブランド(任意)" placeholder="例: Sony" maxLength={60} {...form.getInputProps('brand')} />

            <div>
              <Textarea
                label="商品の説明"
                placeholder="色・サイズ・使用期間・傷の有無など"
                autosize
                minRows={5}
                maxRows={14}
                required
                {...form.getInputProps('description')}
              />
              <Group gap="xs" mt="xs">
                <Button
                  variant="light"
                  size="xs"
                  onClick={describe}
                  loading={describing}
                  leftSection={<IconSparkles size={14} aria-hidden />}
                >
                  AI で説明文を書く
                </Button>
                {describeSource && <AiSourceBadge source={describeSource} />}
                {previousDescription !== null && (
                  <Button variant="subtle" color="gray" size="xs" onClick={undoDescribe}>
                    元の文に戻す
                  </Button>
                )}
                <Button
                  variant="light"
                  size="xs"
                  onClick={openInterview}
                  leftSection={<IconMessageCircleQuestion size={14} aria-hidden />}
                >
                  インタビューに答えて説明を深める
                </Button>
                {beforeStory !== null && (
                  <Button variant="subtle" color="gray" size="xs" onClick={undoStory}>
                    インタビューの文を外す(元に戻す)
                  </Button>
                )}
              </Group>
              <StoryInterview
                opened={interviewOpen}
                onClose={() => setInterviewOpen(false)}
                item={{
                  title: form.values.title,
                  category: form.values.category,
                  condition: form.values.condition,
                  brand: form.values.brand,
                }}
                description={form.values.description}
                onApply={applyStory}
              />
            </div>

            <div ref={priceRef} style={{ scrollMarginTop: 80 }}>
              <Group align="flex-end" gap="sm">
                <NumberInput
                  label="価格(円)"
                  placeholder="例: 3000"
                  min={1}
                  allowDecimal={false}
                  allowNegative={false}
                  thousandSeparator=","
                  prefix="¥"
                  inputMode="numeric"
                  required
                  style={{ flex: '1 1 180px', maxWidth: 260 }}
                  {...form.getInputProps('price')}
                />
                <Button
                  variant="light"
                  onClick={() => askPrice()}
                  loading={pricing}
                  leftSection={<IconSparkles size={16} aria-hidden />}
                >
                  AI に価格を聞く
                </Button>
              </Group>
              {(estimate || pricing) && (
                <Stack mt="sm">
                  <PriceEstimatePanel
                    title="AI の価格の目安"
                    estimate={estimate}
                    loading={pricing}
                    action={
                      predicted !== null && (
                        <Button
                          size="sm"
                          onClick={() => {
                            form.setFieldValue('price', predicted)
                            form.clearFieldError('price')
                          }}
                        >
                          この価格を使う
                        </Button>
                      )
                    }
                  />
                </Stack>
              )}
            </div>

            <div>
              <NumberInput
                label="AI 交渉の最低価格(円)"
                description="設定すると、買い手の AI との交渉をあなたの AI が代わりに行います。この金額は買い手には見えません"
                placeholder="空のままなら AI 交渉なし"
                leftSection={<IconLock size={16} aria-hidden />}
                min={1}
                allowDecimal={false}
                allowNegative={false}
                thousandSeparator=","
                prefix="¥"
                inputMode="numeric"
                maw={260}
                {...form.getInputProps('min_price')}
              />
              {predicted !== null && typedPrice === null && (
                <Text size="xs" c="dimmed" mt={6}>
                  価格を入力すると、AI の目安から最低価格の候補を出します。
                </Text>
              )}
              {floorCandidates.length > 0 && (
                <Stack gap={6} mt="sm" role="group" aria-label="最低価格の候補">
                  <Text size="xs" fw={500} c="dimmed">
                    迷ったら、AI の目安をもとにした候補から選べます(選ぶと最低価格に入ります)
                  </Text>
                  {/* 理由の幅が足りないとき(スマホで、まとめた候補の名前が長いとき)は、理由をボタンの下に回す */}
                  {floorCandidates.map((option) => (
                    <Group key={option.strategies.join('-')} gap="sm" wrap="wrap" align="flex-start">
                      <Button
                        size="xs"
                        variant={typedMinPrice === option.amount ? 'filled' : 'default'}
                        aria-pressed={typedMinPrice === option.amount}
                        style={{ flex: '0 0 auto', minWidth: 136 }}
                        onClick={() => {
                          form.setFieldValue('min_price', option.amount)
                          form.clearFieldError('min_price')
                        }}
                      >
                        {option.label} {formatPrice(option.amount)}
                      </Button>
                      <Text size="xs" c="dimmed" lh={1.5} pt={4} style={{ flex: '1 1 160px', minWidth: 0 }}>
                        {option.reason}
                      </Text>
                    </Group>
                  ))}
                  <Text size="xs" c="dimmed">
                    米国のフリマのデータで学習したモデルの予測です。日本の相場を反映しているとは限らず、売れる保証もありません。
                  </Text>
                </Stack>
              )}
            </div>

            <Group justify="flex-end" mt="sm">
              <Button type="submit" size="md" loading={submitting}>
                出品する
              </Button>
            </Group>
          </Stack>
        </form>
      </Paper>
    </Stack>
  )
}
