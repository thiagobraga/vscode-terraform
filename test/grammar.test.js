const test = require("node:test");
const assert = require("node:assert");
const { tokenize } = require("./tokenize");
const { themes } = require("../scripts/vscode");

// .tf files use the first grammar as root, .hcl files the second.
const roots = ["source.hcl.terraform", "source.hcl"];

async function scopesOf(source, text, root) {
  const { tokens } = await tokenize(source, { root });
  const found = tokens.filter((t) => t.text.trim() === text).map((t) => t.scopes.join(" "));
  assert.ok(found.length, `no token "${text}" in ${JSON.stringify(tokens.map((t) => t.text))}`);
  return found;
}

const key = "attribute-name.key";
const attribute = "entity.other.attribute-name";
const meta = "keyword.other.meta-argument";
const type = "entity.name.type.class.reference";
const name = "entity.name.function.label";
const plain = "variable.other.readwrite";

// [source, token text, expected scope, occurrence of the token (first by default)]
const cases = [
  ['resource "aws_instance" "web" {\n}', "resource", "storage.type.block"],
  ['resource "aws_instance" "web" {\n}', '"aws_instance"', "entity.name.type.class.label"],
  ['resource "aws_instance" "web" {\n}', '"web"', name],
  ["a {\n  ami = 1\n}", "ami", attribute],
  ["a {\n  for_each = {}\n}", "for_each", meta],
  ['tags = {\n  "a.b" = 1\n}', '"a.b"', key],
  ["x = { source = 1 }", "source", key],
  ["x = var.name", "var", "variable.language"],
  ["x = data.aws_ami.ubuntu.id", "aws_ami", type],
  ["x = aws_vpc.main.id", "aws_vpc", type],
  ["x = [for k, v in var.m : k if v]", "k", "variable.parameter"],
  ["x = [for k, v in var.m : k if v]", "if", "keyword.control"],
  ["type = map(string)", "map", "support.type"],
  ["x = upper(1)", "upper", "support.function"],
  ["x = provider::aws::arn_parse(1)", "arn_parse", "support.function.provider"],
  ['x = "a-${var.b}"', "var", "variable.language"],
  ['x = "$${literal}"', "$${", "constant.character.escape"],
  ["x = <<-EOT\n  %{ if true }\n  EOT", "if", "keyword.control.directive"],
  ['x = <<JSON\n{"a": "${var.b}"}\nJSON', "var", "variable.language"],
  ["x = <<BASH\necho \"open\nBASH\ny = 1", "y", attribute],

  // for expressions over several lines
  ["x = [\n  for k, v in var.m : k\n]", "for", "keyword.control.loop"],
  ["x = [\n  for k, v in var.m : k\n]", "k", "variable.parameter"],
  ["x = [\n  for k, v in var.m : k\n]", "in", "keyword.control.loop"],
  ["x = {\n  for k, v in var.m : k => v\n}", "for", "keyword.control.loop"],
  ["x = {\n  for k, v in var.m :\n  k => v...\n  if v.ok\n}", "if", "keyword.control.conditional"],
  ["x = [ # c\n  for a in b : a\n]", "for", "keyword.control.loop"],
  ["x = flatten([\n  for n in var.l : [\n    for s in n.l : {\n      id = s.id\n    }\n  ]\n])", "for", "keyword.control.loop", 1],
  ["x = flatten([\n  for n in var.l : [\n    for s in n.l : {\n      id = s.id\n    }\n  ]\n])", "id", key],
  ["x = {\n  for = 1\n}", "for", key],

  // templates inside embedded languages
  ['x = <<JSON\n{"a": "${var.b}"}\nJSON', "a", "support.type.property-name.json"],
  ['x = <<JSON\n{"a": 1, "b": ${var.b}}\nJSON', "var", "variable.language"],
  ["x = <<YAML\na: b\nYAML", "a", "entity.name.tag.yaml"],
  ["x = <<YAML\na: ${var.b}\nYAML", "var", "variable.language"],
  ['x = <<YAML\na: "x-${var.b}"\nYAML', "var", "variable.language"],
  ["x = <<YAML\n%{ if var.b }\na: 1\n%{ endif }\nYAML", "endif", "keyword.control.directive"],
  ["x = <<BASH\necho a\nBASH", "echo", "support.function.builtin.shell"],
  ['x = <<BASH\necho "${var.b}"\nBASH', "var", "variable.language"],
  ["x = <<BASH\n%{ for h in var.b ~}\necho ${h}\n%{ endfor ~}\nBASH", "for", "keyword.control.loop"],
  ["x = <<BASH\n%{~ for h in var.b ~}\necho ${h}\n%{ endfor ~}\nBASH", "h", "variable.parameter"],
  ['x = <<BASH\necho "$${HOME}"\nBASH', "$${", "constant.character.escape"],

  // references after a minus
  ["x = -var.a", "var", "variable.language"],
  ["x = 10-local.b", "local", "variable.language"],
  ["x = -data.aws_ami.a.b", "aws_ami", type],
  ["x = -aws_vpc.main.id", "aws_vpc", type],
  ["x = a-var.b", "a-var", plain],
  ["x = aws_vpc.my-var.id", "my-var", plain],

  // type.name references behind a keyword
  ["x = ephemeral.random_password.db.result", "ephemeral", "variable.language"],
  ["x = ephemeral.random_password.db.result", "random_password", type],
  ["x = ephemeral.random_password.db.result", "db", plain],
  ["x = resource.aws_vpc.main.id", "resource", "variable.language"],
  ["x = resource.aws_vpc.main.id", "aws_vpc", type],
  ["x = resource.aws_vpc.main.id", "main", plain],

  // iterators that look like a resource type
  ["x = [for my_item in var.l : my_item.name]", "my_item", plain, 1],
  ["x = [for my_item in var.l : my_item.tags.Name]", "my_item", plain, 1],
  ["x = {for k_y, v_l in var.m : k_y.id => f(v_l.a.b)}", "k_y", plain, 1],
  ["x = {for k_y, v_l in var.m : k_y.id => f(v_l.a.b)}", "v_l", plain, 1],
  ['x = [for my_item in var.l : "a-${my_item.a.b}"]', "my_item", plain, 1],
  ["x = [for resource in var.l : resource.a.b]", "resource", plain, 1],
  ["x = [\n  for my_item in var.l :\n  my_item.name\n]", "my_item", plain, 1],
  ["x = [\n  for my_item in var.l : {\n    id = upper(my_item.name)\n  }\n]", "my_item", plain, 1],
  ['x = [\n  for my_item in var.l : {\n    id = "a-${my_item.name}"\n  }\n]', "my_item", plain, 1],
  ["x = [\n  for my_net in var.l : [\n    for s in my_net.subnets : s\n  ]\n]", "my_net", plain, 1],
  ["x = <<EOT\n%{ for my_host in var.l ~}\n${my_host.ip}\n%{ endfor ~}\nEOT", "my_host", plain, 1],
  ['dynamic "my_block" {\n  content {\n    a = my_block.value.size\n  }\n}', "my_block", plain],
  ['dynamic "b" {\n  iterator = my_disk\n  content {\n    a = "x-${my_disk.key}"\n  }\n}', "my_disk", plain, 1],
  // and resources used in the same places
  ["x = [for my_item in var.l : aws_vpc.main.id]", "aws_vpc", type],
  ["x = [for s in aws_subnet.private : s.id]", "aws_subnet", type],
  ["x = [\n  for s in aws_subnet.private :\n  s.id\n]", "aws_subnet", type],
  ["x = [\n  for s in var.l :\n  aws_subnet.private[s].id\n]", "aws_subnet", type],
  ["x = [\n  for s in var.l :\n  aws_vpc.main.id\n]", "aws_vpc", type],
  ['dynamic "b" {\n  for_each = aws_subnet.private\n  content {\n    a = aws_kms_key.key.arn\n  }\n}', "aws_subnet", type],
  ['dynamic "b" {\n  for_each = aws_subnet.private\n  content {\n    a = aws_kms_key.key.arn\n  }\n}', "aws_kms_key", type],
  ["depends_on = [aws_kms_key.key, aws_vpc.main]", "aws_kms_key", type],
  ["x = [for a in var.l : [for s in aws_subnet.private : s.id]]", "aws_subnet", type],
  // and text that only looks like a reference
  ['x = [\n  for s in var.l :\n  "see aws_vpc.main"\n]', "see aws_vpc.main", "string.quoted.double"],
  ['x = [\n  for s in var.l :\n  "${f("see aws_vpc.main")}"\n]', "see aws_vpc.main", "string.quoted.double"],
  ["x = [\n  for s in var.l :\n  /* see aws_vpc.main */ s\n]", "see aws_vpc.main", "comment.block"],

  // namespaced functions
  ["x = provider::aws::west::arn_parse(1)", "provider", "variable.language"],
  ["x = provider::aws::west::arn_parse(1)", "aws", "entity.name.namespace"],
  ["x = provider::aws::west::arn_parse(1)", "west", "entity.name.namespace"],
  ["x = provider::aws::west::arn_parse(1)", "arn_parse", "support.function.provider"],
  ["x = core::upper(1)", "core", "entity.name.namespace"],
  ["x = core::upper(1)", "::", "punctuation.separator.namespace"],
  ["x = core::upper(1)", "upper", "support.function.builtin"],

  // object keys
  ['x = {\n  "a/${var.b}" = 1\n}', "a/", key],
  ['x = {\n  "a/${var.b}" = 1\n}', "var", "variable.language"],
  ['x = {\n  "${var.b}-c" : 1\n}', "-c", key],
  ['x = { a = 1, "${f({ a = "}" }, "b")}-c" = 1 }', "-c", key],
  ['x = {\n  "%{ if var.a }k%{ endif }" = 1\n}', "k", key],
  ['x = {\n  "%{ if var.a }k%{ endif }" = 1\n}', "endif", "keyword.control.directive"],
  ['x = {\n  "$${a}-b" = 1\n}', "$${", "constant.character.escape"],
  ['x = {\n  "$${a}-b" = 1\n}', "a}-b", key],
  ['x = {\n  "$schema" = 1\n}', '"$schema"', key],
  ['x = {\n  "100%" = 1\n}', '"100%"', key],
  ['x = {\n  a = "${var.b}-c" == 1\n}', "-c", "string.quoted.double"],
  ["providers = {\n  aws.src = aws.west\n}", "aws.src", key],
  ["providers = { aws = aws.a, aws.src = aws.west }", "aws.src", key],

  // meta-arguments are ordinary names in other blocks
  ['module "a" {\n  source = "b"\n}', "source", meta],
  ['module "a" {\n  version = "1"\n}', "version", meta],
  ['module "a" {\n  providers = {}\n}', "providers", meta],
  ['module "a" {\n  count = 1\n}', "count", meta],
  ['run "a" {\n  module {\n    source = "./b"\n  }\n}', "source", meta],
  ['run "a" {\n  providers = {}\n}', "providers", meta],
  ['resource "a" "b" {\n  count = 1\n}', "count", meta],
  ['resource "a" "b" {\n  provider = aws.west\n}', "provider", meta],
  ['data "a" "b" {\n  depends_on = []\n}', "depends_on", meta],
  ['resource "a" "b" { count = 1 }', "count", meta],
  ['output "a" {\n  depends_on = []\n}', "depends_on", meta],
  ['resource "a" "b" {\n  dynamic "c" {\n    for_each = {}\n  }\n}', "for_each", meta],
  ['resource "a" "b" {\n  c = 1\n}\nresource "d" "e" {\n  count = 1\n}', "count", meta],
  ['resource "a" "b" {\n  source = "c"\n}', "source", attribute],
  ['resource "a" "b" {\n  version = "1"\n}', "version", attribute],
  ['resource "a" "b" {\n  providers = []\n}', "providers", attribute],
  ['resource "a" "b" {\n  provisioner "file" {\n    source = "c"\n  }\n}', "source", attribute],
  ['resource "a" "b" {\n  scaling {\n    count = 2\n  }\n}', "count", attribute],
  ['resource "a" "b" {\n  action {\n    provider = "CodeBuild"\n  }\n}', "provider", attribute],
  ["locals {\n  count = 2\n}", "count", attribute],
  ["count = 2", "count", attribute],
  ['terraform {\n  required_providers {\n    aws = { source = "a", version = "1" }\n  }\n}', "version", key],

  // heredoc tags
  ['x = <<END-OF-FILE\nit"s\nEND-OF-FILE\ny = 1', "END-OF-FILE", "keyword.control.heredoc"],
  ['x = <<END-OF-FILE\nit"s\nEND-OF-FILE\ny = 1', "END-OF-FILE", "keyword.control.heredoc", 1],
  ['x = <<END-OF-FILE\nit"s\nEND-OF-FILE\ny = 1', 'it"s', "string.unquoted.heredoc"],
  ['x = <<END-OF-FILE\nit"s\nEND-OF-FILE\ny = 1', "y", attribute],

  // block labels
  ['a "b" "c" "d" "e" {\n}', '"c"', name],
  ['a "b" "c" "d" "e" {\n}', '"d"', name],
  ['a "b" "c" "d" "e" {\n}', '"e"', name],
  ["a b c d {\n}", "d", name],

  // names that start with a non-ASCII letter
  ["área = 1", "área", attribute],
  ["x = { área = 1 }", "área", key],
  ["x = var.área", "área", "variable.other.property"],
  ["x = área", "área", plain],
  ["x = aws_vpc.área.id", "área", plain],
  ["x = [for é in var.l : é]", "é", "variable.parameter"],
  ["área {\n}", "área", "storage.type.block"],

  // names after an inline comment
  ["/* c */ x = 1", "x", attribute],
  ["/* a\n b */ x = 1", "x", attribute],
  ['/* c */ resource "a" "b" {\n}', "resource", "storage.type.block"],
  ["module \"a\" {\n  /* c */ source = 1\n}", "source", meta],
  ["x = { /* c */ b = 2 }", "b", key],
  ["x = { a = 1, /* c */ b = 2 }", "b", key],
  ["x = {\n  /* c */ b : 2\n}", "b", key],
  ['x = {\n  /* c */ "b" = 2\n}', '"b"', key],
  ["x = { a = c ? /* c */ b : 2 }", "b", plain],

  // calls with a space before the parenthesis
  ["x = upper (1)", "upper", "support.function.builtin"],
  ["x = provider::aws::arn_parse (1)", "arn_parse", "support.function.provider"],
  ["x = [for a in b : a if (a)]", "if", "keyword.control.conditional"],
];

for (const root of roots) {
  for (const [source, text, scope, occurrence = 0] of cases) {
    const nth = occurrence ? ` #${occurrence + 1}` : "";
    test(`${root}: ${text}${nth} in ${JSON.stringify(source)}`, async () => {
      const found = (await scopesOf(source, text, root))[occurrence];
      assert.match(String(found), new RegExp(scope.replaceAll(".", "\\.")));
    });
  }
}

const complete = [
  'a = "SELECT"\nb {}',
  "a = { b = {\n c.d = 1 } }",
  'a = "unterminated\nb = 1',
  "a = [\n  for k in var.l : [\n    for s in k : s\n  ]\n]",
  'a = {\n  "x-${var.a}" = 1\n}',
  'a = <<JSON\n{"a": "${var.b}\nJSON',
];

for (const root of roots) {
  for (const source of complete) {
    test(`${root}: no leaked state after ${JSON.stringify(source)}`, async () => {
      assert.strictEqual((await tokenize(source, { root })).depth, 0);
    });
  }
}

const expression = "f(a.b[0], { c = provider::x::y(1, 2) })";
const templates = {
  string: ['x = "${', '}"'],
  directive: ['x = "%{ if ', ' }"'],
  "object key": ['x = {\n  "${', '}" = 1\n}'],
  heredoc: ["x = <<EOT\n${", "}\nEOT"],
  JSON: ['x = <<JSON\n{"a": "${', '}"}\nJSON'],
  YAML: ['x = <<YAML\na: "${', '}"\nYAML'],
  "plain YAML": ["x = <<YAML\na: b ${", "}\nYAML"],
  shell: ['x = <<BASH\necho "${', '}"\nBASH'],
};

async function punctuationColors(before, after, options) {
  const { tokens } = await tokenize(before + expression + after, options);
  const start = tokens.findIndex((t) => t.text === "f");
  const end = tokens.findIndex((t, i) => i > start && t.text === ")" && tokens[i - 1].text !== "2");
  const inside = tokens.slice(start, end + 1).filter((t) => /^(?:[()[\]{}.,]|::)$/.test(t.text.trim()));
  assert.strictEqual(inside.map((t) => t.text.trim()).join(" "), "( . [ ] , { :: :: ( , ) } )");
  return inside.map((t) => `${t.text.trim()} ${t.color}`);
}

for (const root of roots) {
  for (const { name: theme, file: themeFile } of themes) {
    for (const [context, [before, after]] of Object.entries(templates)) {
      const skip = !themeFile && "theme is not installed";
      test(`${root}: ${theme} punctuation in a template in ${context}`, { skip }, async () => {
        const options = { root, themeFile };
        assert.deepStrictEqual(await punctuationColors(before, after, options), await punctuationColors("x = ", "", options));
      });
    }
  }
}
