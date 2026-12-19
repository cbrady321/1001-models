# 1001 models

The working models behind articles on [Thousand and One](https://thousandandone.substack.com). Each article's charts are snapshots; the model is the real thing, so you can put in your own numbers and check every assumption.

Each model lives in its own folder, with its explorer page, its source and a README. GitHub Pages serves the explorers at `https://cbrady321.github.io/1001-models/<folder>/`.

| Model | Article | Explorer |
|---|---|---|
| [rust-porting](rust-porting/) | *Rust is the New Python* | [open](https://cbrady321.github.io/1001-models/rust-porting/) |

## Adding a model

1. Make a folder named for the model, in lower case with hyphens.
2. Put its built page at `<folder>/index.html`. It must stand alone: no server, and nothing it needs from outside except fonts.
3. Put the source beside it, with a README saying what it models, how to run it and where it falls short.
4. Add a row to the table above and a card to `index.html`.
