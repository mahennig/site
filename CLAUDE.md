# markushennig.com: working notes

Static site on GitHub Pages (plain HTML, no generator). Articles live in `blog/<slug>/index.html`, styles in `assets/css/style.css`.

## Workflow

- One feature branch per change, then a pull request. Never commit to `main` directly.
- Commits go under Markus Hennig's name.
- Add a new article to `blog/index.html`, `index.html`, `feed.xml`, `sitemap.xml`, `llms.txt` and the "Read next" block of related articles.

## Every new article ships with

1. **1–2 inline SVG diagrams** (timeline, flow, comparison), built as described below.
2. **A cover image prompt**, always handed to Markus in the reply, so he can generate the image. Use the template below.
3. **Alt text** for every image.
4. **An Open Graph image** (`python3 tools/og.py "<title>" "<section>" assets/img/og/<slug>.png`) plus the `og:image` meta tags, as in the existing articles.

## Diagram rules

- Inline `<svg>`, never `<img>`, so colours follow dark/light mode.
- Markup (indent 8 spaces inside `.prose`):

```html
<figure class="figure" id="fig-<slug>-<name>">
  <div class="figure-scroll" tabindex="0" role="region" aria-label="<name>, scrollable">
    <svg class="fig" viewBox="0 0 600 <h>" role="img" aria-labelledby="<id>-t <id>-d">
      <title id="<id>-t">Short title</title>
      <desc id="<id>-d">Full description of what the diagram shows.</desc>
      ...
    </svg>
  </div>
  <figcaption>Source and caveats.</figcaption>
</figure>
```

- `viewBox` is always 600 wide. Text is 14px (`.fig-sm` = 12px). The SVG has a minimum width of 34rem and scrolls on phones.
- Colours only through classes from `style.css`: `fig-muted`, `fig-on-accent`, `fig-axis`, `fig-rule`, `fig-leader`, `fig-bracket`, `fig-node`, `fig-node-hot`, `fig-box`, `fig-box-hot`, `fig-box-dash`, `fig-box-ring`. No hard-coded colours.
- Meaning never rests on colour alone: pair it with a label or a symbol.
- Use only numbers and dates that appear in the article text. Time axes are to scale or labelled "schematic, not measured".
- The figcaption names the source and any caveat.
- Reference implementations: the four figures in the first three articles.

## Cover image prompt template

Fill in the subject, keep the rest. Output is 16:9, saved as WebP in `assets/img/<slug>/`.

> Minimalist dark editorial illustration, <one concrete metaphor for the article>, accent colour lime green (#d7ff3a), near-black background #0d0d0b, subtle dot grid, flat vector, generous empty space, no text, no logos, no real brands.

Reply format for every new article: the prompt in a code block, followed by a suggested file name and alt text.
