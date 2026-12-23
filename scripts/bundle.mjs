// Turns the engine, one adapter and any effects into a single file. Used by the build and by the website.

// "hit-stop" is called hitStop in code.
export const exportName = (name) => name.replace(/-(.)/g, (_, letter) => letter.toUpperCase())

// The first line of every copy. It tells people where the code came from and how old it is.
export const banner = ({ version, repo }) =>
  `// JuiceJar ${version}, MIT license. ${repo ? `https://github.com/${repo}` : 'Free effects for browser games.'}\n`

// The address of the website, for example https://juicejar.github.io/juicejar/
export function homeOf(repo) {
  const [owner, name] = repo.split('/')
  return `https://${owner.toLowerCase()}.github.io/${name}/`
}

// One setting in one sentence, for every text that AI tools and code editors get.
export const explain = ({ value, min, max, about }) =>
  `${about}. Default ${JSON.stringify(value)}${min === undefined ? '' : `, from ${min} to ${max}`}.`

const withoutImports = (code) => code.replace(/^import .*\n+/gm, '').trim()

export function bundle({ core, adapter, effects }) {
  const parts = Object.entries(effects).map(([name, code]) => {
    const body = withoutImports(code).replace(/^export default /m, 'return ')
    return `export const ${exportName(name)} = (() => {\n${body}\n})()`
  })
  const list = `export const effects = [${Object.keys(effects).map(exportName).join(', ')}]`
  return `${[core.trim(), withoutImports(adapter), ...parts, list].join('\n\n')}\n`
}
