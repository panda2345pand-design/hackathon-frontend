import { Badge, Group, List, Paper, SimpleGrid, Stack, Text, ThemeIcon, Title } from '@mantine/core'
import {
  IconArrowsExchange,
  IconCamera,
  IconCategory,
  IconCoinYen,
  IconMessageDollar,
  IconPencil,
  IconShieldCheck,
  type Icon,
} from '@tabler/icons-react'
import { AiSourceBadge } from '../components/AiSourceBadge'
import { MarketDifference } from '../components/MarketDifference'
import { NegotiationReport } from '../components/NegotiationReport'

interface Feature {
  icon: Icon
  title: string
  where: string
  /** 使っている AI。2 つ組み合わせているものは分けて書き、バッジを 2 つ並べる(狭い幅では折り返す) */
  engines: string[]
  what: string
  note: string
}

const FEATURES: Feature[] = [
  {
    icon: IconArrowsExchange,
    title: 'AI 同士の価格交渉',
    where: '商品ページの「AI に交渉を任せる」(出品者が最低価格を設定した商品)',
    engines: ['数字の規則(合意と金額)', 'Gemini(せりふ)'],
    what: '買い手は「出せる上限」を、出品者は「最低価格」を、それぞれ自分の AI にだけ伝えます。2 つの AI が最大 4 往復して、金額が合えば合意します。売り手の最低価格は、買い手に見せません。買い手の上限も、合意しても不成立でも、出品者に見せません(合意額が、上限と同じ金額になることはあります)。',
    note: '合意するか・いくらにするかは、説明できるように数字の規則だけで決めています(どちらの AI も、限度に達していない限り毎往復かならず歩み寄ります。歩み寄る幅は毎回変え、買い手の提示が、売り手が次に出す金額に届いたら、買い手の提示額で合意。最後の往復まで進んだら、最低価格と上限のあいだの金額を規則が決めます。どちらの AI も、一度出した金額は取り消しません)。Gemini が書くのは各往復のせりふだけで、金額は決めません。決め方の文は、結果の画面に毎回出します。ほかのフリマとの違いと、この規則で買い手と売り手にどんな得があるかを測った結果は、下にあります。',
  },
  {
    icon: IconCamera,
    title: '写真から入力する',
    where: '出品フォームで写真を選んだあとの「写真から入力する」',
    engines: ['Gemini(画像の読み取り)'],
    what: '写真を見て、商品名・カテゴリ・状態・ブランド・説明の案を出します。空いている項目だけを埋め、すでに入力した項目は「上書きする」を押すまで変えません。',
    note: '自信がない項目は空のままにします。写真は送る前にブラウザの中で小さくしています。実物と違うところは、出品する前に自分で直してください。',
  },
  {
    icon: IconPencil,
    title: '説明文を書く',
    where: '出品フォームの「AI で説明文を書く」',
    engines: ['Gemini(文章生成 AI)'],
    what: '商品名・カテゴリ・状態・ブランドをもとに、説明文の下書きを作ります。',
    note: '下書きです。実物と違うところは、出品する前に自分で直してください。',
  },
  {
    icon: IconCoinYen,
    title: '適正価格の目安',
    where: '出品フォームの「AI に価格を聞く」/商品ページの「AI の適正価格の目安」',
    engines: ['回帰モデル(機械学習)'],
    what: '過去の出品データから学んだモデルが、商品名・カテゴリ・ブランド・状態から価格を予測し、目安の幅と理由を出します。',
    note: '「この AI の精度」を開くと、平均的な誤差(MAE)や決定係数(R²)、学習に使った件数を見られます。予測であって保証ではありません。',
  },
  {
    icon: IconShieldCheck,
    title: '出品できない物を止める',
    where: '出品フォームの「出品する」を押したとき',
    engines: ['キーワードの規則', 'Gemini(二段構え)'],
    what: 'まず禁止キーワードの規則で確認し、次に Gemini が内容を審査します。禁止されている物にあたると判断したときは出品を止め、理由を表示します。入力した内容は消えません。',
    note: '判断はサーバーで行います。画面側で勝手に通したり止めたりはしません。',
  },
  {
    icon: IconMessageDollar,
    title: '価格交渉を手伝う',
    where: '商品ページの「価格交渉する」',
    engines: ['数字の規則(通りやすさ)', 'Gemini(文面)'],
    what: '希望額を入れると、通りやすさ(通りやすい/五分五分/通りにくい)、丁寧な文面の下書き、出品者側から見たヒントを出します。',
    note: '自分で文面を書いて出品者に直接提案する、もう 1 つの交渉のしかたです。通りやすさは「希望額÷出品価格」と AI の目安価格から規則で決めています(交渉のデータから学習したものではありません)。文面は送る前に自由に直せます。承諾するかどうかを決めるのは出品者です。',
  },
  {
    icon: IconCategory,
    title: 'AI ジャンル・似ている商品',
    where: 'トップの「AI ジャンル」/商品ページの「似ている商品」',
    engines: ['KMeans クラスタリング(教師なし学習)'],
    what: '人が決めたカテゴリとは別に、似た特徴の商品を AI が自動でグループに分けます。同じグループの商品を「似ている商品」として出します。',
    note: '正解ラベルなしでまとめているので、人の感覚と合わないグループができることもあります。',
  },
]

export function AboutAiPage() {
  return (
    <Stack gap="xl" maw={880} mx="auto">
      <div>
        <Title order={1} size="h2">
          AI のしくみ
        </Title>
        <Text mt="xs">
          Nego では、AI が出品者と購入者の「あいだ」に立ちます。どの機能で、どの AI が、何をしているのかをまとめました。
        </Text>
      </div>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        {FEATURES.map((feature) => (
          <Paper key={feature.title} withBorder p="lg" component="section" aria-label={feature.title}>
            <Group gap="sm" wrap="nowrap" align="flex-start">
              <ThemeIcon variant="light" size={40} radius="md" aria-hidden>
                <feature.icon size={22} stroke={1.6} />
              </ThemeIcon>
              <div>
                <Title order={2} size="h4">
                  {feature.title}
                </Title>
                <Group gap={6} mt={6}>
                  {feature.engines.map((engine) => (
                    // バッジは 1 行で「…」に切れるので、入らない幅では中の文字を折り返す。
                    // 語の途中(「学/習」など)で切らないよう、空白のところで折り返す
                    <Badge
                      key={engine}
                      variant="light"
                      maw="100%"
                      h="auto"
                      styles={{
                        label: { whiteSpace: 'normal', overflow: 'visible', wordBreak: 'keep-all', overflowWrap: 'anywhere' },
                      }}
                    >
                      {engine}
                    </Badge>
                  ))}
                </Group>
              </div>
            </Group>
            <Text size="sm" mt="md">
              {feature.what}
            </Text>
            <Text size="xs" c="dimmed" mt="sm">
              使う場所:{feature.where}
            </Text>
            <Text size="xs" c="dimmed" mt={4}>
              {feature.note}
            </Text>
          </Paper>
        ))}
      </SimpleGrid>

      <MarketDifference />

      <NegotiationReport />

      <Paper withBorder p="lg" component="section" aria-labelledby="honest-heading">
        <Title order={2} size="h4" id="honest-heading">
          正直に表示すること
        </Title>
        <List size="sm" spacing="sm" mt="md">
          <List.Item>
            Gemini につながらないとき(キーが無い・失敗した)は、あらかじめ用意した定型文を返します。そのときは必ず{' '}
            <AiSourceBadge source="fallback" /> と表示し、AI が書いたようには見せません。
          </List.Item>
          <List.Item>
            価格予測モデルがつながっていないときは、適正価格の目安の欄に「未接続」と表示し、数字は出しません。
          </List.Item>
          <List.Item>
            見本の商品の画像には、AI が作ったイメージ画像があります。その画像には「AI 画像」「AI
            が作ったイメージ画像です(実物の写真ではありません)」と表示します。
          </List.Item>
          <List.Item>
            ヘッダーのベルの「お知らせ」は AI ではありません。交渉が届いた・売れた・AI
            が代わりに合意した、といった出来事を、サーバーが記録してそのまま出しています。
          </List.Item>
          <List.Item>
            購入金額・商品 ID・交渉の成立などの確定は、すべてサーバーが行います。AI も画面も、金額を勝手に決めません。
          </List.Item>
          <List.Item>
            AI の文章や数字は参考です。出品するか、いくらにするか、交渉を受けるかを決めるのは、いつも利用者です。
          </List.Item>
        </List>
      </Paper>
    </Stack>
  )
}
