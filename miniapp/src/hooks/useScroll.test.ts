import { expect, it, vi } from 'vitest'
vi.mock('vue', async (importOriginal) => ({ ...await importOriginal<typeof import('vue')>(), onMounted: vi.fn() }))
import { useScroll } from './useScroll'
it('refresh replaces an in-flight next page and discards its stale result', async () => {
  let oldResolve!: (value: string[]) => void
  const fetchData = vi.fn().mockResolvedValueOnce(['one', 'two']).mockImplementationOnce(() => new Promise<string[]>(resolve => { oldResolve = resolve })).mockResolvedValueOnce(['new-one', 'new-two'])
  const scroll = useScroll<string>({fetchData, pageSize:2})
  await scroll.refresh()
  const old = scroll.loadMore()
  await scroll.refresh()
  oldResolve(['three', 'four'])
  await old
  expect(scroll.list.value).toEqual(['new-one', 'new-two'])
  expect(fetchData.mock.calls.map(call => call[0])).toEqual([1, 2, 1])
})
