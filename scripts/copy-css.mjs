import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

mkdirSync('dist', { recursive: true });
// One sheet for a product to load: the area's own and the everyday pages'.
writeFileSync('dist/styles.css', readFileSync('src/styles.css', 'utf8') + readFileSync('src/everyday/everyday.css', 'utf8'));
// The public blog's own sheet (./public.css), so a reader-facing page never loads the admin screens' CSS.
copyFileSync('src/public/blog.css', 'dist/public.css');
