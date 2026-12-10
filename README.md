# dsh-se-workflow

[![CI](https://github.com/hilariouhiss/dsh-se-workflow/actions/workflows/ci.yml/badge.svg)](https://github.com/hilariouhiss/dsh-se-workflow/actions/workflows/ci.yml)

Software-engineering workflow bundle for DeepSeek Harness: S/M/L triage, openspec
specs, codegraph impact analysis, a red-green evidence gate, and a workflow panel
above the input or in the right sidebar. The workflow is opt-in: the model decides
per task, and calling any `se` action opts into the full process for that turn.

## Install

In DSH, open **Plugins → Add plugin** and install `dsh-se-workflow` from npm. For
local development, install this directory with the plugin manager instead.

The plugin depends on DSH `^0.2.2-rc.5 || ^0.2.3-alpha.4` and Node.js 22.20+.

## Commands

- `se status` — current tier, stage, evidence, gaps, and next step
- `se doctor` — openspec/codegraph environment checks
- `se assess` — report the impact surface; the tier is re-evaluated
- `se evidence` — record red/green/manual verification
- `se review`, `se deviation`, `se section`, `se tasks`, `se lint`, `se archive`

The codegraph index is built automatically the first time `se status`, `doctor`,
`assess`, or `lint` runs in a project.

## Development

```bash
pnpm install
pnpm test
```

See [docs/DETAIL.md](docs/DETAIL.md) for the user-facing workflow details.

## History

The design history lives in [openspec/changes/archive](openspec/changes/archive) and
the git log; current behavior is specified in the
[workflow-control spec](openspec/specs/workflow-control/spec.md).
