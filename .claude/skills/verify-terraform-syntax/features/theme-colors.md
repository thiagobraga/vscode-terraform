# Colors in each theme

## Sub-features
Block keywords, labels, attributes, map keys, references, functions, `for` expressions, meta-arguments, comments.

## How to get to it (user POV)
Open a `.tf` file and pick a theme with `Preferences: Color Theme`.

## Driving it with drive.js
Run with no options. One screenshot per theme shows all of `examples/sample.tf`.

## Gotchas
- Bracket colors come from VS Code's bracket pair colorization, not from the grammar.
- Nord has few colors, so several roles share one there.
- On a line after its `for`, `my_item.a.b` keeps the resource type color. This is a known limit.
