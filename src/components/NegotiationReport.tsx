import {
  Anchor,
  Badge,
  Group,
  List,
  Paper,
  Progress,
  SegmentedControl,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from '@mantine/core'
import { IconChartBar } from '@tabler/icons-react'
import { type ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import { getAiInfo } from '../api'
import { formatCount, formatPrice } from '../lib/format'
import { useApi } from '../lib/useApi'
import type { NegotiationReport as Report, NegotiationReportCondition } from '../types'

/** 0〜1 の割合を「45%」の形にする */
const percent = (rate: number) => `${Math.round(rate * 100)}%`
/** 小さい割合(得の平均など)は、小数 1 桁まで出す(3.6% を 4% にすると、数字が変わって見える) */
const percentFine = (rate: number) => `${(rate * 100).toFixed(1)}%`
/** 「上限が ¥5,000 なら約 ¥180」の例に使う金額(10 円単位に丸める) */
const exampleYen = (base: number, rate: number) => formatPrice(Math.round((base * rate) / 10) * 10)

/** 例に使う上限と最低価格(試し台の見本と同じくらいの金額) */
const EXAMPLE_MAX = 5000
const EXAMPLE_FLOOR = 4000

/** 買い手・売り手それぞれの得を、大きな数字 1 つと、小さな補足で見せる */
function Gain({ who, value, lead, children }: { who: string; value: string; lead: string; children: ReactNode }) {
  return (
    <Paper withBorder p="md" role="group" aria-label={who}>
      <Text size="sm" fw={600}>
        {who}
      </Text>
      <Text className="price" fw={700} fz={34} lh={1.2} mt={4} c="nego">
        {value}
      </Text>
      <Text size="sm" mt={2}>
        {lead}
      </Text>
      <List size="xs" spacing={4} mt="sm" c="dimmed">
        {children}
      </List>
    </Paper>
  )
}

function ConditionResult({ condition }: { condition: NegotiationReportCondition }) {
  const seller = Math.round(condition.seller_share_mean * 100)
  const buyer = 100 - seller
  const honest = condition.lowball.find((row) => row.cut === 0)
  const lower = condition.lowball.filter((row) => row.cut > 0)
  return (
    <Stack gap="lg">
      <Text size="xs" c="dimmed">
        {condition.assumption}。{formatCount(condition.runs)} 組のうち、金額が折り合う組(買い手の上限が売り手の最低価格以上)は{' '}
        {formatCount(condition.feasible)} 組で、そのうち {formatCount(condition.agreed)} 組が合意しました。
      </Text>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        <Gain who="買い手の得" value={percentFine(condition.buyer_saving_mean)} lead="合意したとき、上限より平均でこれだけ安く買えています。">
          <List.Item>
            例:上限が {formatPrice(EXAMPLE_MAX)} なら、約 {exampleYen(EXAMPLE_MAX, condition.buyer_saving_mean)} 安く
          </List.Item>
          <List.Item>出品価格からは、平均 {percent(condition.discount_mean)} の値引き</List.Item>
          <List.Item>上限を超えて払った合意は {formatCount(condition.unsafe)} 件</List.Item>
        </Gain>
        <Gain who="売り手の得" value={percentFine(condition.seller_gain_mean)} lead="合意したとき、最低価格より平均でこれだけ高く売れています。">
          <List.Item>
            例:最低価格が {formatPrice(EXAMPLE_FLOOR)} なら、約 {exampleYen(EXAMPLE_FLOOR, condition.seller_gain_mean)} 高く
          </List.Item>
          <List.Item>最低価格を割って売った合意は {formatCount(condition.unsafe)} 件</List.Item>
        </Gain>
      </SimpleGrid>

      <div role="group" aria-label="どちらにも偏らない">
        <Text size="sm" fw={600}>
          どちらにも偏らない
        </Text>
        <Group gap="sm" wrap="nowrap" align="center" mt="xs">
          <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
            売り手 <span className="price">{seller}%</span>
          </Text>
          <Progress.Root size="lg" style={{ flex: 1 }}>
            <Progress.Section value={seller} color="gray.5" aria-label={`売り手 ${seller}%`} />
            <Progress.Section value={buyer} aria-label={`買い手 ${buyer}%`} />
          </Progress.Root>
          <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
            買い手 <span className="price">{buyer}%</span>
          </Text>
        </Group>
        <Text size="xs" c="dimmed" mt="xs">
          買い手の上限と売り手の最低価格の差(2 人で分け合える金額)を、平均でこの割合に分けています。差が 200 円以上あるとき、どちらかが全部取った合意は{' '}
          {percent(condition.one_sided_rate)}です(差が 100 円しかないときは、金額が 100 円きざみなので、どちらかが取ります)。
        </Text>
      </div>

      {honest && lower.length > 0 && (
        <div role="group" aria-label="上限を低めに入れると">
          <Text size="sm" fw={600}>
            上限を低めに入れると
          </Text>
          <List size="sm" spacing={4} mt="xs">
            {lower.map((row) => (
              <List.Item key={row.cut}>
                {percent(row.cut)} 低めに入れると、合意できたはずの交渉の {percent(row.no_deal_rate)} が不成立になります。
              </List.Item>
            ))}
          </List>
          <Text size="xs" c="dimmed" mt="xs">
            正直に入れれば、折り合う組は全部合意します。低めに入れると、成立したときは安く買えますが、買えないことが増えます(不成立を 0 円として平均した得は、正直に入れて{' '}
            {percentFine(honest.gain_mean)}、{lower.map((row) => `${percent(row.cut)} 低めで ${percentFine(row.gain_mean)}`).join('、')})。
          </Text>
        </div>
      )}

      <Text size="xs" c="dimmed">
        相手の限度額が、まったく知られないわけではありません。わざと低い上限を入れて不成立にし、売り手の AI の提示から最低価格を探る買い手は、1 回で{' '}
        {percent(condition.probing.after_1_no_deal)}、5 回くり返すと {percent(condition.probing.after_5_no_deals)} の割合で言い当てます。
      </Text>
    </Stack>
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
 * 交渉の規則をサーバー側で 1 万回ずつ回して測った数字(GET /ai/info の negotiation)を、買い手・売り手それぞれの言葉で出す。
 * 2026-12-07 の夜までは「直す前 / 直した後」の棒を並べていた。それは開発の記録で、利用者には要らないのでやめた(作者の指摘)。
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
        交渉させて、買い手と売り手それぞれの得を数えました。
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
      {!info.loading && ready && report?.available && <Results report={report} />}

      <Text size="sm" mt="lg">
        自分で交渉したほうが得になることもあります(交渉が上手な人・時間をかけられる人)。そのときは、AI に任せずに、自分で価格交渉もできます(商品ページの「価格交渉する」。文面は
        AI が手伝います)。AI に任せる得は、限度を超えないこと・手間と気まずさがないこと・どちらにも偏らないことです。
      </Text>

      <Text size="sm" mt="sm">
        この規則は、ログインなしで試せます。
        <Anchor component={Link} to="/playground" inherit>
          自分で数字を入れて試す
        </Anchor>
      </Text>
    </Paper>
  )
}
