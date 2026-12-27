# VO-2SS brand kit

Open [index.html](index.html) in a browser to see everything: the idea, voice, logo, colours, type, icons and
charts. It works without internet.

- **Web page or app screen:** load `tokens.css` and use the names in it, such as `var(--vo-ink)`. Dark is
  the main look. Put `data-theme="light"` on `<html>` for light.
- **Other tools:** `tokens.json` has the same values. If you change one file, change the other too.
- **Logo:** use the files in `logo/`. Under 40 pixels, use `mark-small-…`. For the moving mark, put
  `<canvas data-vo-mark></canvas>` on the page and load `logo/motion.js`. It stands still for people who ask
  for less movement. `mark-motion.webp` is the same movement as a picture.
- **The orange-red (`signal`) marks what is measured now, and nothing else.**

The fonts in `fonts/` are Hanken Grotesk and DM Mono, both under the SIL Open Font License. The licences are
next to the files. Everything else falls under the [MIT licence](../../../../LICENSE) of this project.
