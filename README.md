# Xueqiang Xu's academic website

Adapted from Jon Barron's public academic website: https://jonbarron.info/.

## Adding a publication

Copy an existing `<tr>` in the Selected Publications table of `index.html` and
fill in the four styled parts: the `<papertitle>` link, `<span class="authors">`,
`<span class="venue">` (short form, e.g. `KDD 2026`, with an optional
`<span class="venue-note">` after it), and `<p class="links">`.

Thumbnails live in `images/<paper>/` as a pair — `<paper>.png` is at rest and
`<paper>-1.png` shows on hover. **Both must be 3:2 on a white ground**, since
they fill the frame edge to edge; a figure of any other aspect will letterbox
against the white. To convert a figure crop, trim its white margin, then pad it
back out to 3:2 with a uniform margin (~4.5% of the width per side).

## Adding a blog post

Posts live under `blog/`, one folder per post, and `blog/index.html` lists them
newest first. To add one, create `blog/<slug>/index.html` and copy an `<li>` in
the list on `blog/index.html`. The home page links to `blog/` from the row
under the bio.

The OPSE post (`blog/opse/`) is generated, so edit its sources instead of the
output. They are in `blog/_src/opse/`: `body.html` is the text, `style.css` the
styling, `interactive.js` the three interactive figures, and `build.js` holds
the numbers behind the charts and stitches everything into
`blog/opse/index.html`. Math in `body.html` is written as `\( ... \)` and
`$$ ... $$` and is rendered to HTML at build time, so the page loads no math
script. To rebuild:

```
cd blog/_src
npm install        # once; installs KaTeX
node opse/build.js
```

The build also refreshes `blog/assets/katex/`, the KaTeX stylesheet and fonts
shared by all posts. GitHub Pages skips underscore-prefixed folders, so
`blog/_src/` stays in the repo without being published.

## Adding a photo

Drop the full-size file into `images/photos/`, then regenerate the thumbnails:

```
module load python/anaconda3/2.12.0   # only needed on a machine without PIL
python3 -c "
from PIL import Image; import os
s, d = 'images/photos', 'images/photos/thumbs'
for f in os.listdir(s):
    p = os.path.join(s, f)
    if os.path.isfile(p) and f.lower().endswith(('.jpeg','.jpg','.png')):
        im = Image.open(p).convert('RGB')
        im.resize((round(im.width*340/im.height), 340), Image.LANCZOS).save(
            os.path.join(d, f), 'JPEG', quality=82, optimize=True, progressive=True)
"
```

Keep the originals under a 2000px long edge (quality 85) — the lightbox never
shows more than a screenful, and a straight-off-the-camera 9 MB file will not
load on a slow connection. The strip shows the 340px-tall thumbnail (`src`) and
links to that original (`href`): ten originals are 4.9 MB, the thumbnails are
300 KB. Then add one
`<a><img></a>` line to the `.photo-track` in the Photos section —
**twice**, once in each half of the list. The strip loops by sliding exactly one copy of itself, so the two halves
have to stay identical or the seam will jump. The second copy carries
`aria-hidden="true" tabindex="-1"` so screen readers and the tab key see each
photo once.

Any aspect ratio works: the strip fixes the height and lets the width follow, so
portrait, square, and landscape shots sit together without cropping.
