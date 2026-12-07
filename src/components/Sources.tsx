import { Anchor, List, Text } from '@mantine/core'

export interface Source {
  /** 何の資料か(著者・題・年など)。会社やサービスの名前は、本文ではなくここに書く */
  label: string
  url: string
}

/**
 * 小さい字の出典の一覧。本文の〔1〕〔2〕…の番号と、ここの並び順を合わせる。
 * 載せるのは、本文を開いて確かめた資料だけ(検索結果の抜粋しか見ていないものは載せない)。
 */
export function Sources({ items, checked, label = '出典' }: { items: Source[]; checked: string; label?: string }) {
  return (
    <div role="group" aria-label={label}>
      <Text size="xs" c="dimmed" fw={600}>
        {label}(確認日:{checked})
      </Text>
      <List type="ordered" size="xs" spacing={2} mt={4} c="dimmed">
        {items.map((source) => (
          <List.Item key={source.url}>
            {source.label}{' '}
            <Anchor href={source.url} target="_blank" rel="noreferrer" inherit style={{ overflowWrap: 'anywhere' }}>
              {source.url}
            </Anchor>
          </List.Item>
        ))}
      </List>
    </div>
  )
}
