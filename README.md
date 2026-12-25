# Purr

**Stroke it: https://blood-playground.vercel.app/purr/**

![A silver tabby with green eyes](docs/cat.jpg)

A cat you can stroke in the browser, drawn hair by hair. The shape, coat, behaviour and shaders are written in [Blood](https://blood-lang.org) and compiled to WebAssembly. A small JavaScript file passes the results to WebGL2. There is no 3D library, and there are no model or picture files. The purr is a recording of a real cat.

## Using it

- Stroke the cat by dragging on it. It leans in, half closes its eyes and purrs, and stops soon after you do.
- Drag beside it to look around. Scroll or pinch to move closer.
- **Menu** has the view, a yawn, a toothy snarl, five coats, the light, the wind and the purr's volume. Drag the wind dial to aim it; further from the middle blows harder. Turn the light down to see the pupils open and the eyes shine.

## Building

Needs Blood 0.0.22 and `lld`.

    ./build.sh
    python3 -m http.server 8151 -d dist

Tests: `node tests/shape.mjs`, `node tests/life.mjs`

## How it works

| File | What it does |
| --- | --- |
| `cat/shape.blood` | The body as blended solids, in centimetres |
| `cat/mesh.blood` | Turns that into triangles, and roots the hairs on them |
| `cat/coat.blood` | Hair direction, length and thickness, and the tabby pattern |
| `cat/parts.blood` | Eyes, lid rims, whiskers and floor shade |
| `cat/pick.blood` | Chooses each frame which patches of hair to draw, and how densely |
| `cat/mouth.blood` | Teeth, gums, tongue, lining and lips |
| `cat/life.blood` | Watching, blinking, pupils, ears, tail and petting, yawning |
| `cat/shaders.blood` | All the drawing code |
| `web/purr.mp3` | The purr, a recording |

**Fur.** 300,000 roots on a computer, 120,000 on a phone, kept in patches of 64 neighbours. Each frame finds the patches in view and grows more hairs from each root as you move closer, up to about 600,000 on a computer and 300,000 on a phone. Where that is too few, each one is drawn as a bundle of finer ones. A few are long guard hairs, more are thinner awn hairs, and the rest are fine, crimped, paler down that fills the gaps underneath. They lie close to the skin, so the coat looks sleek. The lighting follows measured fur, whose wide core scatters light and makes it look softer than human hair.

**Mouth.** All 30 adult teeth: on each side three incisors, a canine, three premolars and a molar above, and three, one, two and one below. The jaw turns on a hinge, the lips part in front of their corners, and the cheeks stretch behind them with their hair following. In a yawn the tongue pushes out over the lower teeth and rolls its tip up, while the eyes squeeze shut and the ears go back.

**Eyes.** The iris sits behind a clear dome that bends the view of it, so it shifts as you move round. The pupil is a slit in bright light and round in the dark, when the layer behind the retina shines back.

**Wind.** Gusts travel across the coat. Each hair lies over along the skin, lifts when the wind blows against the way it grows, and keeps its length. Whiskers bend, ears go back, and the cat squints into it.

**Purr.** One recording is cut into six breaths out and six in. The page pairs them afresh each time, never repeats either of the last two, and varies their speed and loudness a little. It swells as you keep stroking, fades when your hand leaves, and is silent within two seconds. The chest moves in time.

**Slow devices.** The page watches its own frame rate, and draws fewer, wider hairs if it has to, and fewer pixels only after that.

## Purr recording

[Cat purr](https://bigsoundbank.com/cat-purr-s0436.html) by Joseph Sardin, a male cat recorded about 10 cm from the muzzle, released as CC0. It is raised by 7 dB with its peaks held back, and rumble below 25 Hz is removed. Its pulses run at 23 to 27 a second. Which half of each breath is in and which is out is a guess.

## Sources

- [Physically accurate fur reflectance](https://sites.cs.ucsb.edu/~lingqi/publications/paper_fur.pdf) and [its faster follow-up](https://cseweb.ucsd.edu/%7Eravir/lingqi_fur2.pdf)
- [Anterior chamber depth in cats](https://pubmed.ncbi.nlm.nih.gov/12641837)
- [Cat teeth](https://www.dvm360.com/view/tighten-your-dentistry-knowledge-proceedings-0)
- [Guard hair](https://en.wikipedia.org/wiki/Guard_hair), [awn hair](https://en.wikipedia.org/wiki/Awn_hair) and [the coat's layers](https://www.catwatchnewsletter.com/features/the-many-faces-of-fur/)
- [Tabby patterns](https://cfa.org/cat-talk/domestic-cat-patterns-2-tabby/) and [cat hairs](https://www.msdvetmanual.com/multimedia/table/feline-hairs)

Hair counts, hair widths and lengths, tooth sizes, how far the jaw opens and whisker lengths are estimates made by eye.
