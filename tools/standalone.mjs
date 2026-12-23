// Bundle a self-contained local solo copy. Hosted play uses the original files.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const read = (file) => readFileSync(file, 'utf8')
const embed = (file, type) => 'data:' + type + ';base64,' + readFileSync(file).toString('base64')
const fonts = read('styles.css').replace(
  /url\((assets\/fonts\/[\w-]+\.woff2)\)/g,
  (_, file) => 'url(' + embed(file, 'font/woff2') + ')',
)
const models = Object.fromEntries(
  readdirSync('assets/models')
    .filter((f) => f.endsWith('.mesh'))
    .map((f) => [f.slice(0, -5), embed('assets/models/' + f, 'application/octet-stream')]),
)
const script = execFileSync(
  'esbuild',
  ['js/main.js', '--bundle', '--minify', '--format=iife', '--platform=browser'],
  { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 },
)
const notices = ['js/vendor', 'assets/fonts']
  .flatMap((dir) =>
    readdirSync(dir)
      .filter((f) => f.endsWith('-LICENSE'))
      .map((f) => read(dir + '/' + f)),
  )
  .join('\n')
const html = read('index.html')
  .replace(
    /<link rel="stylesheet" href="styles\.css(?:\?[^"]*)?" \/>/,
    () => '<style>' + fonts + '</style>',
  )
  .replace(
    /<script type="module" src="js\/main\.js(?:\?[^"]*)?"><\/script>/,
    () =>
      '<script>window.embeddedMeshes=' +
      JSON.stringify(models) +
      ';\n' +
      script +
      '\n</script>\n<!--\n' +
      notices.replaceAll('--', '—') +
      '\n-->',
  )
if (!html.includes('window.embeddedMeshes=') || !html.includes('<style>'))
  throw Error('Missing bundle slot in index.html')
writeFileSync("JMR's DOOM.html", html)
