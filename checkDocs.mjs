// Checks the references to and between the documents: `node checkDocs.mjs`, see readme-development.md, "Which document
// has what". It needs no packages. It finds:
// - links to files that don't exist (upper and lower case matter, also on Windows),
// - references to headings that don't exist, like: see [X.md](X.md), "Heading", or in a comment: see X.md, "Heading",
// - names in the "In code" columns and the text of domain-model.md that are not in the code. Single letters are
//   variables of formulas and not checked, and neither are Git tags, written as: Git tag `x`. (The checkout of GitHub
//   Actions has no tags to compare them with.)
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\0')
  .filter((file) => file && existsSync(file))
const paths = new Set(files)
for (const file of files) {
  for (let dir = posix.dirname(file); dir !== '.'; dir = posix.dirname(dir)) paths.add(dir)
}

const read = (file) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
/** The text on one line, so that references can be found across line breaks. */
const joined = (text) => text.replace(/\s+/g, ' ')

const docs = files.filter((file) => file.endsWith('.md'))
const headings = new Map(
  docs.map((doc) => [doc, new Set([...read(doc).matchAll(/^#+ +(.+?) *$/gm)].map((match) => match[1]))]),
)

const problems = []
let links = 0
let references = 0

/** Checks that [doc] has all the headings quoted in [quotes], for example: "A" and "B". */
function checkHeadings(from, doc, quotes) {
  for (const [, heading] of (quotes ?? '').matchAll(/"([^"]+)"/g)) {
    references++
    if (!headings.get(doc)?.has(heading)) problems.push(`${from}: no heading "${heading}" in ${doc}`)
  }
}

const QUOTES = '"[^"]+"(?: and "[^"]+")*'

for (const doc of docs) {
  const text = joined(read(doc))
  for (const [, url, quotes] of text.matchAll(new RegExp(`\\]\\(([^)#]+)\\)(?:, (${QUOTES}))?`, 'g'))) {
    if (/^\w+:/.test(url)) continue
    links++
    const target = posix.join(posix.dirname(doc), decodeURI(url)).replace(/\/$/, '')
    if (!paths.has(target)) problems.push(`${doc}: broken link to ${url}`)
    else checkHeadings(doc, target, quotes)
  }
  // A heading without a document is one of the same document.
  for (const [, quotes] of text.matchAll(new RegExp(`\\bsee (${QUOTES})`, 'g'))) checkHeadings(doc, doc, quotes)
}

// Comments name the documents by their path from the root of the repository.
const code = files.filter((file) => /\.(kts?|tsx?|mjs|ya?ml|sh)$/.test(file) && file !== 'checkDocs.mjs')
for (const file of code) {
  const text = joined(read(file).replace(/\n\s*(?:\*(?!\/)|\/\/|#)/g, ' '))
  for (const [, doc, quotes] of text.matchAll(new RegExp(`([\\w./-]+\\.md)\\b(?:, (${QUOTES}))?`, 'g'))) {
    links++
    if (!paths.has(doc)) problems.push(`${file}: there is no ${doc}`)
    else checkHeadings(file, doc, quotes)
  }
}

const source = code.filter((file) => /^(domain|pipeline|web)\/src\//.test(file)).map(read).join('\n')
const names = [...read('domain-model.md').matchAll(/(Git tag\s+)?`([^`\n]+)`/g)]
  .filter(([, gitTag]) => !gitTag)
  .flatMap((match) => match[2].split('.'))
  .filter((name) => name.length > 1)
for (const name of new Set(names)) {
  if (!new RegExp(`\\b${name.replace(/\W/g, '\\$&')}\\b`).test(source)) {
    problems.push(`domain-model.md: no \`${name}\` in the code`)
  }
}

for (const problem of problems) console.error(problem)
console.log(`${links} links, ${references} references to headings, ${names.length} names: ${problems.length} problems`)
process.exitCode = problems.length > 0 ? 1 : 0
