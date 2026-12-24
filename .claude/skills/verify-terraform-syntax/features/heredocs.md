# Heredocs and templates

## Sub-features
JSON, YAML and shell inside heredocs, `${}` interpolation, `%{}` directives, `$${` escapes.

## How to get to it (user POV)
Write `<<JSON`, `<<YAML` or `<<BASH` and a body with `${var.x}`.

## Driving it with drive.js
Look at the two resources after `aws_iam_role_policy` in the sample screenshot. For `.hcl`, run the `terragrunt.hcl` command: injections come from a different root grammar there.

## Gotchas
The language is chosen by the tag name. Any other tag is shown as a string.
