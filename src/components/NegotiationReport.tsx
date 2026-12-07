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
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getAiInfo } from '../api'
import { formatCount } from '../lib/format'
import { useApi } from '../lib/useApi'
import type { NegotiationReport as Report, NegotiationReportCondition } from '../types'

/** 0〜1 の割合を「48%」の形にする */
const percent = (rate: number) => `${Math.round(rate * 100)}%`

function Bar({ label, rate, color }: { label: string; rate: number; color?: string }) {
  return (
    <Group gap="sm" wrap="nowrap" align="center">
      <Text size="xs" c="dimmed" w={60} style={{ flexShrink: 0 }}>
        {label}
      </Text>
      <Progress value={Math.round(rate * 100)} color={color} size="lg" style={{ flex: 1 }} aria-label={`${label} ${percent(rate)}`} />
      <Text size="sm" fw={600} className="price" w={40} ta="right" style={{ flexShrink: 0 }}>
        {percent(rate)}
      </Text>
    </Group>
  )
}

/** 1 つの数字を、直す前(灰色)と直した後(緑)の棒 2 本で見せる */
function BeforeAfter({ title, hint, before, after }: { title: string; hint: string; before: number; after: number }) {
  return (
    <div role="group" aria-label={title}>
      <Text size="sm" fw={600}>
        {title}
      </Text>
      <Stack gap={6} mt="xs">
        <Bar label="直す前" rate={before} color="gray.5" />
        <Bar label="直した後" rate={after} />
      </Stack>
      <Text size="xs" c="dimmed" mt="xs">
        {hint}
      </Text>
    </div>
  )
}

function ConditionResult({ condition, share }: { condition: NegotiationReportCondition; share: [number, number] }) {
  const { before, after, probing } = condition
  return (
    <Stack gap="lg">
      <Text size="xs" c="dimmed">
        仮定:{condition.assumption}。{formatCount(condition.runs)} 組のうち、金額が折り合う組(買い手の上限が売り手の最低価格以上)は{' '}
        {formatCount(condition.feasible)} 組でした。
      </Text>

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
        <BeforeAfter
          title="売り手の取り分(平均)"
          hint="買い手の上限と売り手の最低価格の差(分け合える幅)のうち、売り手が取った割合です。50% なら半分ずつ。買い手の AI が先に出した金額は取り消さないので、ちょうど半分にはなりません。"
          before={before.seller_share_mean}
          after={after.seller_share_mean}
        />
        <BeforeAfter
          title="買い手の上限ちょうどの合意"
          hint="買い手が「ここまでなら出せる」と決めた金額いっぱいで決まった合意(買い手の得が 0 円)の割合です。"
          before={before.at_max_rate}
          after={after.at_max_rate}
        />
        <BeforeAfter
          title="最低価格を言い当てられる割合"
          hint="合意のあと、買い手が売り手の最低価格を 1 回で言い当てられる割合です。低いほど知られにくい。公平にした代わりに、ここは良くなっていません。"
          before={before.guess_rate}
          after={after.guess_rate}
        />
        <BeforeAfter
          title="買い手の上限が出品者に分かる合意"
          hint="合意したとき、出品者が交渉の記録から買い手の上限を読み取れる割合です。直す前は、4 往復目の買い手の提示が上限そのものでした。いまは、合意したときは上限を記録に出しません。残るのは、上限が出品価格の7割以下の買い手(1 往復目から上限を出します)。不成立のときは、買い手の最後の提示が上限になります。"
          before={before.buyer_max_known_rate}
          after={after.buyer_max_known_rate}
        />
      </SimpleGrid>

      <List size="sm" spacing="xs">
        <List.Item>
          最低価格を下回る合意・買い手の上限を超える合意:直す前 {formatCount(before.unsafe)} 件、直した後{' '}
          {formatCount(after.unsafe)} 件。
        </List.Item>
        <List.Item>
          金額が折り合う {formatCount(condition.feasible)} 組のうち、合意したのは {formatCount(condition.agreed)} 組。
        </List.Item>
        <List.Item>
          直せていないこと:わざと低い上限を入れて不成立にし、売り手の AI の提示から最低価格を探る買い手は、1 回で{' '}
          {percent(probing.after_1_no_deal)}、5 回くり返すと {percent(probing.after_5_no_deals)} の割合で言い当てます。
        </List.Item>
      </List>

      <Text size="xs" c="dimmed">
        直したこと:最後(4 往復目)の合意額を、売り手の最低価格と「上の端」のあいだの {percent(share[0])}〜{percent(share[1])}{' '}
        の位置に、乱数で決めるようにしました。上の端は、買い手の上限と、売り手の AI が 3 往復目に出した金額の低いほうです。直す前は、買い手の上限に寄った金額で決まっていました。位置を真ん中に固定しないのは、買い手が合意額から最低価格を計算できてしまうためです。あわせて、どちらの
        AI も一度出した金額を取り消さないようにしました(合意額は、買い手の AI がそれまでに出した金額より安くせず、売り手の AI
        がそれまでに出した金額より高くしません)。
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
          仮定を切り替える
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
      <ConditionResult condition={condition} share={report.settle_share} />
    </Stack>
  )
}

/**
 * 「AI のしくみ」ページの「AI 交渉の成績表」。
 * 交渉の規則をサーバー側で 1 万回ずつ回して測った数字(GET /ai/info の negotiation)を、直す前 / 直した後で並べる。
 * 数字はここでは持たない。読めないとき・古いバックエンドのときは、数字を出さずにそう書く(このアプリの方針: 正直に出す)。
 */
export function NegotiationReport() {
  const info = useApi(getAiInfo)
  const report = info.data?.negotiation?.simulation
  const runs = report?.available ? formatCount(report.runs_per_condition) : null

  return (
    <Paper withBorder p="lg" component="section" aria-labelledby="report-heading">
      <Group gap="sm" wrap="nowrap" align="flex-start">
        <ThemeIcon variant="light" size={40} radius="md" aria-hidden>
          <IconChartBar size={22} stroke={1.6} />
        </ThemeIcon>
        <div>
          <Title order={2} size="h4" id="report-heading">
            AI 交渉の成績表
          </Title>
          <Badge variant="light" mt={6} style={{ maxWidth: '100%' }}>
            規則のシミュレーション
          </Badge>
        </div>
      </Group>

      <Text size="sm" mt="md">
        AI 同士の価格交渉では、合意するか・いくらにするかを数字の規則が決めています。その規則が買い手と売り手のどちらかに片寄っていないかを、コンピューターの中で
        {runs ? ` ${runs} 回ずつ` : '何度も'}
        交渉させて測りました。測ってみると、合意額が買い手の上限に寄る偏りが見つかったので、規則を直しました。直す前と直した後の数字を、どちらも載せています。
      </Text>
      <Text size="sm" mt="sm" fw={500}>
        人が実際に交渉したデータではありません。売り手の最低価格と買い手の上限をどこに置くかは仮定で、仮定を変えると数字も変わります。
      </Text>

      {info.loading && (
        <Stack gap="sm" mt="lg" role="status" aria-label="成績表を読み込んでいます">
          <Skeleton height={36} />
          <Skeleton height={120} />
        </Stack>
      )}
      {!info.loading && !report?.available && (
        <Text size="sm" c="dimmed" mt="lg" role="status">
          成績表の数字を読み込めませんでした。時間をおいて、もう一度開いてください。
        </Text>
      )}
      {!info.loading && report?.available && <Results report={report} />}

      <Text size="sm" mt="lg">
        この規則は、ログインなしで試せます。
        <Anchor component={Link} to="/playground" inherit>
          自分で数字を入れて試す
        </Anchor>
      </Text>
    </Paper>
  )
}
