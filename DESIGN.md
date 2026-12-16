# Design

Where design work starts. Decision contracts in `docs/decisions/` own every
rule; this file holds values and points at the contract that owns each element.

## Values

Source: `app/globals.css` (Next.js 화면). Update this section when that source changes.

| Token | Light | Dark |
| --- | --- | --- |
| `--background` | `oklch(1 0 0)` | `oklch(0.145 0 0)` |
| `--foreground` | `oklch(0.145 0 0)` | `oklch(0.985 0 0)` |
| `--primary` | `oklch(0.205 0 0)` | `oklch(0.922 0 0)` |
| `--muted-foreground` | `oklch(0.556 0 0)` | `oklch(0.708 0 0)` |
| `--destructive` | `oklch(0.577 0.245 27.325)` | `oklch(0.704 0.191 22.216)` |
| `--border` | `oklch(0.922 0 0)` | `oklch(1 0 0 / 10%)` |

Radius and spacing: `--radius` 0.625rem.

Source: `public/planner/index.html` `:root` (플래너). Update when that source changes.

| Token | Light |
| --- | --- |
| `--accent` | `#a50034` |
| `--ink` | `#111111` |
| `--muted` | `#6b6b6b` |
| `--line` | `#e4e2dd` |
| `--bg` | `#f6f5f3` |

## Components

Source: `components/ui/`. Update this section when it changes.

- `Button`

## Rejected patterns

- Custom markup for general UI that shadcn already provides (Next.js 화면) → [ui-composition](docs/decisions/ui-composition.md)
- 플래너 글꼴 목록에서 Pretendard보다 다른 글꼴을 앞에 두기 → [typography](docs/decisions/typography.md)
- 3D 위 글자를 저해상도 그림으로 그려 늘려 붙이기 → [typography](docs/decisions/typography.md)

## Map

- General controls, overlays, feedback, page layout in `app/` → [ui-composition](docs/decisions/ui-composition.md)
- Planner text font → [typography](docs/decisions/typography.md)
- 3D device labels and in-scene text → [typography](docs/decisions/typography.md)
