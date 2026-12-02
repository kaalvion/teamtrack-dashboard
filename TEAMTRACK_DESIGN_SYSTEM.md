# TeamTrack — Global Design System (Aura AI Inspired)

## 1. Visual Identity
- **Inspiration**: Aura AI concept — deep navy/obsidian-purple surfaces, violet & lavender accents, subtle glassmorphism, restrained gradients, crisp typography, and minimal line icons.
- **Themes**: Mandatory **Dark Mode** (default for new users) and **Light Mode**, persisted in `localStorage` (`teamtrack-theme`) with zero-flash initialization in `index.html` / `ThemeContext`.

## 2. Color Tokens (CSS Variables)
| Token | Dark Mode | Light Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-main` | `#100D20` | `#F8F7FC` | App canvas background |
| `--bg-secondary` | `#1B1630` | `#FFFFFF` | Sidebar, header, nested surfaces |
| `--bg-card` | `#211A35` | `#FFFFFF` | Cards, modals, tables |
| `--accent-primary` | `#7855E9` | `#6941C6` | Primary buttons, active nav, focus rings |
| `--accent-secondary` | `#A98BFF` | `#8B68E8` | Highlights, chart accents, secondary badges |
| `--text-primary` | `#F5F2FF` | `#211A35` | Headings, primary labels |
| `--text-secondary` | `#AAA2BD` | `#716B80` | Subtitles, metadata, table headers |
| `--border-subtle` | `#39304F` | `#E8E3F0` | Card borders, dividers, inputs |

## 3. Typography & Shape
- **Font**: System sans-serif stack (`Inter`, `system-ui`, `sans-serif`) with tabular numerals for KPIs and dates.
- **Radii**: Cards & Modals `rounded-2xl` (`16px`), Inputs & Buttons `rounded-xl` (`12px`), Badges `rounded-full`.
- **Touch Targets**: Minimum `44px` height for mobile interactive controls.

## 4. Member Color Identities (Preserved)
- Harshal Bhagat (`HB`): Indigo
- Swayam Thakur (`ST`): Emerald
- Daksh Patil (`DP`): Amber
- Atharv Bhagat (`AB`): Purple
- Kaalvion (`KA`, Admin): Blue
