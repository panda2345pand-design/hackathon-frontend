// 常設の 10 ジャンルの名前と見た目。分け方(どの言葉で入るか)はバックエンドの app/services/genres.py が持つ。
// 色・書体・模様は genres.css の [data-genre="…"] に書き、特集ページの中だけで効かせる(共通の theme.ts は変えない)。

export type GenreSlug =
  | 'kawaii'
  | 'retro'
  | 'outdoor'
  | 'oshi'
  | 'study'
  | 'minimal'
  | 'street'
  | 'wa'
  | 'gadget'
  | 'furugi'

export interface GenreTheme {
  slug: GenreSlug
  name: string
  /** 入口のタイルと特集ページの見出しの下に出す一言 */
  tagline: string
  /** ページの見出しの上に小さく出す飾りの言葉 */
  kicker: string
}

export const GENRES: readonly GenreTheme[] = [
  { slug: 'kawaii', name: 'かわいいもの', kicker: 'SWEETS & PINK', tagline: 'ピンク・リボン・ぬいぐるみ。見ているだけで甘い気分に' },
  { slug: 'retro', name: '昭和・平成レトロ', kicker: '懐かし特集号', tagline: 'レコード、カセット、フィルムカメラ。あの頃の道具たち' },
  { slug: 'outdoor', name: 'アウトドア', kicker: 'OUTDOOR FIELD', tagline: 'キャンプ・登山・釣り。週末に持ち出す道具' },
  { slug: 'oshi', name: '推し活', kicker: 'OSHI LIFE', tagline: 'グッズ・トレカ・フィギュア。推しを迎えに行こう' },
  { slug: 'study', name: '受験・学び', kicker: 'STUDY NOTE', tagline: '参考書・ノート・文房具。先輩から受け継ぐ' },
  { slug: 'minimal', name: 'ミニマル暮らし', kicker: 'LESS, BUT BETTER', tagline: 'シンプルで長く使える、暮らしの道具' },
  { slug: 'street', name: 'ストリート', kicker: 'STREET DROP', tagline: 'スニーカー・パーカー・スケート' },
  { slug: 'wa', name: '和もの', kicker: '和のしつらえ', tagline: '着物・陶器・茶器。和の手ざわり' },
  { slug: 'gadget', name: 'ガジェット', kicker: 'GADGET LAB', tagline: 'カメラ・イヤホン・PC まわり' },
  { slug: 'furugi', name: '古着', kicker: 'USED CLOTHING', tagline: 'デニム・ネルシャツ・Y2K。一点ものを探す' },
]

const BY_SLUG = new Map(GENRES.map((g) => [g.slug, g]))

export function findGenre(slug: string | undefined): GenreTheme | undefined {
  return slug ? BY_SLUG.get(slug as GenreSlug) : undefined
}
