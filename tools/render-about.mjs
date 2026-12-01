import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_LOCALE, LOCALE_META, findMeta, localeDir, localePath } from '../src/i18n/meta.js'
import { messagesFor } from '../src/i18n/locales/index.js'
import { minifyHtml } from './minify-html.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const templateDir = join(root, 'templates')

export const SITE_URL = 'https://koix1024.github.io/Tangram-Game/'

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
    return map[c]
  })
}

// 每种语言一个页面：/about.html（简体中文）与 /<code>/about.html。
export function localeForAboutPath(pathname) {
  const match = /^\/(?:([^/]+)\/)?about\.html$/.exec(pathname)
  if (!match) return null
  const dir = match[1] || ''
  const meta = LOCALE_META.find((item) => localeDir(item.code) === dir)
  return meta ? meta.code : null
}

// 与 src/i18n/meta.js 的 matchLocale 规则一致，并在静态页中运行。
// 只有简体中文入口页会根据偏好跳转；其他语言页面是有意访问的，保持不动。
export function aboutLangScript(code) {
  const locales = Object.fromEntries(
    LOCALE_META.map((meta) => [meta.code, localeDir(meta.code) ? `${localeDir(meta.code)}/` : '']),
  )
  const isEntry = code === DEFAULT_LOCALE
  return `(function () {
  var KEY = 'tangram.lang';
  var PAGE = ${JSON.stringify(code)};
  var ENTRY = ${isEntry};
  var LOCALES = ${JSON.stringify(locales)};
  var CODES = Object.keys(LOCALES);
  function match(tag) {
    if (!tag) return null;
    var lower = String(tag).toLowerCase();
    for (var i = 0; i < CODES.length; i++) {
      if (CODES[i].toLowerCase() === lower) return CODES[i];
    }
    if (lower.indexOf('zh') === 0) return /hant|-tw|-hk|-mo/.test(lower) ? 'zh-TW' : 'zh-CN';
    var base = lower.split('-')[0];
    for (var j = 0; j < CODES.length; j++) {
      if (CODES[j].split('-')[0].toLowerCase() === base) return CODES[j];
    }
    return null;
  }
  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  var fromParam = match(new URLSearchParams(location.search).get('lang'));
  if (fromParam) {
    try { localStorage.setItem(KEY, fromParam); } catch (e) {}
  }
  if (!ENTRY) return;
  var target = fromParam || match(stored());
  if (!target) {
    var langs = navigator.languages || [navigator.language];
    for (var k = 0; k < langs.length && !target; k++) target = match(langs[k]);
  }
  if (target && target !== PAGE) location.replace('./' + LOCALES[target] + 'about.html');
})();`
}

function jsonLd(message, { canonical, htmlLang }) {
  const steps = [1, 2, 3, 4].map((i) => ({
    '@type': 'HowToStep',
    position: i,
    name: message(`about.howto.${i}.name`),
    text: message(`about.howto.${i}.text`),
  }))
  const questions = [1, 2, 3, 4, 5, 6].map((i) => ({
    '@type': 'Question',
    name: message(`about.faq.${i}.q`),
    acceptedAnswer: { '@type': 'Answer', text: message(`about.faq.${i}.a`) },
  }))
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: message('about.title'),
        description: message('about.description'),
        inLanguage: htmlLang,
        isPartOf: { '@id': `${SITE_URL}#website` },
        about: { '@id': `${SITE_URL}#game` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: message('app.name'), item: SITE_URL },
          {
            '@type': 'ListItem',
            position: 2,
            name: message('about.breadcrumb'),
            item: canonical,
          },
        ],
      },
      {
        '@type': 'HowTo',
        name: message('about.howto.name'),
        description: message('about.howto.desc'),
        totalTime: 'PT2M',
        step: steps,
      },
      {
        '@type': 'FAQPage',
        mainEntity: questions,
      },
    ],
  }
}

export async function renderAbout(code) {
  const meta = findMeta(code)
  if (!meta) throw new Error(`未知语言：${code}`)

  const html = readFileSync(join(templateDir, 'about.html'), 'utf8')
  const css = readFileSync(join(templateDir, 'about.css'), 'utf8')
  const messages = messagesFor(code)
  const fallback = messagesFor(DEFAULT_LOCALE)
  const message = (key) => {
    const value = messages[key] ?? fallback[key]
    if (value === undefined) throw new Error(`about 页面缺少文案：${key}（${code}）`)
    return value
  }

  const rootPath = localeDir(code) ? '../' : './'
  const canonical = SITE_URL + localePath(code, 'about.html')

  const alternates = [
    ...LOCALE_META.map(
      (item) =>
        `<link rel="alternate" hreflang="${item.htmlLang}" href="${SITE_URL}${localePath(item.code, 'about.html')}" />`,
    ),
    `<link rel="alternate" hreflang="x-default" href="${SITE_URL}about.html" />`,
  ].join('\n    ')

  const langLinks = LOCALE_META.map(
    (item) =>
      `<a href="${rootPath}${localePath(item.code, 'about.html')}?lang=${item.code}"${
        item.code === code ? ' aria-current="page"' : ''
      }>${escapeHtml(item.name)}</a>`,
  ).join(' ')

  const context = {
    htmlLang: meta.htmlLang,
    ogLocale: meta.ogLocale,
    canonical,
    root: rootPath,
    home: `${rootPath}?lang=${code}`,
    alternates,
    langLinks,
    langScript: aboutLangScript(code),
    aboutCss: css,
    ld: JSON.stringify(jsonLd(message, { canonical, htmlLang: meta.htmlLang }), null, 2),
  }

  const lookup = (key) => (key in context ? context[key] : message(key))

  const page = html.replace(
    /\{\{\{\s*([\w.-]+)\s*\}\}\}|\{\{\s*([\w.-]+)\s*\}\}/g,
    (match, raw, escaped) => (raw !== undefined ? lookup(raw) : escapeHtml(lookup(escaped))),
  )
  return minifyHtml(page)
}
