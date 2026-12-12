import { Group, Stack, Text, Title } from '@mantine/core'
import { IconClockHour4, IconSparkles } from '@tabler/icons-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { formatCount } from '../../lib/format'
import { useApi } from '../../lib/useApi'
import { getGenres } from './api'
import { GenreArt } from './GenreArt'
import { GENRES } from './genreThemes'
import { periodText, shownLead } from './period'
import './genres.css'

/** ホームの特集の入口。期間限定の特集を先に(赤い帯で目立たせて)、その下に常設の 10 ジャンル */
export function GenreShelf() {
  const state = useApi(getGenres)
  const counts = new Map(state.data?.genres.map((g) => [g.slug, g.count]) ?? [])
  const limited = state.data?.limited ?? []
  const pending = state.data?.trend_status === 'pending'
  const { reload } = state

  // 流行の特集は裏で調べている(初回は 20〜30 秒かかる)。調べ中なら 30 秒後に一度だけ読み直す
  useEffect(() => {
    if (!pending) return
    const t = window.setTimeout(reload, 30_000)
    return () => window.clearTimeout(t)
  }, [pending, reload])

  return (
    <section aria-labelledby="genre-shelf-title">
      <Stack gap="md">
        <div>
          <Title order={2} size="h2" id="genre-shelf-title">
            特集から選ぶ
          </Title>
          <Text c="dimmed" mt={6} size="sm">
            押すと、その特集の色と雰囲気に画面が変わります。
          </Text>
        </div>

        {(limited.length > 0 || pending) && (
          <Stack gap="xs">
            <Group gap="xs">
              <span className="limited-ribbon">
                <IconClockHour4 size={14} aria-hidden />
                期間限定
              </span>
              {pending && (
                <Text size="xs" c="dimmed" role="status">
                  <IconSparkles size={12} aria-hidden /> AI がいまの流行を調べています…
                </Text>
              )}
            </Group>
            <div className="limited-tiles">
              {limited.map((f) => (
                <Link key={f.id} to={`/features/${encodeURIComponent(f.id)}`} className="limited-tile">
                  <Group gap={8} justify="space-between">
                    <Text size="xs" fw={700} c="#b3261e">
                      {f.kind === 'trend' ? 'AI が調べた流行' : '季節の特集'}
                    </Text>
                    <Text size="xs" fw={700} className="price" c="#5f5247">
                      {periodText(f)}
                    </Text>
                  </Group>
                  <Text fw={800} size="lg" lh={1.3}>
                    {f.title}
                  </Text>
                  {shownLead(f) && (
                    <Text size="sm" c="#5f5247" lineClamp={2}>
                      {shownLead(f)}
                    </Text>
                  )}
                  {f.count !== undefined && (
                    <Text size="xs" c="#5f5247" className="price">
                      {f.count > 0 ? `${formatCount(f.count)} 件` : 'まだ出品がありません'}
                    </Text>
                  )}
                </Link>
              ))}
            </div>
          </Stack>
        )}

        <nav aria-label="ジャンルの特集" className="genre-tiles">
          {GENRES.map((g) => (
            <Link key={g.slug} to={`/genres/${g.slug}`} className="genre-tile" data-genre={g.slug}>
              <GenreArt slug={g.slug} className="genre-tile-art" />
              <span className="genre-tile-name">{g.name}</span>
              {counts.has(g.slug) && <span className="genre-tile-count price">{formatCount(counts.get(g.slug) ?? 0)} 件</span>}
            </Link>
          ))}
        </nav>
      </Stack>
    </section>
  )
}
