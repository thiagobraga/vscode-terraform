# File types and language detection

## Sub-features
`.tf`, `.tfvars`, `.tofu`, `.tftest.hcl` open as Terraform. Other `.hcl` files open as HCL.

## How to get to it (user POV)
Open the file and read the language name in the status bar.

## Driving it with drive.js
`--file examples/terragrunt.hcl --language HCL`. The run fails if the status bar never shows that name.

## Gotchas
- `.tftpl`, `.terraformrc`, `.tfstate` and Markdown code blocks are not covered.
- The run profile has no other extensions, so it says nothing about conflicts with the HashiCorp extension.
