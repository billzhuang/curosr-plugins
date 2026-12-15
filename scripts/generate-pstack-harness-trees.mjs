#!/usr/bin/env node

import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PSTACK = join(ROOT, "pstack");
const SKILLS = join(PSTACK, "skills");
// Outside pstack/ so Cursor, which copies the whole plugin folder, does not install this tree too.
const OUT = join(ROOT, "harness", "pstack");
const GUIDE = "docs/guide";
const COMMAND = "node scripts/generate-pstack-harness-trees.mjs";
const GITHUB = "https://github.com/cursor/plugins";
const LINK = /\]\(([^)\s]+)\)/g;

const TARGETS = [
  {
    tree: "claude-code",
    label: "Claude Code",
    adapter: "docs/harness/claude-code.md",
    manifests: ["plugin.json", ".claude-plugin/plugin.json"],
    extraCopies: [],
    extraRepoFiles: [],
    skillRenames: new Map(),
    stripSkillKeys: new Set(),
    buildManifest: null,
    transformAgents: null,
  },
  {
    tree: "antigravity",
    label: "Antigravity",
    adapter: "docs/harness/antigravity.md",
    manifests: [],
    extraCopies: ["assets/logo.png"],
    extraRepoFiles: [[".github/workflows/sync-upstream.yml", "scripts/pstack-agy-sync-workflow.yml"]],
    skillRenames: new Map([["swarm", "pstack-swarm"]]),
    stripSkillKeys: new Set(["icon", "color", "paths"]),
    buildManifest(sourceManifest) {
      return {
        $schema: "https://antigravity.google/schemas/v1/plugin.json",
        name: "pstack",
        displayName: "pstack",
        version: sourceManifest.version,
        description: sourceManifest.description,
        logo: "assets/logo.png",
        suggestedPrompts: [
          "/setup-pstack Configure pstack model tiers for Antigravity",
          "/poteto-mode Reproduce, root-cause, and fix this bug with runtime proof",
          "/poteto-help Which pstack skill or playbook fits my current task?",
        ],
        author: {
          name: "Lauren Tan",
          url: "https://x.com/poteto",
        },
        homepage: sourceManifest.homepage,
        repository: sourceManifest.repository,
        license: sourceManifest.license,
        keywords: sourceManifest.keywords,
      };
    },
    transformAgents(files) {
      const potetoPath = "agents/poteto-agent.md";
      if (files.has(potetoPath)) {
        const potetoFrontmatter = [
          "---",
          "name: poteto-agent",
          "description: Delegate subagent for code-writing and helper tasks spawned during a `/poteto-mode` run. Use for delegates, not as the runner for `/poteto-mode` itself. Reads `poteto-mode/SKILL.md` and `docs/harness/antigravity.md` in full before any work.",
          "mainAgent: true",
          "subagent: true",
          "model: inherit",
          "inheritMcp: true",
          "---",
        ].join("\n");
        const potetoBody = [
          "# Poteto subagent",
          "",
          "You are operating as poteto-mode's full agent style. The chat that receives `/poteto-mode` owns the playbook, the todo list (`update_steps`), and every `invoke_subagent` spawn. You are one of its delegates. Read the `poteto-mode` skill's `SKILL.md` and `docs/harness/antigravity.md` in full before doing any work, including `poteto-mode`'s inline Principles index. Use the absolute path your parent gave you (`../../docs/harness/antigravity.md` sits relative to `skills/poteto-mode/SKILL.md`). With no path, before any other work, check `.agents/plugins/pstack/skills/poteto-mode/SKILL.md` and `~/.gemini/config/plugins/pstack/skills/poteto-mode/SKILL.md` (or search `.agents/plugins/` and `~/.gemini/config/plugins/` for a file whose path ends in `skills/poteto-mode/SKILL.md`; if more than one matches, use the copy whose `plugin.json` has the highest `version`, and also read `../../docs/harness/antigravity.md` from that skill folder). Your skill catalog hides `disable-model-invocation: true` skills from automatic invocation, so a missing catalog entry does not mean pstack is absent. If no such file exists, stop and tell your parent. Navigate to a leaf `principle-*` skill whenever you apply that principle.",
          "",
        ].join("\n");
        files.get(potetoPath).bytes = Buffer.from(`${potetoFrontmatter}\n\n${potetoBody}`);
      }

      const sickoPath = "agents/comment-sicko.md";
      if (files.has(sickoPath)) {
        const raw = files.get(sickoPath).bytes.toString("utf8");
        const body = raw.replace(/^---\n[\s\S]*?\n---\n*/, "");
        const sickoFrontmatter = [
          "---",
          "name: comment-sicko",
          "description: A deranged comment-hater that savors deletion and condemns workaround code.",
          "mainAgent: false",
          "subagent: true",
          "model: inherit",
          "commandExecutionPolicy: sandbox",
          "---",
        ].join("\n");
        files.get(sickoPath).bytes = Buffer.from(`${sickoFrontmatter}\n\n${body}`);
      }
    },
  },
];

const README = `# pstack harness tree

This folder is generated from \`pstack/skills\`, \`pstack/agents\`, \`pstack/${GUIDE}\`, \`pstack/docs/harness/*.md\`, \`pstack/assets/logo.png\`, \`pstack/README.md\`, \`pstack/LICENSE\`, and \`pstack/plugin.json\`. Do not edit it by hand.

Cursor uses \`pstack/\` directly, Claude Code installs \`claude-code/\`, and Google Antigravity installs \`antigravity/\`. Each tree leaves out the rest of \`pstack/\`, such as \`pstack/automations\`. A relative link to a pstack file that a tree leaves out points at that file on GitHub \`main\` instead.

After editing those sources, run \`${COMMAND}\` from the repository root and commit the result.
`;

const TERMS = [
  { key: "`Task`", re: /`Task`|\bTask (tool|subagent|call)/ },
  { key: "`AskQuestion`", re: /AskQuestion/ },
  { key: "todolist", re: /\btodo ?list\b/i },
  { key: "generalPurpose", re: /generalPurpose/ },
  { key: "poteto-agent", re: /poteto-agent/ },
  { key: "comment-sicko", re: /comment-sicko/ },
  { key: "`readonly: true`", re: /readonly: (true|false)|readonly\/Ask/ },
  { key: "`environment: \"cloud\"`", re: /environment: "(cloud|local)"/ },
  { key: "cloud_base_branch", re: /cloud_base_branch/ },
  { key: "`run_in_background: true`", re: /run_in_background/ },
  { key: "`resume`", re: /`resume`/ },
  { key: "`file_attachments`", re: /file_attachments/ },
  { key: "claude-", re: /\bclaude-[a-z]+-\d/ },
  { key: "grok-", re: /\bgrok-\d/ },
  { key: "gpt-", re: /\bgpt-\d/ },
  { key: "inherit-parent", re: /inherit-parent/ },
  { key: "pstack-models.mdc", re: /pstack-models\.mdc/ },
  { key: ".cursor/skills/", re: /\.cursor\/skills/ },
  { key: "~/.cursor/plugins/", re: /\.cursor\/plugins|\.cursor-plugin/ },
  { key: ".cursor/rules/", re: /\.cursor\/rules|always-applied rule/ },
  { key: "agent-transcripts", re: /agent-transcripts|\.cursor\/projects/ },
  { key: "Cursor-only features", re: /Bugbot|Cursor [Aa]utomation|cursor\.(sh|com)\/automations|[Cc]loud [Aa]gent|built-in PR tool/ },
];
const ROUTE_KEY = "Run another pstack skill";
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name === ".DS_Store" || name === "node_modules") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function file(path) {
  return { bytes: readFileSync(path), executable: (statSync(path).mode & 0o111) !== 0 };
}

const skills = readdirSync(SKILLS).filter((name) => existsSync(join(SKILLS, name, "SKILL.md")));

function classify(skill) {
  const dir = join(SKILLS, skill);
  const others = skills.filter((name) => name !== skill).join("|");
  const route = new RegExp(`the \\*\\*(?<bold>${others})\\*\\* skill|\`/(?<command>${others})\``, "g");
  const linksToSkill = (line, name) => line.includes(`(../${name}/`);
  const namesBareSkill = (line) =>
    [...line.matchAll(route)].some(({ groups }) => !linksToSkill(line, groups.bold ?? groups.command));
  const usesCursorNames = new Set();
  for (const path of walk(dir).filter((path) => path.endsWith(".md"))) {
    const text = readFileSync(path, "utf8");
    for (const term of TERMS) if (term.re.test(text)) usesCursorNames.add(term.key);
    if (text.split("\n").some(namesBareSkill)) usesCursorNames.add(ROUTE_KEY);
  }
  const text = readFileSync(join(dir, "SKILL.md"), "utf8");
  const wrap = usesCursorNames.size > 0 && /^# /m.test(text);
  return { usesCursorNames, wrap };
}

const classes = new Map(skills.map((skill) => [skill, classify(skill)]));
const problems = [];
const users = new Map();
for (const [skill, { usesCursorNames, wrap }] of classes) {
  if (usesCursorNames.size > 0 && !wrap) problems.push(`skills/${skill}/SKILL.md uses Cursor names but has no H1`);
  for (const key of usesCursorNames) users.set(key, [...(users.get(key) ?? []), skill]);
  // Cursor runs a skill by its folder name and Claude Code / Antigravity list it by its frontmatter `name`, so the two must match. The Agent Skills spec limits both to SKILL_NAME.
  const frontmatter = readFileSync(join(SKILLS, skill, "SKILL.md"), "utf8").match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  const name = frontmatter.match(/^name:(.*)$/m)?.[1].trim().replace(/^(["'])(.*)\1$/, "$2");
  if (name !== skill) problems.push(`skills/${skill}/SKILL.md has name ${JSON.stringify(name ?? "")}, not its folder name ${skill}`);
  if (!SKILL_NAME.test(skill) || skill.length > 64) problems.push(`skills/${skill} is not lowercase words joined by hyphens, at most 64 characters`);
}
for (const target of TARGETS) {
  const adapterPath = join(PSTACK, target.adapter);
  if (!existsSync(adapterPath)) {
    problems.push(`${target.label} adapter is missing at pstack/${target.adapter}`);
    continue;
  }
  const adapter = readFileSync(adapterPath, "utf8");
  for (const [key, using] of users) {
    if (!adapter.includes(key)) problems.push(`${target.label} adapter has no row for ${key}, used by ${using.join(", ")}`);
  }
}
for (const problem of problems) console.log(`FAIL ${problem}`);
if (problems.length > 0) process.exit(1);

// The pstack-relative path that a relative link in `from` points at, if that path exists.
function resolve(from, href) {
  const target = href.replace(/[#?].*/, "");
  if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) return undefined;
  const path = posix.join(posix.dirname(from), target).replace(/\/$/, "");
  return existsSync(join(PSTACK, path)) ? path : undefined;
}

function has(files, path) {
  return files.has(path) || [...files.keys()].some((key) => key.startsWith(`${path}/`));
}

function stripFrontmatterKeys(text, keysToStrip) {
  if (keysToStrip.size === 0) return text;
  const match = text.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return text;
  const lines = match[1].split("\n");
  const kept = [];
  let skipping = false;
  for (const line of lines) {
    const keyMatch = line.match(/^([A-Za-z0-9_-]+):/);
    if (keyMatch) {
      skipping = keysToStrip.has(keyMatch[1]);
      if (!skipping) kept.push(line);
    } else if (!skipping) {
      kept.push(line);
    }
  }
  return `---\n${kept.join("\n")}\n---${text.slice(match[0].length)}`;
}

function mapRenamedSkillPath(pstackPath, skillRenames) {
  for (const [oldName, newName] of skillRenames) {
    if (pstackPath === `skills/${oldName}`) return `skills/${newName}`;
    if (pstackPath.startsWith(`skills/${oldName}/`)) {
      return `skills/${newName}/${pstackPath.slice(`skills/${oldName}/`.length)}`;
    }
  }
  return pstackPath;
}

function render(target) {
  // Skills read the adapter, the guide, and the README at runtime, so the harness never fetches them.
  const copies = [
    ...walk(SKILLS),
    ...walk(join(PSTACK, "agents")),
    ...walk(join(PSTACK, GUIDE)),
    join(PSTACK, target.adapter),
    join(PSTACK, "README.md"),
    ...target.extraCopies.map((rel) => join(PSTACK, rel)),
  ];
  const files = new Map(copies.map((path) => [relative(PSTACK, path), file(path)]));
  const line =
    `In ${target.label}, read [the ${target.label} adapter](../../${target.adapter}) once per session before you follow this skill. ` +
    `It maps the Cursor names in pstack skills to ${target.label}.`;
  for (const [skill, { wrap }] of classes) {
    const path = `skills/${skill}/SKILL.md`;
    let text = files.get(path).bytes.toString("utf8");
    text = stripFrontmatterKeys(text, target.stripSkillKeys);
    if (wrap) text = text.replace(/^(# .*)\n+/m, `$1\n\n${line}\n\n`);
    files.get(path).bytes = Buffer.from(text);
  }

  for (const [oldName, newName] of target.skillRenames) {
    for (const [path, entry] of [...files.entries()]) {
      const mapped = mapRenamedSkillPath(path, new Map([[oldName, newName]]));
      if (mapped === path) continue;
      files.delete(path);
      if (mapped === `skills/${newName}/SKILL.md`) {
        let text = entry.bytes.toString("utf8");
        text = text.replace(/^(---\n[\s\S]*?^name:\s*)(\S+)(\s*$)/m, `$1${newName}$3`);
        text = text.replace(new RegExp(`/${oldName}(?![a-z0-9-])`, "g"), `/${newName}`);
        entry.bytes = Buffer.from(text);
      }
      files.set(mapped, entry);
    }
  }

  if (target.transformAgents) target.transformAgents(files);

  files.set("LICENSE", file(join(PSTACK, "LICENSE")));
  const sourceManifestBytes = readFileSync(join(PSTACK, "plugin.json"));
  for (const manifest of target.manifests) {
    files.set(manifest, { bytes: sourceManifestBytes, executable: false });
  }
  if (target.buildManifest) {
    const manifestObj = target.buildManifest(JSON.parse(sourceManifestBytes.toString("utf8")));
    files.set("plugin.json", {
      bytes: Buffer.from(`${JSON.stringify(manifestObj, null, 2)}\n`),
      executable: false,
    });
  }
  for (const [destPath, repoRelPath] of target.extraRepoFiles) {
    const absPath = join(ROOT, repoRelPath);
    if (existsSync(absPath)) files.set(destPath, file(absPath));
  }

  for (const [path, entry] of files) {
    if (!path.endsWith(".md")) continue;
    const sourcePath = (() => {
      for (const [oldName, newName] of target.skillRenames) {
        if (path.startsWith(`skills/${newName}/`)) {
          return `skills/${oldName}/${path.slice(`skills/${newName}/`.length)}`;
        }
      }
      return path;
    })();
    let text = entry.bytes.toString("utf8").replace(LINK, (link, href) => {
      const resolved = resolve(sourcePath, href);
      if (!resolved || resolved.split("/")[0] === "..") return link;
      const suffix = href.slice(href.search(/[#?]|$/));
      const mapped = mapRenamedSkillPath(resolved, target.skillRenames);
      if (mapped !== resolved && has(files, mapped)) {
        const rel = posix.relative(posix.dirname(path), mapped);
        const formatted = href.startsWith("./") && !rel.startsWith(".") ? `./${rel}` : rel;
        return `](${formatted}${suffix})`;
      }
      if (has(files, resolved)) return link;
      const kind = statSync(join(PSTACK, resolved)).isDirectory() ? "tree" : "blob";
      return `](${GITHUB}/${kind}/main/pstack/${resolved}${suffix})`;
    });
    for (const [oldName, newName] of target.skillRenames) {
      text = text.replace(
        new RegExp(`\\[\`/${oldName}\`\\]\\(([^)\\s]*${newName}/SKILL\\.md[^)\\s]*)\\)`, "g"),
        `[\`/${newName}\`]($1)`,
      );
    }
    entry.bytes = Buffer.from(text);
  }
  return files;
}

// Each harness installs only its own tree, so a relative link that works from pstack/ has to work inside the tree too.
// Links to pstack files that the tree leaves out already point at GitHub, so a failure here is a link that leaves pstack/ or points to a missing renamed target.
const rendered = new Map([["README.md", { bytes: Buffer.from(README), executable: false }]]);
const dangling = [];
for (const target of TARGETS) {
  const files = render(target);
  for (const [path, entry] of files) {
    rendered.set(`${target.tree}/${path}`, entry);
    if (!path.endsWith(".md")) continue;
    for (const [, href] of entry.bytes.toString("utf8").matchAll(LINK)) {
      const rawTarget = href.replace(/[#?].*/, "");
      if (!rawTarget || /^[a-z][a-z0-9+.-]*:/i.test(rawTarget)) continue;
      const candidate = posix.join(posix.dirname(path), rawTarget).replace(/\/$/, "");
      const inPstack = resolve(path, href);
      const isTreeLocalPath = /^(skills|agents|docs|assets)\//.test(candidate);
      if ((inPstack || isTreeLocalPath) && !has(files, candidate)) {
        dangling.push(`harness/pstack/${target.tree}/${path} links to ${href}, which is not in the tree`);
      }
    }
  }
}
for (const link of dangling) console.log(`FAIL ${link}`);
if (dangling.length > 0) process.exit(1);

if (process.argv.includes("--check")) {
  const onDisk = new Map(existsSync(OUT) ? walk(OUT).map((path) => [relative(OUT, path), file(path)]) : []);
  const drifted = [...new Set([...rendered.keys(), ...onDisk.keys()])].sort().filter((path) => {
    const [want, have] = [rendered.get(path), onDisk.get(path)];
    return !want || !have || !want.bytes.equals(have.bytes) || want.executable !== have.executable;
  });
  for (const path of drifted.slice(0, 20)) console.log(`harness/pstack/${path}`);
  if (drifted.length > 0) {
    console.log(`harness/pstack is out of date. Run \`${COMMAND}\` and commit the result.`);
    process.exit(1);
  }
  console.log("harness/pstack is up to date.");
} else {
  rmSync(OUT, { recursive: true, force: true });
  for (const [path, { bytes, executable }] of rendered) {
    mkdirSync(dirname(join(OUT, path)), { recursive: true });
    writeFileSync(join(OUT, path), bytes);
    chmodSync(join(OUT, path), executable ? 0o755 : 0o644);
  }
  const wrapped = [...classes.values()].filter(({ wrap }) => wrap).length;
  console.log(`${TARGETS.map((t) => t.tree).join(", ")}: ${skills.length} skills, ${wrapped} SKILL.md files with the adapter line`);
}
