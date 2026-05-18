#!/bin/bash
set -e

REPO_NAME="my-investments"
PROJECT_DESC="Investment portfolio tracker — track purchases, categories and custom labels"
GITHUB_USER=$(gh api user --jq '.login')
REPO="$GITHUB_USER/$REPO_NAME"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m'

step() { echo -e "\n${CYAN}══════════════════════════════════════${NC}"; echo -e "${CYAN}  $1${NC}"; echo -e "${CYAN}══════════════════════════════════════${NC}\n"; }
ok()   { echo -e "${GREEN}  ✓ $1${NC}"; }
warn() { echo -e "${YELLOW}  ⚠ $1${NC}"; }
fail() { echo -e "${RED}  ✗ $1${NC}"; exit 1; }

# Load API key
if [ -f "$PROJECT_DIR/.env" ]; then
  source "$PROJECT_DIR/.env"
fi

if [ -z "$GEMINI_API_KEY" ]; then
  fail "GEMINI_API_KEY not set. Create a .env file at the repo root with GEMINI_API_KEY=your-key"
fi

# ─── Step 1: Safety checks ──────────────────────────────────────────────────

step "Step 1/4: Pre-flight checks"

if [ -d "$PROJECT_DIR/$REPO_NAME" ]; then
  fail "Local directory $PROJECT_DIR/$REPO_NAME already exists. Remove it manually before re-running this script."
fi

if gh repo view "$REPO" &>/dev/null; then
  fail "Remote repo $REPO already exists. Delete it manually before re-running this script."
fi

if ! command -v nw &>/dev/null; then
  fail "nw CLI not found. Build and link it first: pnpm -r build && pnpm --filter new-wai link --global"
fi

if ! command -v gemini &>/dev/null; then
  fail "gemini CLI not found. Install it with: npm install -g @google/gemini-cli"
fi

ok "Ready to initialize $REPO"

# ─── Step 2: nw init ────────────────────────────────────────────────────────

step "Step 2/4: Running nw init"

cd "$PROJECT_DIR"
nw init \
  --name "$REPO_NAME" \
  --description "$PROJECT_DESC" \
  --language typescript \
  --framework nextjs \
  --test-runner vitest \
  --git-provider github \
  --pm-provider github-projects \
  --enable-refiner \
  --enable-developer \
  --tdd \
  --install-skills \
  --model gemini-2.5-flash \
  --api-key "$GEMINI_API_KEY"

ok "Repository created: https://github.com/$REPO"

# ─── Step 3: Create initial issues ──────────────────────────────────────────

step "Step 3/4: Creating initial issues"

ISSUE_1_BODY=$(cat <<'EOF'
Set up the data model and storage layer for the investment portfolio.

## Goal

Allow the application to persist and retrieve investments from a JSON file on disk.

## Data model

Define TypeScript types for:

- **Investment**: an individual purchase. Fields: id (uuid), instrument (string, e.g. "AAPL" or "BTC"), amount (number, how many units), price (number, price per unit at purchase), purchaseDate (ISO date string), categoryId (reference), labelIds (array of references), notes (optional string).
- **Category**: a high-level classification. Fields: id, name (e.g. "Stocks", "Crypto", "Bonds"), color (hex string).
- **Label**: a user-defined tag. Fields: id, name (e.g. "long-term", "high-risk"), color.

## Storage

Create a storage module that reads and writes to `data/portfolio.json`. The file holds `{ investments: [], categories: [], labels: [] }`.

Expose functions:
- `readAll()` — returns the full portfolio
- `addInvestment(investment)`, `removeInvestment(id)`, `updateInvestment(id, patch)`
- `addCategory(category)`, `removeCategory(id)` (fail if used by an investment)
- `addLabel(label)`, `removeLabel(id)` (strip from investments on delete)

## Tests

Include unit tests for the storage functions using a temp file. Tests must cover: add + read roundtrip, update merges fields, remove deletes only the targeted item, removeCategory fails when category is in use, removeLabel strips label from investments.
EOF
)

ISSUE_1_URL=$(gh issue create \
  --repo "$REPO" \
  --title "Setup base data model and storage layer" \
  --body "$ISSUE_1_BODY" \
  2>&1)
ISSUE_1_NUMBER=$(echo "$ISSUE_1_URL" | grep -oP '\d+$')
ok "Issue #$ISSUE_1_NUMBER created: Setup base data model and storage layer"

ISSUE_2_BODY=$(cat <<'EOF'
Show the list of investments on the home page of the Next.js app.

## Goal

The user opens `/` and sees a table listing all their investments, pulled from the storage layer.

## UI

The home page shows:
- A heading "My portfolio"
- If there are no investments: a message "No investments yet. Add your first one."
- If there are investments: a table with columns Instrument, Category, Amount, Price, Purchase date, Labels, Total invested (amount × price).
- Each row shows the category name and color, and the list of label names.

## Implementation

- The home page is a React Server Component that calls the storage layer directly (do NOT add an API route for this).
- Use Tailwind CSS for styles (add Tailwind to the project if it was not configured during scaffolding).
- Keep the page accessible: semantic table, proper headings.

## Tests

Add tests that:
- Render the page with an empty portfolio and verify the empty-state message appears.
- Render the page with 2 investments and verify both appear in the table with their correct fields.

Use React Testing Library + Vitest. Mock the storage layer in the tests.
EOF
)

ISSUE_2_URL=$(gh issue create \
  --repo "$REPO" \
  --title "Show investments list on the home page" \
  --body "$ISSUE_2_BODY" \
  2>&1)
ISSUE_2_NUMBER=$(echo "$ISSUE_2_URL" | grep -oP '\d+$')
ok "Issue #$ISSUE_2_NUMBER created: Show investments list on the home page"

echo ""
echo "  ${YELLOW}The Refiner Agent (GitHub Actions) is now processing these issues.${NC}"
echo "  ${YELLOW}They will get the 'ready' label once refined.${NC}"

# ─── Step 4: Start nw dev ───────────────────────────────────────────────────

step "Step 4/4: Starting nw dev (local developer agent)"

cd "$PROJECT_DIR/$REPO_NAME"

echo "  Entering polling mode. When an issue gets the 'ready' label,"
echo "  the local developer agent (Gemini CLI) will implement it."
echo ""
echo -e "  ${YELLOW}Press Ctrl+C to stop.${NC}"
echo ""

exec nw dev
