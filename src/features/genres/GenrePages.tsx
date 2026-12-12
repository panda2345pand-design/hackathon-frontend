import { Anchor, Box, Button, Center, Group, ScrollArea, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { IconArrowLeft, IconClockHour4, IconSearch } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ApiError } from '../../api/client'
import { EmptyState, ErrorState } from '../../components/EmptyState'
import { ItemCard } from '../../components/ItemCard'
import { ItemGridSkeleton } from '../../components/ItemGrid'
import { notifyError } from '../../lib/errors'
import { formatCount } from '../../lib/format'
import { useApi } from '../../lib/useApi'
import { type GenreItem, type LimitedFeature, getFeatureItems, getGenreItems } from './api'
import { GenreArt } from './GenreArt'
import { GENRES, findGenre } from './genreThemes'
import { periodText, reasonText, shownLead } from './period'
import './genres.css'

/** 1 回に読む件数 */
const PAGE = 48
const COLS = { base: 2, sm: 3, md: 4, lg: 5 }

function ReasonGrid({ items }: { items: GenreItem[] }) {
  return (
    <SimpleGrid cols={COLS} spacing={{ base: 'sm', sm: 'md' }} verticalSpacing={{ base: 'md', sm: 'lg' }}>
      {items.map((item) => (
        <div key={item.id} className="genre-cell">
          <ItemCard item={item} />
          <p className="genre-reason">分けた根拠:{reasonText(item.genre_reason)}</p>
        </div>
      ))}
    </SimpleGrid>
  )
}

function BackLink() {
  return (
    <Anchor component={Link} to="/" size="sm" fw={600} c="var(--g-ink)">
      <Group gap={4} component="span">
        <IconArrowLeft size={16} aria-hidden />
        ホームにもどる
      </Group>
    </Anchor>
  )
}

/** ほかのジャンルへそのまま移る札の列(戻らずに次の特集へ) */
function GenreSwitcher({ current }: { current?: string }) {
  return (
    <nav aria-label="ほかの特集">
      <ScrollArea type="auto" offsetScrollbars="x" scrollbarSize={6}>
        <Group gap="xs" wrap="nowrap" pb={4}>
          {GENRES.map((g) => (
            <Link
              key={g.slug}
              to={`/genres/${g.slug}`}
              className="genre-switch"
              aria-current={g.slug === current ? 'page' : undefined}
            >
              {g.name}
            </Link>
          ))}
        </Group>
      </ScrollArea>
    </nav>
  )
}

/** 特集の商品の一覧。最初の 1 ページは親が読み、「もっと見る」で続きを足す(ジャンルが変わったら key で作り直す) */
function ItemsSection({
  state,
  emptyText,
  fetchMore,
}: {
  state: { data: { items: GenreItem[]; total: number } | null; error: unknown; loading: boolean; reload: () => void }
  emptyText: string
  fetchMore: (offset: number) => Promise<{ items: GenreItem[]; total: number }>
}) {
  const [extra, setExtra] = useState<GenreItem[]>([])
  const [loadingMore, setLoadingMore] = useState(false)
  const loadMore = (offset: number) => {
    setLoadingMore(true)
    fetchMore(offset)
      .then((r) => setExtra((prev) => [...prev, ...r.items]))
      .catch(notifyError)
      .finally(() => setLoadingMore(false))
  }
  if (state.loading && !state.data) return <ItemGridSkeleton />
  if (state.error !== null) return <ErrorState error={state.error} onRetry={state.reload} />
  const data = state.data
  if (!data || data.items.length === 0)
    return (
      <EmptyState
        icon={IconSearch}
        title="まだこの特集に合う出品がありません"
        description={emptyText}
        action={
          <Button component={Link} to="/sell">
            出品する
          </Button>
        }
      />
    )
  const items = [...data.items, ...extra]
  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed" className="price" aria-live="polite">
        {formatCount(data.total)} 件中 {formatCount(items.length)} 件を表示
      </Text>
      <ReasonGrid items={items} />
      {items.length < data.total && (
        <Center>
          <Button variant="default" onClick={() => loadMore(items.length)} loading={loadingMore}>
            もっと見る
          </Button>
        </Center>
      )}
    </Stack>
  )
}

export function GenrePage() {
  const { slug } = useParams()
  const genre = findGenre(slug)
  const items = useApi(() => getGenreItems(genre?.slug ?? '', PAGE), genre?.slug ?? '')

  if (!genre)
    return (
      <EmptyState
        title="この特集は見つかりませんでした"
        description="URL をお確かめください。"
        action={
          <Button component={Link} to="/">
            ホームにもどる
          </Button>
        }
      />
    )

  return (
    // key:ジャンルを切り替えたときに、外枠を作り直して入ってくる動きをもう一度流す
    <div className="genre-page" data-genre={genre.slug} key={genre.slug}>
      <Stack className="genre-inner" gap="lg">
        <BackLink />
        <header className="genre-hero">
          <div>
            <span className="genre-kicker">{genre.kicker}</span>
            <Title order={1} mt="sm" size="clamp(28px, 6vw, 44px)" lh={1.2}>
              {genre.name}
            </Title>
            <Text mt="xs" size="lg" c="var(--g-ink)" maw={560}>
              {genre.tagline}
            </Text>
          </div>
          <GenreArt slug={genre.slug} className="genre-hero-art" />
        </header>
        <GenreSwitcher current={genre.slug} />
        <Text size="xs" c="dimmed" className="genre-surface">
          分け方:出品者が書いた商品名・説明に、このジャンルの言葉が出てくる商品を集めています。色やお菓子の名前のように外れやすい言葉は、服・おもちゃなど合うカテゴリの商品のときだけ数えます(AI は使わず、毎回同じ規則で分けます)。1 つの商品が複数の特集に入ることがあります。
        </Text>
        <section aria-label={`${genre.name}の商品`}>
          <ItemsSection
            key={genre.slug}
            state={items}
            emptyText="このジャンルの商品を出品すると、ここに並びます。"
            fetchMore={(offset) => getGenreItems(genre.slug, PAGE, offset)}
          />
        </section>
      </Stack>
    </div>
  )
}

function FeatureBasis({ feature }: { feature: LimitedFeature }) {
  const researched = feature.researched_at ? feature.researched_at.replace('T', ' ').slice(0, 16) : null
  return (
    <Box className="genre-surface">
      <Text size="xs" fw={700}>
        この特集の根拠
      </Text>
      <Text size="xs" c="dimmed" mt={2}>
        {feature.basis}
        {researched && `(調べた日時 ${researched})`}
      </Text>
      {feature.kind === 'trend' && feature.sources.length > 0 && (
        <Text size="xs" c="dimmed" mt={2}>
          説明の文は、AI が下の出典の記事をもとにまとめたものです。
        </Text>
      )}
      {feature.kind === 'trend' && feature.sources.length === 0 && (
        <Text size="xs" c="dimmed" mt={2}>
          この流行は出典(記事の URL)が取れませんでした。そのため、なぜ話題かの説明は出していません。
        </Text>
      )}
      {feature.sources.length > 0 && (
        <Stack gap={2} mt={6}>
          {feature.sources.map((s) => (
            <Anchor key={s.uri} href={s.uri} target="_blank" rel="noopener noreferrer" size="xs">
              出典:{s.title}
            </Anchor>
          ))}
        </Stack>
      )}
      {(feature.queries?.length ?? 0) > 0 && (
        <Group gap={6} mt={6}>
          <Text size="xs" c="dimmed">
            AI が検索した言葉:
          </Text>
          {feature.queries?.map((q) => (
            <Anchor
              key={q}
              href={`https://www.google.com/search?q=${encodeURIComponent(q)}`}
              target="_blank"
              rel="noopener noreferrer"
              size="xs"
            >
              {q}
            </Anchor>
          ))}
        </Group>
      )}
      <Text size="xs" c="dimmed" mt={6}>
        集めた言葉:{feature.words.join('・')}
      </Text>
      {feature.search_entry_html && (
        // Google 検索の根拠づけの決まりで、Gemini が返す「検索の候補」をそのまま出す。
        // 外から来た HTML なので、スクリプトを動かさない枠(sandbox)に入れ、リンクは新しいタブで開く
        <iframe
          title="Google 検索の候補"
          className="search-entry"
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          srcDoc={`<base target="_blank">${feature.search_entry_html}`}
        />
      )}
    </Box>
  )
}

export function FeaturePage() {
  const { id = '' } = useParams()
  const state = useApi(() => getFeatureItems(id, PAGE), id)
  const feature = state.data?.feature

  return (
    <div className="genre-page" data-limited key={id}>
      <Stack className="genre-inner" gap="lg">
        <BackLink />
        {feature ? (
          <header className="genre-hero">
            <div>
              <Group gap="xs">
                <span className="limited-ribbon">
                  <IconClockHour4 size={14} aria-hidden />
                  期間限定
                </span>
                <Text size="sm" fw={700} className="price">
                  {periodText(feature)}
                </Text>
              </Group>
              <Title order={1} mt="sm" size="clamp(26px, 6vw, 40px)" lh={1.25}>
                {feature.title}
              </Title>
              {shownLead(feature) && (
                <Text mt="xs" size="lg" maw={600}>
                  {shownLead(feature)}
                </Text>
              )}
            </div>
          </header>
        ) : null}
        {feature && <FeatureBasis feature={feature} />}
        {/* 終了・存在しない特集(404)だけ「終了しました」。通信やサーバーの失敗は、やり直せる表示にする */}
        {state.error instanceof ApiError && state.error.status === 404 ? (
          <EmptyState
            title="この特集は終了しました"
            description="期間限定の特集は、期間が過ぎると見られなくなります。ほかの特集をどうぞ。"
            action={
              <Button component={Link} to="/">
                ホームにもどる
              </Button>
            }
          />
        ) : (
          <section aria-label="特集の商品">
            {feature && (
              <Text size="sm" c="dimmed" mb="xs">
                上の「集めた言葉」が商品名か説明に入っている出品です。
                {feature.kind === 'trend' && '流行している品そのものとは限りません(各商品の下の根拠をご覧ください)。'}
              </Text>
            )}
            <ItemsSection
              key={id}
              state={state}
              emptyText="この言葉に合う商品を出品すると、ここに並びます。"
              fetchMore={(offset) => getFeatureItems(id, PAGE, offset)}
            />
          </section>
        )}
        <GenreSwitcher />
      </Stack>
    </div>
  )
}
