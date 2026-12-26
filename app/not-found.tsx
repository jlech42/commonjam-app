import CommonJam from '@/components/jam/site'
import { readSnapshot } from '@/lib/server/page'

export default async function NotFound() {
  const { initial, time } = await readSnapshot()
  return <CommonJam initial={initial} path="/not-found" time={time} />
}
