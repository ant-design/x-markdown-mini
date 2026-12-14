import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'dumi';

// public/ 下的手写资源不经过构建、URL 不带 hash，CDN 会按 max-age 缓存一个月。
// 用内容 hash 做查询参数，改了文件就换 URL，回访用户也能拿到新版本。
const asset = (file: string) => {
  const hash = createHash('md5')
    .update(readFileSync(join(__dirname, 'public', file)))
    .digest('hex')
    .slice(0, 8);
  return `/${file}?v=${hash}`;
};

export default defineConfig({
  outputPath: 'dist',
  publicPath: '/',
  favicons: ['/brand/x-markdown-mark.png'],
  links: [
    { rel: 'stylesheet', href: asset('site.css') },
    {
      rel: 'stylesheet',
      href: 'https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;500;600;700;750;800&display=swap',
    },
    { rel: 'stylesheet', href: '/katex.min.css' },
  ],
  metas: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
  scripts: [{ src: asset('site.js'), defer: true }],
  locales: [
    { id: 'zh-CN', name: '中文', suffix: '' },
    { id: 'en-US', name: 'English', suffix: '-en' },
  ],
  themeConfig: {
    name: 'x-markdown-mini',
    logo: '/brand/x-markdown-mark.png',
    nav: [
      { title: '在线体验', link: '/playground' },
      { title: '文档', link: '/docs/introduce' },
      { title: '更新日志', link: '/changelog' },
    ],
    socialLinks: {
      github: 'https://github.com/ant-design/x-markdown-mini',
    },
    sidebar: {
      '/docs': [
        {
          title: '',
          children: [
            { title: '介绍', link: '/docs/introduce' },
            { title: '代码示例', link: '/docs/code-examples' },
            { title: '流式渲染', link: '/docs/streaming' },
          ],
        },
        {
          title: '组件',
          children: [
            { title: '组件使用', link: '/docs/components' },
          ],
        },
        {
          title: '插件',
          children: [
            { title: '代码高亮', link: '/docs/plugins-code-highlight' },
            { title: '公式', link: '/docs/plugins-latex' },
            { title: '自定义插件', link: '/docs/plugins-custom' },
          ],
        },
      ],
    },
    footer: "",
    prefersColor: { default: 'light', switch: true },
    locales: {
      'en-US': {
        nav: [
          { title: 'Playground', link: '/playground' },
          { title: 'Docs', link: '/docs/introduce' },
          { title: 'Changelog', link: '/changelog' },
        ],
        sidebar: {
          '/docs': [
            {
              title: '',
              children: [
                { title: 'Introduction', link: '/docs/introduce' },
                { title: 'Code Examples', link: '/docs/code-examples' },
                { title: 'Streaming Rendering', link: '/docs/streaming' },
              ],
            },
            {
              title: 'A Components',
              children: [
                { title: 'Component Usage', link: '/docs/components' },
              ],
            },
            {
              title: 'B Plugins',
              children: [
                { title: 'Code Highlight', link: '/docs/plugins-code-highlight' },
                { title: 'Formula', link: '/docs/plugins-latex' },
                { title: 'Custom Plugin', link: '/docs/plugins-custom' },
              ],
            },
          ],
        },
      },
    },
  },
  resolve: {
    docDirs: ['docs'],
    atomDirs: [],
  },
  mfsu: false,
});
