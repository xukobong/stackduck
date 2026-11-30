# Design assets

- `DESIGN.md` (in this folder's parent) — tokens, type, and component rules.
- `concepts/` — design-exploration mockups (reference only; not shipped).

Marketing exports (logos, social covers, launch artwork) are generated, not
committed. They render from `public/` and the templates inside each script into
`output/` (git-ignored):

```sh
npm run brand:kit      # output/brand-kit — logos, covers, launch posts (+ editable HTML)
npm run brand:social   # output/social-kit-coming-soon
npm run brand:app      # output/brand-refresh + app icons/favicons in public/
```

The scripts drive a local Chrome via puppeteer-core; set `CHROME_PATH` if
Chrome isn't at its default location.
