import {
  Anchor,
  Badge,
  Group,
  List,
  Paper,
  Progress,
  SegmentedControl,
  Skeleton,
  Stack,
  Table,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core'
import { IconChartBar } from '@tabler/icons-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getAiInfo } from '../api'
import { formatCount, formatPrice } from '../lib/format'
import { useApi } from '../lib/useApi'
import type { NegotiationReport as Report, NegotiationReportCondition } from '../types'
import { Sources, type Source } from './Sources'

/** 0〜1 の割合を「45%」の形にする */
const percent = (rate: number) => `${Math.round(rate * 100)}%`
/** 小さい割合(得の平均など)は、小数 1 桁まで出す(3.6% を 4% にすると、数字が変わって見える) */
const percentFine = (rate: number) => `${(rate * 100).toFixed(1)}%`

/** 円の例に使う出品価格(紹介ページの見本と同じ ¥4,000 の商品)。サーバーが出品価格ごとに測った平均から、この行を出す */
const EXAMPLE_PRICE = 4000

/** 成績表の本文の〔1〕〔2〕に対応する出典。本文を開いて確かめた資料だけ(調査 benefit_research.md の出典 6・5) */
const SOURCES: Source[] = [
  {
    label:
      'Backus, Blake, Larsen, Tadelis (2020) "Sequential Bargaining in the Field: Evidence from Millions of Online Bargaining Interactions", The Quarterly Journal of Economics 135(3)。米国 eBay の値下げ交渉 約 2,500 万件(2012〜2013 年)のうち、合意したのは 45.4%',
    url: 'https://faculty.haas.berkeley.edu/stadelis/qjaa003.pdf',
  },
  {
    label:
      'Y. Narahari, Game Theory Lecture Notes "The Two Person Bargaining Problem"(インド理科大学院、2012)。ナッシュ交渉解(交渉が決裂したときと比べた 2 人の得の積がいちばん大きい分け方)。お金の得で考えると、幅の半分ずつになる',
    url: 'https://gtl.csa.iisc.ac.in/gametheory/ln/web-cp2-bargaining..pdf',
  },
]

/**
 * 数直線の絵:最低価格 ── 合意額 ── 上限。左の区間(灰色)が売り手の得、右の区間(緑)が買い手の得。
 * 新しい部品は足さず、棒(Progress)1 本を 2 つに分けて描く。sellerPercent = 左の区間の幅(0〜100)。
 */
function GainLine({ sellerPercent, sellerYen, buyerYen }: { sellerPercent: number; sellerYen?: number; buyerYen?: number }) {
  const seller = Math.min(90, Math.max(10, sellerPercent)) // 端に寄りすぎて、ラベルが重ならないように
  const sellerLabel = sellerYen === undefined ? '売り手の得' : `売り手の得 ${formatPrice(sellerYen)}`
  const buyerLabel = buyerYen === undefined ? '買い手の得' : `買い手の得 ${formatPrice(buyerYen)}`
  return (
    <div>
      <div style={{ position: 'relative', height: 22 }} aria-hidden>
        <Text size="xs" c="dimmed" style={{ position: 'absolute', left: 0 }}>
          最低価格
        </Text>
        <Text size="xs" fw={600} style={{ position: 'absolute', left: `${seller}%`, transform: 'translateX(-50%)', whiteSpace: 'nowrap' }}>
          合意額
        </Text>
        <Text size="xs" c="dimmed" style={{ position: 'absolute', right: 0 }}>
          上限
        </Text>
      </div>
      <Progress.Root size="lg">
        <Progress.Section value={seller} color="gray.5" aria-label={sellerLabel} />
        <Progress.Section value={100 - seller} aria-label={buyerLabel} />
      </Progress.Root>
      <Group gap="xs" wrap="nowrap" justify="space-between" align="flex-start" mt={6}>
        <div>
          <Text size="xs" c="dimmed">
            売り手の得
          </Text>
          {sellerYen !== undefined && (
            <Text className="price" fw={700} fz={22} lh={1.2}>
              {formatPrice(sellerYen)}
            </Text>
          )}
        </div>
        <div style={{ textAlign: 'right' }}>
          <Text size="xs" c="dimmed">
            買い手の得
          </Text>
          {buyerYen !== undefined && (
            <Text className="price" fw={700} fz={22} lh={1.2} c="nego">
              {formatPrice(buyerYen)}
            </Text>
          )}
        </div>
      </Group>
    </div>
  )
}

function ConditionResult({ condition }: { condition: NegotiationReportCondition }) {
  const seller = Math.round(condition.seller_share_mean * 100)
  const buyer = 100 - seller
  const honest = condition.lowball.find((row) => row.cut === 0)
  const lower = condition.lowball.filter((row) => row.cut > 0)
  // 円の例:出品価格 ¥4,000 の商品で、合意した組の平均(古いバックエンドには無い。無ければ、分け方の割合だけで絵を描く)
  const example = condition.yen_by_price?.find((row) => row.list_price === EXAMPLE_PRICE)
  const exampleTotal = example ? example.seller_gain_yen_mean + example.buyer_gain_yen_mean : 0
  return (
    <Stack gap="xl">
      <div role="group" aria-label="限度が重なれば、必ず合意します">
        <Text fw={700} fz={{ base: 22, sm: 26 }} lh={1.3}>
          限度が重なれば、必ず合意します
        </Text>
        <Text className="price" fw={700} fz={{ base: 28, sm: 34 }} lh={1.2} mt={4} c="nego">
          {formatCount(condition.agreed)} 組 / {formatCount(condition.feasible)} 組
        </Text>
        <Text size="sm" mt={4}>
          買い手が入れた上限が、売り手が入れた最低価格以上だった {formatCount(condition.feasible)} 組は、すべて合意しました(
          {formatCount(condition.runs)} 組を交渉させた結果。{condition.assumption})。
        </Text>
        <Text size="xs" c="dimmed" mt="xs">
          参考:人どうしの値下げ交渉では、米国 eBay の約 2,500 万件のうち、合意したのは約 45% でした〔1〕。こちらは限度が重なっていたかどうかが分からないので、そのまま比べられる数字ではありません。
        </Text>
      </div>

      <div role="group" aria-label="2 人とも損をしません">
        <Text fw={700} size="lg" lh={1.4}>
          取引しなかった場合と比べて、2 人とも損をしません
        </Text>
        <Text size="sm" mt={4}>
          売り手は「最低価格より安いなら売らない」、買い手は「上限より高いなら買わない」と決めています。合意額はかならずそのあいだなので(外れた合意は{' '}
          {formatCount(condition.unsafe)} 件)、売り手は最低価格以上で売れ、買い手は上限以下で買えます。上限と最低価格のあいだの幅を、2
          人で分け合います(上限と最低価格が同じ額なら、分け合う幅は 0 円です)。
        </Text>
        <Paper withBorder p="md" mt="sm">
          {example && exampleTotal > 0 ? (
            <>
              <Text size="xs" c="dimmed" mb="xs">
                例:出品価格 {formatPrice(EXAMPLE_PRICE)} の商品(合意した {formatCount(example.agreed)} 組の平均)
              </Text>
              <GainLine
                sellerPercent={(example.seller_gain_yen_mean / exampleTotal) * 100}
                sellerYen={example.seller_gain_yen_mean}
                buyerYen={example.buyer_gain_yen_mean}
              />
            </>
          ) : (
            <GainLine sellerPercent={seller} />
          )}
        </Paper>
        <Text size="sm" mt="sm">
          この幅(上限 − 最低価格)を、平均でほぼ半分ずつ分けています(売り手 <span className="price">{seller}</span>:買い手{' '}
          <span className="price">{buyer}</span>。公平さの目安は 50:50〔2〕)。どちらかが幅を全部取った合意は {percent(condition.one_sided_rate)}です。
        </Text>
        <Text size="xs" c="dimmed" mt="xs">
          出品価格や相場のような 1 つの金額と比べると、2 人が同時に得をすることはありません(買い手が安く買えた分、売り手は安く売っています)。2
          人とも損をしないと言えるのは、それぞれが自分の限度と比べるからです。「全部取った合意」は、幅が 200 円以上ある組で数えました(100
          円しかないときは、金額が 100 円きざみなので、どちらかが取ります)。
        </Text>
      </div>

      <div role="group" aria-label="金額は、公開した規則が決めます">
        <Text fw={700} size="lg" lh={1.4}>
          金額は、公開した規則が決めます
        </Text>
        <Text size="sm" mt={4}>
          AI の強さや、せりふのうまさで金額が変わらない設計です。Gemini が書くのはせりふだけで、金額は決めません。規則は、ログインなしで試せます。
          <Anchor component={Link} to="/playground" inherit>
            自分で数字を入れて試す
          </Anchor>
        </Text>
      </div>

      {condition.paces && condition.paces.length > 0 && <PaceTable paces={condition.paces} />}

      <div role="group" aria-label="この数字の限界">
        <Text fw={600} size="sm">
          この数字の限界
        </Text>
        <List size="sm" spacing={6} mt="xs">
          <List.Item>限度は本人が入れた金額です。ここでの「得」は、入れた限度と比べた得です。</List.Item>
          {honest && lower.length > 0 && (
            <List.Item>
              上限を低めに入れると、合意できたはずの組が不成立になります(
              {lower.map((row) => `${percent(row.cut)} 低めで ${percent(row.no_deal_rate)}`).join('、')}
              )。成立したときは安く買えるので、不成立を 0 円として平均した得は、正直に入れて {percentFine(honest.gain_mean)}、
              {lower.map((row) => `${percent(row.cut)} 低めで ${percentFine(row.gain_mean)}`).join('、')}です(上限に対する割合)。
            </List.Item>
          )}
          <List.Item>数字はシミュレーションです。人が使ったデータではなく、最低価格と上限の置き方は仮定です。</List.Item>
          <List.Item>
            相場と比べた得は出していません。相場の目安(AI の適正価格の目安)は米国のフリマのデータから作ったもので、日本の相場ではありません。
          </List.Item>
          <List.Item>
            「自分で交渉するより得」とは言えません(比べるデータがありません)。交渉が得意な人は、商品ページの「価格交渉する」から自分で交渉できます(文面は
            AI が手伝います)。
          </List.Item>
          <List.Item>
            相手の限度額が、まったく知られないわけではありません。わざと低い上限を入れて不成立にし、売り手の AI の提示から最低価格を探る買い手は、1 回で{' '}
            {percent(condition.probing.after_1_no_deal)}、5 回くり返すと {percent(condition.probing.after_5_no_deals)} の割合で言い当てます。
          </List.Item>
        </List>
      </div>
    </Stack>
  )
}

/**
 * 進め方(早くまとめる・バランス)ごとの違い。買い手が選ぶ規則の違いで、Gemini は金額を決めない。
 * 「言い当てられる割合」も並べる(進め方で最低価格が漏れやすくならないことを、数字で見せる)
 */
function PaceTable({ paces }: { paces: NonNullable<NegotiationReportCondition['paces']> }) {
  return (
    <div role="group" aria-label="進め方ごとの違い">
      <Text fw={700} size="lg" lh={1.4}>
        進め方ごとの違い
      </Text>
      <Text size="sm" mt={4}>
        買い手は交渉の前に進め方を選べます。変わるのは買い手の AI の上げ方と、最後の往復の金額の位置だけで、限度が重なれば必ず合意するのはどれも同じです。
      </Text>
      <Table mt="sm" fz="sm" verticalSpacing={6} horizontalSpacing="xs" className="price">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>進め方</Table.Th>
            <Table.Th>平均の往復</Table.Th>
            <Table.Th>売り手:買い手</Table.Th>
            <Table.Th>言い当てられる</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {paces.map((p) => (
            <Table.Tr key={p.key}>
              <Table.Td style={{ whiteSpace: 'nowrap' }}>{p.label}</Table.Td>
              {/* 小数 2 桁:3.96 と 4.00 を、1 桁に丸めて同じ 4.0 に見せない */}
              <Table.Td>{p.rounds_mean.toFixed(2)}</Table.Td>
              <Table.Td>
                {percent(p.seller_share_mean)}:{percent(1 - p.seller_share_mean)}
              </Table.Td>
              <Table.Td>{percent(p.guess_rate)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt="xs">
        「売り手:買い手」は、上限と最低価格のあいだの幅の分け方の平均。「言い当てられる」は、合意のあと買い手が最低価格を 1 回で言い当てられる割合です。
      </Text>
    </div>
  )
}

function Results({ report }: { report: Extract<Report, { available: true }> }) {
  const [key, setKey] = useState(report.conditions[0]?.key ?? '')
  const condition = report.conditions.find((c) => c.key === key) ?? report.conditions[0]
  if (!condition) return null
  return (
    <Stack gap="md" mt="lg">
      <div>
        <Text size="sm" fw={500} mb={4} id="report-assumption-label">
          どんな場合の数字かを切り替える
        </Text>
        <SegmentedControl
          aria-labelledby="report-assumption-label"
          value={condition.key}
          onChange={setKey}
          data={report.conditions.map((c) => ({ value: c.key, label: c.label }))}
          size="sm"
          fullWidth
        />
      </div>
      <ConditionResult condition={condition} />
    </Stack>
  )
}

/**
 * 「AI のしくみ」ページの「AI 代理人の成績表」(AI に任せると、買い手と売り手にどんな得があるか)。
 * 見出しは発表の一言「値下げ交渉は、AI 代理人に。その代理人には、成績表がある。」に合わせる。
 * 交渉の規則をサーバー側で 1 万回ずつ回して測った数字(GET /ai/info の negotiation)を出す。
 *
 * 2026-12-08 に作り直した(作者の指摘「得の定義がおかしくないか。両方が得をすることはあり得るのか」)。
 * 得は「取引しなかった場合と比べた得」と決める:買い手は 上限 − 合意額、売り手は 合意額 − 最低価格。この基準なら 2 人とも 0 円以上になる。
 * 「2 人とも得をします」とは書かない(上限と最低価格が同じ額なら 2 人とも 0 円。合意額が限度ちょうどなら片方が 0 円。レビューの指摘)。
 * 「2 人とも損をしません。あいだの幅を 2 人で分け合います」と書く。
 * 出品価格や相場のような 1 つの金額と比べた得は、2 人同時には成り立たないので、ここでは主役にしない。
 * 並べる順:①限度が重なれば必ず合意 ②2 人とも損をしない(数直線の絵と、円の例)③金額は公開した規則が決める ④限界。
 * 数字はここでは持たない。読めないとき・古いバックエンドのときは、数字を出さずにそう書く(このアプリの方針: 正直に出す)。
 */
export function NegotiationReport() {
  const info = useApi(getAiInfo)
  const report = info.data?.negotiation?.simulation
  // 古いバックエンド(「直す前 / 直した後」の形)の応答には、新しい項目が無い。数字が無いものとして扱う
  const ready =
    report?.available === true &&
    report.conditions.every((c) => typeof c.buyer_saving_mean === 'number' && Array.isArray(c.lowball))
  const runs = report?.available ? formatCount(report.runs_per_condition) : null

  return (
    <Paper withBorder p="lg" component="section" aria-labelledby="report-heading">
      <Group gap="sm" wrap="nowrap" align="flex-start">
        <ThemeIcon variant="light" size={40} radius="md" aria-hidden>
          <IconChartBar size={22} stroke={1.6} />
        </ThemeIcon>
        <div>
          <Title order={2} size="h4" id="report-heading">
            AI 代理人の成績表
          </Title>
          <Text size="sm" fw={500} mt={4}>
            AI に任せると、買い手と売り手にどんな得があるか
          </Text>
          <Badge variant="light" mt={6} style={{ maxWidth: '100%' }}>
            規則のシミュレーション
          </Badge>
        </div>
      </Group>

      <Text size="sm" mt="md">
        AI 同士の価格交渉では、合意するか・いくらにするかを数字の規則が決めています。その規則で、コンピューターの中で
        {runs ? ` ${runs} 回ずつ` : '何度も'}
        交渉させて、結果を数えました。
      </Text>
      <Text size="sm" mt="sm" fw={500}>
        人が実際に交渉したデータではありません。計算式のシミュレーションで、売り手の最低価格と買い手の上限をどこに置くかは仮定です。仮定を変えると数字も変わります。
      </Text>

      {info.loading && (
        <Stack gap="sm" mt="lg" role="status" aria-label="数字を読み込んでいます">
          <Skeleton height={36} />
          <Skeleton height={120} />
        </Stack>
      )}
      {!info.loading && !ready && (
        <Text size="sm" c="dimmed" mt="lg" role="status">
          数字を読み込めませんでした。時間をおいて、もう一度開いてください。
        </Text>
      )}
      {!info.loading && ready && report?.available && (
        <>
          <Results report={report} />
          <div style={{ marginTop: 'var(--mantine-spacing-lg)' }}>
            <Sources items={SOURCES} checked="2026-12-08" />
          </div>
        </>
      )}
    </Paper>
  )
}
