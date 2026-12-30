import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import chapters from './src/data/chapters.json' with { type: 'json' };
import classes from './src/data/classes.json' with { type: 'json' };

// The combined site serves it from /fde (see ../scripts/build-site.mjs). Locally it's served from /.
const base = process.env.BASE_PATH ?? '/';
const prefix = base.replace(/\/$/, '');

// Transcripts are kept out of Git, so the published site is built without them.
const local = existsSync('./src/content/docs/classes/11-oct.md');

// Notes link to pages as /chapters/... so they work locally. When the site is
// served from a sub-path, add it to those links once the pages are built.
const baseLinks = {
  name: 'base-links',
  hooks: {
    'astro:build:done': ({ dir }) => {
      if (!prefix) return;
      const root = fileURLToPath(dir);
      for (const file of readdirSync(root, { recursive: true })) {
        if (!file.endsWith('.html')) continue;
        const path = join(root, file);
        writeFileSync(path, readFileSync(path, 'utf8').replaceAll('href="/chapters/', `href="${prefix}/chapters/`));
      }
    },
  },
};

export default defineConfig({
  site: process.env.SITE_URL ?? 'https://drake7.github.io',
  base,
  devToolbar: { enabled: false },
  integrations: [
    baseLinks,
    starlight({
      title: 'FDE Notes',
      // In the combined site, the header also links back to the other courses.
      ...(prefix === '/fde' ? { components: { SiteTitle: './src/components/SiteTitle.astro' } } : {}),
      customCss: ['@fontsource-variable/figtree', '@fontsource-variable/jetbrains-mono', './src/styles/site.css'],
      sidebar: [
        { label: 'Home', link: '/' },
        ...chapters.map((c, i) => ({
          label: `${i + 1}. ${c.title}`,
          collapsed: true,
          items: [{ autogenerate: { directory: `chapters/${c.slug}` } }],
        })),
        { label: 'Course and careers', slug: 'course' },
        { label: 'Glossary', slug: 'glossary' },
        ...(local
          ? [{
              label: 'Class transcripts',
              collapsed: true,
              items: classes.map((c) => ({ label: `${c.date.replace(' 2026', '')}: ${c.title}`, slug: `classes/${c.id}` })),
            }]
          : []),
      ],
    }),
  ],
});
