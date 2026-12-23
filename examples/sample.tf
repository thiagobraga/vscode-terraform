# Highlighting sample: every construct the grammar should handle.
// Double slash comment
/* Block comment
   over two lines */

terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
  backend "s3" {
    bucket = "tf-state"
    key    = "prod/terraform.tfstate"
  }
}

provider "aws" {
  alias  = "west"
  region = "us-west-2"
}

variable "tags" {
  type        = map(string)
  default     = {}
  description = "Common tags"
  sensitive   = false
  nullable    = false
}

variable "servers" {
  type = map(object({
    size    = number
    enabled = optional(bool, true)
    zones   = list(string)
    extra   = any
  }))

  validation {
    condition     = alltrue([for s in var.servers : s.size > 0])
    error_message = "Size must be positive."
  }
}

locals {
  prefix  = "app-${terraform.workspace}"
  numbers = [0, -1, 3.14, 6.02e23]
  nothing = null
  math    = (10 - local.base) * 2 / 4 % 3
  logic   = !var.debug && (var.count_of >= 1 || var.count_of != 0)
  pick    = var.debug ? "on" : "off"
  negated = -var.offset
  names   = var.instances[*].name
  first   = var.instances[0].id
  escaped = "quote \" tab \t newline \n unicode \u00e9"
  literal = "not $${interpolated} and not %%{directive}"
  nested  = "a ${join(",", [for k, v in var.tags : "${k}=${v}"])} b"

  by_zone = {
    for name, server in var.servers :
    server.zones[0] => name...
    if server.enabled
  }

  flat = flatten([
    for net in var.networks : [
      for sub in net.subnets : {
        network = net.name
        subnet  = sub.cidr
      }
    ]
  ])

  keys = {
    Name                              = "SELECT"
    "quoted.key"                      = true
    "$schema"                         = "https://example.com/schema.json"
    "kubernetes.io/cluster/${var.id}" = "owned"
    (var.dynamic_key)                 = 1
    colon : "also valid"
    /* inline */ after_comment = 2
  }
}

data "aws_ami" "ubuntu" {
  most_recent = true
  filter {
    name   = "name"
    values = ["ubuntu/images/*"]
  }
}

resource "aws_instance" "web" {
  for_each   = { for k, v in var.servers : k => v if v.enabled }
  provider   = aws.west
  depends_on = [aws_vpc.main, module.vpc]

  ami    = data.aws_ami.ubuntu.id
  name   = "${local.prefix}-${each.key}"
  subnet = module.vpc.subnets[0]
  vpc_id = aws_vpc.main.id
  index  = count.index
  path   = "${path.module}/files"
  zone   = provider::aws::arn_parse(var.arn).region
  upper  = core::upper(self.id)

  dynamic "ebs_block_device" {
    for_each = var.disks
    iterator = disk_item
    content {
      size = disk_item.value.size * 2
    }
  }

  lifecycle {
    create_before_destroy = true
    ignore_changes        = [ami]

    precondition {
      condition     = can(regex("^ami-", data.aws_ami.ubuntu.id))
      error_message = "Bad AMI."
    }
  }

  provisioner "local-exec" {
    command = "echo ${self.private_ip}"
  }
}

resource "aws_iam_role_policy" "json" {
  policy = <<JSON
{
  "Version": "2012-10-17",
  "Statement": [{ "Effect": "Allow", "Resource": "${aws_instance.web.arn}" }]
}
JSON
}

resource "aws_launch_template" "scripts" {
  user_data = <<-BASH
    #!/bin/bash
    set -euo pipefail
    echo "${var.message}" > "$${HOME}/motd"
    %{for host in var.hosts~}
    echo ${host}
    %{endfor~}
  BASH

  config = <<-YAML
    name: ${local.prefix}
    replicas: 3
    enabled: true
  YAML

  plain = <<-END-OF-FILE
    %{ if var.debug }debug ${upper(self.id)}%{ else }quiet%{ endif }
  END-OF-FILE
}

ephemeral "random_password" "db" {
  length = 16
}

module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "5.1.0"
  count   = var.create ? 1 : 0

  providers = {
    aws.src = aws.west
  }

  password = ephemeral.random_password.db.result
}

import {
  to = aws_instance.web["a"]
  id = "i-1234567890"
}

moved {
  from = aws_instance.old
  to   = aws_instance.web
}

removed {
  from = aws_instance.legacy
  lifecycle {
    destroy = false
  }
}

check "health" {
  data "http" "site" {
    url = "https://example.com"
  }
  assert {
    condition     = data.http.site.status_code == 200
    error_message = "Site is down."
  }
}

output "ips" {
  value     = [for i in aws_instance.web : i.private_ip]
  sensitive = true
}
