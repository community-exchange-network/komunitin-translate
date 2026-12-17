import { test, expect } from '@playwright/test'
import { publish, verify } from '../worker/github'
import { invalid, guidelines, supported } from '../src/shared'

const originalFetch = globalThis.fetch
test.afterEach(() => {
  globalThis.fetch = originalFetch
})

function github(withPR = false) {
  const writes: { path: string; method: string; body: any }[] = []
  const pr = {
    number: 31,
    url: 'https://example.test/31',
    headRefName: 'translate/ca/aaa000111222',
    headRefOid: 'previous',
    isCrossRepository: false,
    baseRefName: 'master',
  }
  globalThis.fetch = async (input, init) => {
    const path = String(input)
      .replace('https://api.github.com/', '')
      .replace('repos/community-exchange-network/komunitin/', '')
    const body = JSON.parse(String(init?.body || '{}'))
    if (path === 'graphql') {
      if (body.query.includes('defaultBranchRef')) {
        const second = body.variables.cursor === 'next'
        return Response.json({
          data: {
            repository: {
              defaultBranchRef: { name: 'master', target: { oid: 'main-head' } },
              pullRequests: {
                pageInfo: { hasNextPage: !second, endCursor: 'next' },
                nodes: second
                  ? withPR
                    ? [pr]
                    : []
                  : [
                      { ...pr, isCrossRepository: true },
                      { ...pr, headRefName: 'translate/ca-es/000' },
                    ],
              },
            },
          },
        })
      }
      expect(body.query).toContain(
        (withPR ? 'previous' : 'main-head') + ':app/src/i18n/flavors/ces/ca/index.json',
      )
      return Response.json({
        data: {
          repository: {
            f0: { text: JSON.stringify({ offers: 'Ofertes', anotherKey: 'Existing' }) },
            f3: withPR ? { text: '{"send":"He rebut"}' } : null,
          },
        },
      })
    }
    if (path.startsWith('git/commits/')) return Response.json({ tree: { sha: 'parent-tree' } })
    writes.push({ path, body, method: String(init?.method) })
    switch (path) {
      case 'git/trees':
        return Response.json({ sha: 'new-tree' })
      case 'git/commits':
        return Response.json({ sha: '00112233445566778899' })
      case 'git/refs':
      case 'git/refs/heads/' + pr.headRefName:
        return Response.json({})
      case 'pulls':
        return Response.json({ html_url: pr.url, number: pr.number })
      default:
        throw Error('Unexpected request ' + path)
    }
  }
  return writes
}
test('first publication creates just one draft and preserves unrelated translations', async () => {
  const writes = github()
  const result = await publish(
    'ca',
    {
      'index.offers': { base: 'Ofertes', value: 'Propostes' },
      'ces.send': { base: '', value: 'He rebut' },
      'cesAdmin.move': { base: '', value: 'Registra' },
    },
    'translator',
    'fixture',
  )
  expect(writes.map((r) => r.path)).toEqual(['git/trees', 'git/commits', 'git/refs', 'pulls'])
  const tree = writes[0].body.tree
  expect(tree.map((f: any) => f.path)).toEqual([
    'app/src/i18n/ca/index.json',
    'app/src/i18n/flavors/ces/ca/index.json',
    'app/src/i18n/flavors/ces/ca/admin.json',
  ])
  expect(JSON.parse(tree[0].content)).toEqual({ offers: 'Propostes', anotherKey: 'Existing' })
  expect(JSON.parse(tree[1].content)).toEqual({ send: 'He rebut' })
  expect(writes[1].body.parents).toEqual(['main-head'])
  expect(writes[1].body.message).toContain('@translator')
  expect(writes[3].body).toMatchObject({ base: 'master', draft: true, head: 'translate/ca/001122334455' })
  expect(result.state.pr?.number).toBe(31)
})
test('another contributor fast-forwards the existing draft and keeps the first change', async () => {
  const writes = github(true)
  const result = await publish(
    'ca',
    { 'ces.receive': { base: '', value: 'He proporcionat' } },
    'someone',
    'fixture',
  )
  expect(result.state.pr?.number).toBe(31)
  expect(writes[1].body.parents).toEqual(['previous'])
  expect(writes.map((w) => w.path)).toEqual([
    'git/trees',
    'git/commits',
    'git/refs/heads/translate/ca/aaa000111222',
  ])
  expect(writes[2]).toMatchObject({ method: 'PATCH', body: { force: false } })
  expect(JSON.parse(writes[0].body.tree[0].content)).toEqual({
    send: 'He rebut',
    receive: 'He proporcionat',
  })
})
test('a concurrent change stops the entire publication and an identical edit is a no-op', async () => {
  const writes = github(true)
  const result = await publish(
    'ca',
    { 'ces.send': { base: '', value: 'Una altra' }, 'ces.receive': { base: '', value: 'He proporcionat' } },
    'translator',
    'fixture',
  )
  expect(result.conflicts).toEqual(['ces.send'])
  expect(result.state.values['ces.send']).toBe('He rebut')
  await publish('ca', { 'ces.send': { base: '', value: 'He rebut' } }, 'translator', 'fixture')
  expect(writes).toEqual([])
})
test('rejects invalid keys, paths, syntax and placeholder loss', () => {
  expect(() => verify({ 'foo.bar': { base: '', value: 'x' } })).toThrow()
  expect(() => verify({ 'index.offers': { base: '', value: '<b>x</b>' } })).toThrow()
  expect(supported('../es')).toBe(false)
  expect(supported('en-us')).toBe(false)
  expect(supported('pt-br')).toBe(true)
  expect(invalid('index.nOffers', 'Keine | Eine')).toContain('plural')
  expect(invalid('index.checkThisNeed', 'Consulta')).toContain('placeholders')
  expect(guidelines('ca', { 'cesAdmin.move': 'Registra', 'admin.move': 'Moure' }, true)).toContainEqual({
    word: 'Record',
    use: 'Registra',
    avoid: 'Moure',
  })
})
