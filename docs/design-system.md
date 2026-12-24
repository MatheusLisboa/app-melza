# Design System — Source of Truth (Figma Make)

**Única fonte oficial de interface:**  
[Personal Finance App Design](https://www.figma.com/make/Km6j7YJ5Tb61wYgXP8Q5ud/Personal-Finance-App-Design)  
`fileKey`: `Km6j7YJ5Tb61wYgXP8Q5ud`

Extraído via **Figma MCP** (`get_design_context` → recursos Make):

| Recurso MCP | Conteúdo |
|-------------|----------|
| `src/styles/theme.css` | Tokens de cor, radius, tipografia base |
| `src/styles/fonts.css` | Inter + JetBrains Mono |
| `src/app/App.tsx` | Primitivos de produto, shell, variantes, estados |
| `src/imports/pasted_text/product-brief.md` | Princípios e lista de componentes pretendidos |

Referência local do protótipo: `docs/make-source/App.tsx.txt`  
Arquitetura de domínio: `docs/architecture-workspace.md`

---

## Regras de uso (obrigatórias)

1. Make = Source of Truth. Antes de alterar UI, consultar MCP Figma.
2. Nunca redesenhar telas, alterar UX, simplificar layouts ou substituir componentes.
3. **Nenhum componente novo** sem existir previamente no Make (`App.tsx` primitivos / shell / brief).
4. Tema dark-first; workspace é o contexto visual global (`ws.color`).
5. Transação: **consumiu / pagou / cartão** devem permanecer explícitos (`AttributionTrio`).

---

## Princípios (product brief Make)

- Minimalismo premium, muito espaço, poucos cards
- Nada de aparência ERP / dashboard corporativo
- Dark Mode primeiro
- Ícones Lucide
- Valores monetários com hierarquia forte (JetBrains Mono)

---

## Tokens — Cores

Fonte: `theme.css` + accents do `App.tsx` / brief.

| Token | Valor Make | Uso |
|-------|------------|-----|
| `--background` | `#09090B` | Fundo app |
| `--foreground` | `#FAFAFA` | Texto |
| `--card` | `#111113` | Superfície elevada |
| `--popover` / `--secondary` / `--muted` | `#18181B` | Popovers, secondary |
| `--primary` / `--accent` / `--ring` | `#6366F1` | CTA default, ring |
| `--primary-foreground` | `#ffffff` | Texto em primary |
| `--destructive` | `#EF4444` | Perigo / deve |
| `--muted-foreground` | `rgba(255,255,255,0.45)` | Labels secundários |
| `--border` / `--input` | `rgba(255,255,255,0.06)` | Bordas sutis |
| `--input-background` | `#18181B` | Campo input |
| `--switch-background` | `#3F3F46` | Switch track |
| `--chart-1` | `#6366F1` | Chart / primary |
| `--chart-2` | `#22C55E` | Success / receita |
| `--chart-3` | `#F59E0B` | Warning |
| `--chart-4` | `#EC4899` | Casal / accent |
| `--chart-5` | `#06B6D4` | Highlight |
| `--sidebar` | `#0D0D0F` | Sidebar |
| `--sidebar-border` | `rgba(255,255,255,0.06)` | Borda sidebar |
| Success (brief) | `#22C55E` | Receitas, “recebe” |
| Warning (brief) | `#F59E0B` | Pendente / alerta |
| Surface (brief) | `#18181B` | Surfaces / inputs |

**Workspace accent (não é CSS token fixo):** cor do workspace ativo pinta nav ativa, FAB, CTA primary opcional (`wsColor`). Exemplos no Make: `#6366F1`, `#EC4899`, `#14B8A6`, `#F59E0B`.

Implementação app (referência, não redesenhar): `src/app/globals.css` (HSL equivalents).

---

## Tokens — Tipografia

Fontes: Inter (UI) e JetBrains Mono (dinheiro), via `next/font` em `--font-inter` / `--font-jetbrains`.
A escala vive em `@theme` no `src/app/globals.css` (Tailwind 4). **Não use `text-[Npx]`**: use os nomes abaixo.

| Classe | Tamanho | Uso típico |
|--------|---------|-----------|
| `text-micro` | 10px | rótulos da barra inferior, contadores |
| `text-tiny` | 11px | metadados, rótulos em caixa alta |
| `text-xs` | 12px | legendas, dicas, erros de campo |
| `text-footnote` | 13px | texto secundário, rótulos de campo |
| `text-sm` | 14px | corpo de listas |
| `text-callout` | 15px | corpo principal, mensagens do chat |
| `text-base` | 16px | campos (evita zoom no iOS) |
| `text-headline` | 17px | títulos de seção, TopBar |
| `text-lg` / `text-xl` | 18 / 20px | destaques |
| `text-heading` | 22px | título de página |
| `text-2xl` | 24px | números médios |
| `text-display` | 28px | valor de destaque |
| `text-display-lg` | 32px | saldo do hero |

Classes semânticas continuam em `globals.css` (`text-page-title`, `text-title`, `text-label`, `text-money-lg`…).
O `cn()` (`src/lib/utils.ts`) conhece a escala: `cn("text-footnote", "text-(--color-text-2)")` mantém as duas.

`MoneyDisplay`: `R$` (0.55em, opacity 60%) + inteiro + `,cc` (0.65em, opacity 60%).

---

## Tokens — Espaçamentos

Padrões recorrentes no Make (`App.tsx`), não Variable Collection Figma:

| Padrão | Valor | Uso |
|--------|-------|-----|
| Page X | `px-5` (20px) | Conteúdo mobile |
| Page X auth | `px-6` (24px) | Auth full-bleed |
| TopBar / header | `px-5 py-3` | Shell |
| Stack seções | `gap-3` … `gap-8` | Formulários / onboarding |
| Bottom nav height | `78px` | `BottomNav` |
| FAB offset | `bottom: 90px` + `right-5` | Acima da nav |
| Input height | `50px` | `InputField` |
| Button lg height | `52px` | `Btn` size `lg` |
| StatusBar | `h-11` | Chrome mock |
| Tx row | `py-3` + `gap-3` | `TxRow` |
| Empty state | `py-12 px-6` | `EmptyState` |
| Touch min nav | `min-w-[48px]` | `BottomNav` item |

---

## Tokens — Radius

| Classe | Valor | Uso |
|--------|-------|-----|
| `rounded-sm` | 6px | marcas pequenas |
| `rounded-md` | 8px | itens de menu |
| `rounded-lg` | 10px | botões pequenos, ícones |
| `rounded-xl` | 14px | campos, botões, chips |
| `rounded-2xl` | 16px | cards e linhas |
| `rounded-3xl` | 20px | hero, painéis |
| `rounded-4xl` | 24px | barra inferior (vidro), topo de painéis |
| `rounded-full` | — | avatares, pills, badges |

Não use `rounded-[Npx]`.

---

## Liquid Glass (só na moldura)

Utilitários em `globals.css`: `glass` (barra inferior, painel "Mais"), `glass-thin` (troca de mês fixa) e `glass-edge` (reflexo na borda superior).

- Use **só em elementos fixos sobre conteúdo que rola**. Nunca atrás de valores, cards ou formulários.
- Sem `backdrop-filter`, ou com "reduzir transparência" no sistema, vira superfície sólida (`--glass-solid`).
- Tokens por tema: `--glass-bg`, `--glass-bg-thin`, `--glass-border`, `--glass-highlight`, `--glass-shadow`.

## Painéis, menus e movimento

- **Painéis suspensos:** `DrawerContent` e `DialogContent` flutuam a 8px das bordas, com `rounded-5xl` (32px) e `glass-edge`. O fundo escurece e desfoca de leve.
- **Menus, selects e avisos:** `glass-menu` (vidro mais denso, para texto pequeno).
- **Abas:** `Segmented` (`@/components/design-system`), com a pílula deslizando com mola.
- **Números:** `NumberRoll` faz os dígitos que mudam entrarem rolando.
- **Skeleton:** `skeleton-shimmer` (brilho passando).
- **Brilho:** `hero-glow` só no hero, com `--glow` na cor da maior categoria. No máximo um por tela.
- **Busca rápida:** botão de lupa no topo ou ⌘K / Ctrl+K (`components/shared/quick-search.tsx`).
- Tudo respeita `prefers-reduced-motion` e `prefers-reduced-transparency`.

## Formulários

Um só módulo: `@/components/design-system/form` — `Input`, `Textarea`, `Label`, `Field`, `Select*`.
Todos com 48px de altura, `rounded-xl`, borda `--color-line`, `text-base` e o mesmo foco. `InputField` usa a mesma superfície (`fieldSurface`).
Os antigos `components/ui/{input,label,select,textarea}` foram removidos.

## Vitrine

`/design-system` mostra todos os componentes nos dois temas lado a lado, com dados fictícios. Fica liberada em dev; em produção só com `DS_SHOWCASE=1`.

---

## Componentes de produto (Make `App.tsx`)

Somente estes primitivos/shell são o DS de produto do Make.  
**Não inventar** nomes fora desta lista.

### Avatar

| | |
|--|--|
| Props | `member: { id, name, initials, color }`, `size?: number` (default `36`) |
| Visual | círculo, `initials[0]`, bg = `member.color`, fontSize = `size * 0.36` |
| Estados | — |

### WorkspaceAvatar

| | |
|--|--|
| Props | `ws: { emoji, color, ... }`, `size?: number` (default `40`) |
| Visual | `rounded-2xl`, bg `${color}22`, emoji no centro |
| Estados | — |

### Badge

| | |
|--|--|
| Props | `label`, `color`, `bg` |
| Visual | pill `rounded-full`, `10px`, uppercase, semibold |
| Variantes | por cor (ex.: Deve `#EF4444`, Recebe `#22C55E`) — sem enum fixo |

### Btn

| | |
|--|--|
| Props | `variant`, `size`, `wsColor?`, `fullWidth?`, `icon?`, `disabled?`, `onClick?` |
| Variantes | `primary` \| `secondary` \| `ghost` \| `destructive` |
| Sizes | `sm` → `h-8 px-3 text-xs`; `md` → `h-11 px-4 text-sm`; `lg` → `h-[52px] px-5 text-callout` |
| Primary bg | `wsColor` ou `#6366F1` |
| Secondary | `bg-white/[0.07]` hover `0.11` |
| Ghost | texto `white/50` hover `white/80` + bg `white/[0.06]` |
| Destructive | bg `#EF444422` texto `#EF4444` |
| Estados | `disabled` → `opacity-40` + `pointer-events-none`; `active:scale-[0.97]` |

### InputField

| | |
|--|--|
| Props | `label?`, `type?`, `placeholder?`, `value?`, `onChange?`, `icon?`, `rightEl?`, `hint?` |
| Visual | altura `50px`, bg `#18181B`, border `white/[0.08]`, `rounded-xl` |
| Focus | border `white/20` |
| Padding | left 44 se ícone; right 44 se `rightEl`; senão 16 |
| Hint | `text-xs text-white/30` |

### MoneyDisplay

| | |
|--|--|
| Props | `amount`, `size?: sm\|md\|xl\|2xl`, `color?`, `wsColor?` |
| Sizes | sm `text-lg`; md `text-2xl`; xl `text-[34px]`; 2xl `text-[42px]` |
| Fonte | JetBrains Mono / mono |

### Skeleton

| | |
|--|--|
| Props | `h?`, `w?`, `rounded?` (defaults `h-4`, `w-full`, `rounded-lg`) |
| Estado | `animate-pulse`, bg `white/[0.06]` |

### EmptyState

| | |
|--|--|
| Props | `icon`, `title`, `desc`, `cta?`, `onCta?`, `wsColor?` |
| Visual | ícone box `w-14 h-14 rounded-2xl`; título `15px`; desc `sm white/35` |
| CTA | `Btn secondary sm` |

### Divider

| | |
|--|--|
| Visual | `h-px bg-white/[0.06]` |

### StatusBar

| | |
|--|--|
| Papel | Chrome mock iOS (hora / notch / sinal / bateria) |
| Altura | `h-11`, `px-6` |

### TopBar

| | |
|--|--|
| Props | `title`, `subtitle?`, `onBack?`, `rightEl?`, `wsColor?` |
| Visual | title `17px`; back button `8×8` `rounded-xl` `bg-white/[0.06]` |

### BottomNav

| | |
|--|--|
| Props | `active: ScreenId`, `onNavigate`, `wsColor` |
| Items (fixos) | Início (`dashboard`), Cartões (`cards`), Histórico (`transactions`), Entre Nós (`entre-nos`), Perfil (`profile`) |
| Altura | `78px`; glass `rgba(9,9,11,0.92)` + blur `20px` |
| Ativo | cor = `wsColor`, stroke `2.5`, dot `1×1` |
| Inativo | `rgba(255,255,255,0.3)`, stroke `1.75` |
| Nota | `dashboard-shared` conta como ativo em Início |

### FAB

| | |
|--|--|
| Props | `onPress`, `wsColor` |
| Visual | `14×14` (`w-14 h-14`) `rounded-2xl`; bg/shadow = `wsColor`; Plus 24 |
| Posição | `bottom-[90px] right-5` |
| Estado | `active:scale-95` |

### AttributionTrio

| | |
|--|--|
| Props | `consumer`, `payer`, `cardOwner` (Member) |
| Regra | se os três iguais → **não renderiza** |
| Campos | `consumiu` sempre (se renderiza); `pagou` se ≠ consumer; `cartão` se ≠ payer |

### TxRow

| | |
|--|--|
| Props | `tx`, `onTap?`, `wsColor` |
| Estados | `pending` badge âmbar; `installments` `n/m`x |
| Amount | income `#22C55E` + `+`; expense `white/75` + `−` |
| Subline | trio **ou** `category · date` se trio oculto |

---

## Componentes listados no product brief (catálogo Make)

O brief pede estes nomes. Só entram no DS de produto quando existirem no Make (`App.tsx` ou UI shadcn do Make). Nesta etapa: **mapeamento documental**, sem inventar implementações.

| Brief | Status no Make fonte |
|-------|----------------------|
| Button | = `Btn` (+ shadcn `button.tsx` no pacote Make) |
| Card | shadcn `card.tsx` + superfícies `#111113` no App |
| Input | = `InputField` (+ shadcn `input.tsx`) |
| MoneyInput | não como primitivo isolado no App; valor grande em `transaction-new` |
| DatePicker | shadcn `calendar.tsx` |
| BottomSheet / Modal | shadcn `drawer` / `sheet` / `dialog` |
| Tabs | shadcn `tabs.tsx` |
| Navigation / Sidebar / Bottom Navigation | `BottomNav` (+ shadcn `sidebar`) |
| Charts | shadcn `chart.tsx` |
| Avatar | `Avatar` |
| Workspace Selector | tela `WorkspaceSwitcher` (não primitivo isolado) |
| Category Badge | inline no App / listagens |
| Loan / Subscription / Settlement / Transaction / Dashboard / Stat Card | composições de tela, não primitivos nomeados no App |
| Empty State | `EmptyState` |
| Loading / Skeleton | `Skeleton` |
| Toasts | shadcn `sonner.tsx` |
| Dialogs / Badges | shadcn + `Badge` produto |
| Search | padrão InputField + ícone Search |
| FAB | `FAB` |

**shadcn no Make** (biblioteca de suporte, não inventar além do pacote Make): accordion, alert, alert-dialog, aspect-ratio, avatar, badge, breadcrumb, button, calendar, card, carousel, chart, checkbox, collapsible, command, context-menu, dialog, drawer, dropdown-menu, form, hover-card, input, input-otp, label, menubar, navigation-menu, pagination, popover, progress, radio-group, resizable, scroll-area, select, separator, sheet, sidebar, skeleton, slider, sonner, switch, table, tabs, textarea, toggle, toggle-group, tooltip, ImageWithFallback.

---

## Estados (Make)

| Estado | Tratamento no Make |
|--------|--------------------|
| Loading | `Skeleton` / pulse `white/[0.06]` |
| Empty | `EmptyState` (ícone + título + desc + CTA opcional) |
| Pending (TX) | badge âmbar “Pendente” |
| Disabled (Btn) | opacity 40% |
| Active press | `active:scale-[0.97]` (Btn) / `0.95` (FAB) |
| Focus input | border `white/20` |
| Nav active | `wsColor` + dot |
| Settled / success | telas específicas (ex. Entre Nós) com CheckCircle `#22C55E` |

Estados de produto do brief (offline, erro, primeiro acesso…) devem seguir o mesmo vocabulário visual acima quando implementados — sem novos padrões.

---

## Microinterações (Make)

| Interação | Spec |
|-----------|------|
| Btn / pressable | `active:scale-[0.97]`, transition |
| FAB | `active:scale-95`, shadow `0 8px 32px ${wsColor}55` |
| BottomNav glass | `backdrop-filter: blur(20px)` |
| Hover rows | `hover:bg-white/[0.03]` / superfícies `hover:bg-[#141417]` |
| Onboarding dots | width 20 vs 6, cor primary vs `white/12` |

---

## Mapa de implementação no repositório

| Make | Arquivo app |
|------|-------------|
| Avatar | `design-system/avatar.tsx` (+ `shared/member-avatar` wrapper) |
| WorkspaceAvatar | `design-system/workspace-avatar.tsx` |
| Badge | `design-system/badge.tsx` |
| Btn | `design-system/btn.tsx` |
| InputField | `design-system/input-field.tsx` |
| MoneyDisplay | `design-system/money-display.tsx` |
| Skeleton | `design-system/skeleton.tsx` (`DsSkeleton`) |
| EmptyState | `design-system/empty-state.tsx` |
| Divider | `design-system/divider.tsx` |
| StatusBar | `design-system/status-bar.tsx` |
| TopBar | `design-system/top-bar.tsx` |
| BottomNav | `design-system/bottom-nav.tsx` (mobile = 5 itens + `wsColor`) |
| FAB | `design-system/fab.tsx` |
| AttributionTrio | `design-system/attribution-trio.tsx` |
| TxRow | `design-system/tx-row.tsx` |
| Balance (composição) | `design-system/balance-card.tsx` |

Accent de workspace: `workspaceAccent()` em `lib/utils/workspace.ts` (PERSONAL/COUPLE/FAMILY/SHARED).

---

## Changelog documental

| Data | Origem | Mudança |
|------|--------|---------|
| 2026-07-14 | MCP Make | Extração SoT documentada |
| 2026-07-14 | MCP Make | Primitivos Make implementados em `design-system/`; BottomNav Make no shell mobile |
| 2026-12-24 | Código | Tailwind 4; escala tipográfica e de cantos nomeada; Liquid Glass na moldura; formulários unificados; vitrine `/design-system` |
| 2026-12-24 | Código | Painéis suspensos, glass-menu, Segmented, NumberRoll, shimmer, hero-glow, busca rápida |
