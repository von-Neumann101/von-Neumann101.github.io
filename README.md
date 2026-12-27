# Enquan Zhang — Academic Homepage & Research Blog

Personal academic website and bilingual (English / Chinese) research blog hosted free on GitHub Pages (`https://von-neumann101.github.io/`). Built with **Astro 6**, **Tailwind CSS 4**, **MDX**, **KaTeX**, and **TypeScript**.

## Highlights

- **Typography and themes** — The site serves Newsreader for the name and page titles, DM Sans for body text and navigation, and JetBrains Mono for code. Chinese text uses local system fonts. Both light and dark themes retain the blue accent.
- **Layerwise input geometry** — The homepage follows the three-layer example in *Layerwise Evolution of Input Geometry and Generative Behavior in Transformers*. Select a stage to pause, drag to rotate, or double-click to reset. Open the ƒx control to see the formulas and plots or swap the final two prompt blocks. The solid trace shows the selected order. The dashed trace shows its reversal.
  - The first three plots follow the block signs, their running mean, and the average of those means over the final quarter of the prompt. Both running means end at zero. Their averages have opposite signs. The next plot follows the readout slope on the reference O row over answer time.
  - The output compares the limiting densities of the V₊ minus V₋ count divided by √n for an n-token answer. The example fixes the query slope at τ = 40,000. Although both orders have identical one-token marginals, their limiting variances are about 0.302 and 0.071.
  - `src/components/manifold.ts` computes these profiles and wraps each one around a torus. The folds encode signed values, and the final tube thickness scales with the limiting standard deviation. The projection, display gains, smoothing at the input discontinuity and animation between stages are illustrative. `src/components/ManifoldEvolution.astro` plots the functions and controls playback. `public/manifold-stages.webp` provides stills for both block orders while WebGL 2 starts or when it is unavailable.
- **Homepage and publications** — The homepage lists public papers before Writing. Each paper title links to its project page. Writing lists each course once with its note count and links to the corresponding blog section. Standalone posts link directly to the article. The projects section and its navigation link appear when the project list has entries. Papers live under `/publications/` and `/papers/<slug>/` with `draft: true` support for double-blind review.
- **Bilingual Research Blog (`/blog/`)**: Markdown/MDX Content Collections, build-time KaTeX math (`remark-math` + `rehype-katex`), `<MathBox>` theorem/lemma callouts, dual-theme Shiki syntax highlighting with copy buttons, scroll-spy Table of Contents, series navigation, language filtering for bilingual collections, and RSS (`/rss.xml`).
- **Blog series** — Each series appears once as a large heading. Open it to browse and search its notes, or close it to return to all series. With a series open, the right-side shortcuts switch to another series. Existing links such as [CS336](https://von-neumann101.github.io/blog/#cs336) open the series directly. Without JavaScript, the native disclosure controls still reveal the notes.
- **Blog search** — Press `/` on the blog or try [FlashAttention](https://von-neumann101.github.io/blog/#q=FlashAttention). Search in Chinese or English, combine terms such as `CS336 算术强度`, or quote a phrase to skip bilingual expansion. Filter by series, use `↑` and `↓` to choose a note and drag the ruler to a passage. `Enter` opens the selected passage. The results link in the article restores the current selection.
- **Command palette and full-text search** — On pages other than Home, `⌘K` or `Ctrl+K` searches titles, keywords and actions immediately. The production build also searches public page text locally with Pagefind. The search module, WebAssembly and index load on demand.

## Local Development

```bash
npm ci
npm run dev       # Local dev server
npm run check     # Astro + TypeScript strict check
npm run build     # Static production build -> dist/
npm run preview   # Preview production build
```

## Site architecture

- **Navigation** uses Astro’s `clientPrerender` for marked links. Home and long notes wait for a tap or mouse press. On the blog, a document speculation rule lets browsers prefetch the HTML of a note or search result after a deliberate hover. Native cross-document transitions follow the motion preference, and ordinary links work without JavaScript.
- **First paint** uses inline styles on Home, Blog and Papers. Article pages share external styles across visits. `scripts/page-assets.mjs` follows static JavaScript imports for module preloads, skips math styles on notes without formulas, and prioritizes the first figure when it appears early in the text. Dynamic imports stay on demand.
- **Figures** are processed in `dist/` by `scripts/note-images.mjs`. OxiPNG runs in WebAssembly for transparent PNGs. Opaque PNGs and GIFs get lossless WebP alternatives with the original files as fallbacks. The build accepts smaller encodings only after comparing dimensions, decoded RGBA pixels and animation timing. A content-based cache in `.astro/note-images/` avoids repeated encoding. Cached images undergo the same checks. The source notes and originals in `public/notes/` stay untouched.
- **Graphics startup** selects one full-resolution poster from the original sheet according to motion preference. The full sheet is reserved for fallback states. A temporary worker with a 1×1 OffscreenCanvas starts WebGL on a first visit. The visible canvas stays on the page. With `KHR_parallel_shader_compile`, the page can respond to input while the driver links the shaders. WebGL 2 instancing reuses one row of indices for all 176 rows, retaining the original triangles, vertex order and 2× resolution.
- **Build and search** run through `npm run build`. After Astro renders the site, `scripts/build-site.mjs` checks canonical URLs, local links, anchors and command destinations, then indexes the main content of public pages. Pagefind uses one index for both languages in the command palette. Use `npm run preview` to test it. The development server keeps the instant title and command search.
  - A query of two characters or a single Han character starts loading Pagefind while the user types. The latest query wins. The build omits the optional Pagefind UI bundles because the command palette renders its own results.
  - The blog also has its own passage search in development and production. `scripts/blog-passages.mjs` records headings, text, code, image descriptions and TeX while rendering each note. The build verifies the links in `/search/blog-<version>.json` against the published HTML. On first search intent, the browser fetches this file and builds a bigram index in a worker. Queries stay in the browser. Edit the glossary in `src/search/terms.ts` to add bilingual terms.
- **Public metadata** at `/research.jsonld` connects the author’s public profile, papers, blog articles and projects. Its links use the configured site URL. The Pages workflow publishes the generated files without a live database or search service.
- **Math** uses the same remark and rehype plugins for Markdown and MDX. Keep both configuration paths in sync when upgrading Astro. The npm override makes `rehype-katex` render with the same KaTeX version that supplies `src/styles/math.css`. Mismatched versions can break subscript sizing and alignment.

## Updating Content

- **Profile, links, CV, and updates**: Edit `src/data/profile.ts`. Drop your PDF at `public/cv.pdf` and set `cv: '/cv.pdf'`.
- **Papers & double-blind staging**: Edit `src/data/papers.ts`. Set `draft: true` while a submission is under double-blind review; set `draft: false` to publish both its publication entry and its `/papers/<slug>/` project page.
- **Blog posts**: Add a `.md` or `.mdx` file under `src/content/blog/` with `lang: en` or `lang: zh`. Use `$...$` / `$$...$$` for KaTeX math and import `MathBox` from `../../components/mdx/MathBox.astro` for theorem/proof blocks.
- **Deployment**: Push to `main`. GitHub Actions (`.github/workflows/deploy.yml`) checks types, builds `dist/`, and deploys automatically to GitHub Pages.
