import { ActionIcon, Box, Group, Indicator, Menu, Text } from '@mantine/core'
import { IconBell } from '@tabler/icons-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getNotifications, readAllNotifications } from '../api'
import { formatRelativeTime } from '../lib/format'
import { useRealtimeConnection, useRealtimeEvent, useRealtimeReady } from '../lib/realtime'
import type { AppNotification, NotificationsResponse } from '../types'

/** WebSocket がつながっていないあいだ、新しいお知らせを見にいく間隔 */
const POLL_MS = 30_000

function NotificationRow({ notification }: { notification: AppNotification }) {
  return (
    <Group gap="xs" wrap="nowrap" align="flex-start">
      {/* まだ読んでいない印。場所はいつも取っておき、文の左端をそろえる */}
      <Box
        w={8}
        h={8}
        mt={8}
        bg={notification.read ? 'transparent' : 'nego.8'}
        style={{ borderRadius: '50%', flexShrink: 0 }}
        aria-hidden
      />
      <div style={{ minWidth: 0 }}>
        <Text size="sm" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
          {!notification.read && <span className="visually-hidden">新着:</span>}
          {notification.message}
        </Text>
        <Text size="xs" c="dimmed">
          {formatRelativeTime(notification.created_at)}
        </Text>
      </div>
    </Group>
  )
}

/**
 * ヘッダーのベル(お知らせ)。AI ではなく、サーバーが記録した出来事(交渉が届いた・売れた など)の一覧。
 * - サーバーと WebSocket でつなぎ、「新しいお知らせがある」の合図が来たら、すぐ読みにいく
 * - つながっていないあいだ(つなぐ前・切れてつなぎ直すまで・WebSocket が通らない回線)は、30 秒ごとに読みにいく。
 *   つながった時にも 1 回読む(切れていたあいだの分を取りこぼさない)
 * - タブが見えているあいだだけ動く(見ていないタブで通信し続けない)
 * - 開いたら「全部読んだ」とサーバーに伝えて、数字を消す
 * 読み込みに失敗しても、ほかの画面のじゃまはしない(通知は出さず、開いたときにだけ伝える)。
 */
export function NotificationBell() {
  const [data, setData] = useState<NotificationsResponse | null>(null)
  const [failed, setFailed] = useState(false)

  // いちばん新しい読み込みの番号。合図と 30 秒ごとの読み込みが重なっても、古い応答で新しい応答を上書きしない
  const latest = useRef(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const load = () => {
    const seq = ++latest.current
    getNotifications().then(
      (res) => {
        if (!mounted.current || seq !== latest.current) return
        setData(res)
        setFailed(false)
      },
      () => {
        if (mounted.current && seq === latest.current) setFailed(true)
      },
    )
  }

  useRealtimeConnection()
  const realtime = useRealtimeReady()
  useRealtimeEvent((event) => {
    // つながり直した(resync)ときは、下の effect が realtime の変化を見て 1 回読むので、ここでは読まない
    if (event.type === 'notification' && document.visibilityState === 'visible') load()
  })

  const loadNow = useEffectEvent(load)
  useEffect(() => {
    let timer: number | undefined

    const stop = () => {
      window.clearInterval(timer)
      timer = undefined
    }
    /** タブが見えていれば「すぐ 1 回」読む。WebSocket がつながっていなければ、さらに 30 秒ごとに読む。隠れたら止める */
    const sync = () => {
      stop()
      if (document.visibilityState !== 'visible') return
      loadNow()
      if (!realtime) timer = window.setInterval(loadNow, POLL_MS)
    }

    sync()
    document.addEventListener('visibilitychange', sync)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', sync)
    }
    // realtime が変わるたびにやり直す: つながったら 1 回読んで 30 秒ごとをやめ、切れたら 30 秒ごとに戻す
  }, [realtime])

  const unread = data?.unread_count ?? 0
  const list = data?.notifications ?? []

  const markAllRead = () => {
    if (unread === 0) return
    // 数字だけ 0 にする。一覧の「新着」の印は、いま開いているあいだは残す(どれが新しいかが分かるように)
    readAllNotifications().then(
      (res) => setData((prev) => (prev ? { ...prev, unread_count: res.unread_count } : prev)),
      () => {},
    )
  }

  return (
    // Indicator(数字の印)は Menu の外側に置く。Menu.Target の直下は、押せるボタンそのものにする
    <Indicator label={unread > 99 ? '99+' : unread} disabled={unread === 0} size={16} offset={5} color="red">
      <Menu position="bottom-end" width={320} withinPortal onOpen={markAllRead}>
        <Menu.Target>
          <ActionIcon
            variant="subtle"
            color="gray"
            // 押せる範囲を 44px にする
            size={44}
            radius="xl"
            aria-label={unread > 0 ? `お知らせ(未読 ${unread} 件)` : 'お知らせ'}
          >
            <IconBell size={20} aria-hidden />
          </ActionIcon>
        </Menu.Target>
        <Menu.Dropdown maw="calc(100vw - 24px)" mah={420} style={{ overflowY: 'auto' }}>
          <Menu.Label>お知らせ</Menu.Label>
          {list.length === 0 && (
            <Text size="sm" c="dimmed" px="sm" py="lg" ta="center">
              {failed && !data ? 'お知らせを読み込めませんでした' : data ? 'お知らせはまだありません' : '読み込んでいます…'}
            </Text>
          )}
          {list.map((notification) =>
            notification.item_id ? (
              <Menu.Item key={notification.id} component={Link} to={`/items/${notification.item_id}`}>
                <NotificationRow notification={notification} />
              </Menu.Item>
            ) : (
              <Menu.Item key={notification.id} component="div" style={{ cursor: 'default' }}>
                <NotificationRow notification={notification} />
              </Menu.Item>
            ),
          )}
        </Menu.Dropdown>
      </Menu>
    </Indicator>
  )
}
