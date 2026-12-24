# A non-.tf file: it opens as HCL and must highlight like Terraform.
terraform {
  source = "git::https://example.com/modules.git//vpc?ref=v1.0.0"
}

include "root" {
  path = find_in_parent_folders()
}

locals {
  env = "prod"
}

inputs = {
  name    = "vpc-${local.env}"
  subnets = [for i, cidr in ["10.0.1.0/24", "10.0.2.0/24"] : cidr if i < 2]

  policy = <<JSON
{ "Name": "${local.env}", "Enabled": true }
JSON
}
