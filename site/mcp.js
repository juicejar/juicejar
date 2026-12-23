// Answers AI tools at one web address, so people can say "show me the JuiceJar effects" (MCP server).
// It runs on Cloudflare. It keeps nothing and changes nothing: every answer comes from the files next to it.
import { explain, homeOf } from './bundle.js'
import { projects, promptForAi } from './copy.js'
import { effects } from './juicejar.js'
import sources from './sources.js'

const HOME = homeOf(sources.repo)
const NOW = '2026-07-28'
const OLDER = ['2025-11-25', '2025-06-18', '2025-03-26']
const INFO = { name: 'juicejar', title: 'JuiceJar', version: sources.version }
const HELP = 'Free visual effects for browser games, websites and videos. Call list_effects first and show the person the preview links, so they can see an effect before they pick it. Then call get_effects.'
const CACHE = { ttlMs: 3_600_000, cacheScope: 'public' } // one hour, because a new effect only arrives with a new version
const READ_ONLY = { readOnlyHint: true, openWorldHint: false }

const TOOLS = [
  {
    name: 'list_effects',
    title: 'See all effects',
    description: 'Lists every JuiceJar effect with a link to a live preview and its settings.',
    inputSchema: { type: 'object', additionalProperties: false },
    annotations: READ_ONLY,
  },
  {
    name: 'get_effects',
    title: 'Get effects for a project',
    description: 'Tells you how to add effects to a project: what to download and how to use it. To update a project, call it again and replace the files.',
    inputSchema: {
      type: 'object',
      properties: {
        effects: { type: 'array', minItems: 1, items: { type: 'string', enum: effects.map((effect) => effect.name) }, description: 'The effects the person picked' },
        project: { type: 'string', enum: projects, description: 'What the person is making: a game on a 2D canvas, a game with Three.js, a website, or a video drawn on a canvas' },
        include_code: { type: 'boolean', description: 'Set this to true only if you cannot download files. Then the answer holds the full code.' },
      },
      required: ['effects', 'project'],
      additionalProperties: false,
    },
    annotations: READ_ONLY,
  },
]

const say = (text, isError = false) => ({ content: [{ type: 'text', text }], isError })

const describe = ({ name, about, params }) =>
  `${name}: ${about}\n  See it: ${HOME}#${name}\n${Object.entries(params).map(([key, setting]) => `  - ${key}: ${explain(setting)}`).join('\n')}`

const ANSWERS = {
  list_effects: () => say(effects.map(describe).join('\n\n')),
  get_effects({ effects: names = [], project, include_code: withCode = false }) {
    if (!projects.includes(project)) return say(`project must be one of these: ${projects.join(', ')}`, true)
    const picks = [...new Set([names].flat())].map((name) => ({ effect: effects.find((effect) => effect.name === name), values: {} }))
    if (!picks.length || picks.some(({ effect }) => !effect)) return say(`Pick from these effects: ${effects.map((effect) => effect.name).join(', ')}`, true)
    return say(promptForAi(picks, project, { withCode }))
  },
}

const json = (status, body) => new Response(JSON.stringify({ jsonrpc: '2.0', ...body }), { status, headers: { 'content-type': 'application/json' } })
const refuse = (status, id, code, message, data) => json(status, { id, error: { code, message, data } })

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response(`This address is for AI tools. People find JuiceJar at ${HOME}\n`, { status: 405, headers: { allow: 'POST' } })
    const message = await request.json().catch(() => undefined)
    if (message === undefined) return refuse(400, null, -32700, 'This is not JSON.')
    if (typeof message?.method !== 'string') return refuse(400, null, -32600, 'Send one message with a method.')
    const { id, method } = message
    const params = message.params ?? {}
    if (id === undefined) return new Response(null, { status: 202 }) // only a note, nobody waits for an answer

    // Since July 2026 every message says which version it speaks. Older tools say it once, in initialize.
    const version = params._meta?.['io.modelcontextprotocol/protocolVersion']
    const isNew = version !== undefined
    if (isNew) {
      const header = (name) => request.headers.get(name)
      const matches = header('mcp-protocol-version') === version && header('mcp-method') === method && (method !== 'tools/call' || header('mcp-name') === params.name)
      if (!matches) return refuse(400, id, -32020, 'The headers do not match the message.')
      if (version !== NOW) return refuse(400, id, -32022, 'Unsupported protocol version', { supported: [NOW], requested: version })
    }
    const answer = (result, extra) => json(200, { id, result: isNew ? { resultType: 'complete', ...result, ...extra } : result })

    if (method === 'tools/list') return answer({ tools: TOOLS }, CACHE)
    if (method === 'tools/call') {
      if (!Object.hasOwn(ANSWERS, params.name)) return refuse(isNew ? 400 : 200, id, -32602, `There is no tool called ${params.name}.`)
      return answer(ANSWERS[params.name](params.arguments ?? {}))
    }
    if (isNew && method === 'server/discover') return answer({ supportedVersions: [NOW], capabilities: { tools: {} }, serverInfo: INFO, instructions: HELP }, CACHE)
    if (!isNew && method === 'initialize') {
      return answer({ protocolVersion: OLDER.includes(params.protocolVersion) ? params.protocolVersion : OLDER[0], capabilities: { tools: {} }, serverInfo: INFO, instructions: HELP })
    }
    if (!isNew && method === 'ping') return answer({})
    return refuse(isNew ? 404 : 200, id, -32601, `Unknown method ${method}.`)
  },
}
