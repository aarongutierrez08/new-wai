#!/bin/bash
set -e

REPO_NAME="wai-e2e-test"
GITHUB_USER=$(gh api user --jq '.login')
REPO="$GITHUB_USER/$REPO_NAME"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
MAX_WAIT=600  # 10 minutes max per step
POLL_INTERVAL=15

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

# Load API key from .env
if [ -f "$PROJECT_DIR/.env" ]; then
  source "$PROJECT_DIR/.env"
fi

if [ -z "$GEMINI_API_KEY" ]; then
  fail "GEMINI_API_KEY not set. Create a .env file with GEMINI_API_KEY=your-key"
fi

# Check gemini CLI is installed
if ! command -v gemini &>/dev/null; then
  fail "Gemini CLI not found. Install it with: npm install -g @google/gemini-cli"
fi

# ─── Step 1: Cleanup ────────────────────────────────────────────────────────

step "Step 1/8: Cleanup"

if [ -d "$PROJECT_DIR/$REPO_NAME" ]; then
  echo "  Removing local directory: $PROJECT_DIR/$REPO_NAME"
  rm -rf "$PROJECT_DIR/$REPO_NAME"
fi

if gh repo view "$REPO" &>/dev/null; then
  echo "  Deleting remote repo: $REPO"
  gh repo delete "$REPO" --yes
fi

ok "Clean slate"

# ─── Step 2: Init ───────────────────────────────────────────────────────────

step "Step 2/8: Running nw init"

cd "$PROJECT_DIR"
nw init \
  --name "$REPO_NAME" \
  --description "E2E test project for new-wai" \
  --language typescript \
  --framework none \
  --test-runner vitest \
  --git-provider github \
  --pm-provider github-projects \
  --enable-refiner \
  --enable-developer \
  --tdd \
  --install-skills \
  --model gemini-2.5-flash-lite \
  --api-key "$GEMINI_API_KEY"

ok "Repository created: $REPO"

# ─── Step 3: Verify setup ──────────────────────────────────────────────────

step "Step 3/8: Verifying setup"

for file in ".github/workflows/refiner.yml" ".github/workflows/developer.yml" ".github/scripts/refiner.mjs" ".github/scripts/developer.mjs" ".wai/context.md" "package.json"; do
  if gh api "repos/$REPO/contents/$file" --silent &>/dev/null; then
    ok "File exists: $file"
  else
    fail "Missing file: $file"
  fi
done

LABELS=$(gh label list --repo "$REPO" --json name --jq '.[].name' | sort)
for label in "ready" "in-progress" "in-review" "needs-clarification" "feat" "fix" "size/S" "size/M" "size/L"; do
  if echo "$LABELS" | grep -q "^${label}$"; then
    ok "Label exists: $label"
  else
    fail "Missing label: $label"
  fi
done

# ─── Step 4: Create test issue ──────────────────────────────────────────────

step "Step 4/8: Creating test issue"

ISSUE_URL=$(gh issue create \
  --repo "$REPO" \
  --title "Create a sum function" \
  --body "Create a file src/sum.ts that exports a function \`sum(a: number, b: number): number\` that returns the sum of two numbers. Include a test file src/sum.test.ts that tests the function with at least 3 cases." \
  2>&1)

ISSUE_NUMBER=$(echo "$ISSUE_URL" | grep -oP '\d+$')
ok "Issue #$ISSUE_NUMBER created: $ISSUE_URL"

# ─── Step 5: Wait for refiner ──────────────────────────────────────────────

step "Step 5/8: Waiting for Refiner Agent (GitHub Actions)"

echo "  Polling for refiner workflow to complete..."
elapsed=0

while [ $elapsed -lt $MAX_WAIT ]; do
  REFINER_STATUS=$(gh run list --repo "$REPO" --workflow "refiner.yml" --limit 1 --json status,conclusion --jq '.[0]' 2>/dev/null || echo "")

  if echo "$REFINER_STATUS" | grep -q '"status":"completed"'; then
    if echo "$REFINER_STATUS" | grep -q '"conclusion":"failure"'; then
      fail "Refiner workflow failed. Check: https://github.com/$REPO/actions"
    fi

    ok "Refiner workflow completed"

    ISSUE_LABELS=$(gh issue view "$ISSUE_NUMBER" --repo "$REPO" --json labels --jq '.labels[].name' | tr '\n' ', ')
    ok "Labels: $ISSUE_LABELS"

    if echo "$ISSUE_LABELS" | grep -q "ready"; then
      ok "Issue has 'ready' label — ready for developer"
      break
    elif echo "$ISSUE_LABELS" | grep -q "needs-clarification"; then
      warn "Refiner asked for clarification. Check the issue comments:"
      gh issue view "$ISSUE_NUMBER" --repo "$REPO" --json comments --jq '.comments[-1].body' 2>/dev/null | sed 's/^/    /'
      fail "Cannot continue — refiner needs clarification"
    else
      BODY=$(gh issue view "$ISSUE_NUMBER" --repo "$REPO" --json body --jq '.body')
      if echo "$BODY" | grep -q "## Issue Refinement"; then
        ok "Issue refined but no 'ready' label. Check manually."
      fi
      fail "Refiner completed but issue is not in expected state (labels: $ISSUE_LABELS)"
    fi
  fi

  echo "  ⏳ Waiting... ($elapsed/${MAX_WAIT}s)"
  sleep $POLL_INTERVAL
  elapsed=$((elapsed + POLL_INTERVAL))
done

if [ $elapsed -ge $MAX_WAIT ]; then
  fail "Timeout waiting for refiner after ${MAX_WAIT}s"
fi

# ─── Step 6: Pull changes from refiner ──────────────────────────────────────

step "Step 6/8: Syncing local repo"

cd "$PROJECT_DIR/$REPO_NAME"
git pull --rebase
ok "Local repo synced with remote"

# ─── Step 7: Run developer agent locally ─────────────────────────────────────

step "Step 7/8: Running Developer Agent locally (nw dev)"

echo "  Starting nw dev in background..."

# Run nw dev in background, capture its PID
cd "$PROJECT_DIR/$REPO_NAME"
nw dev &
NW_DEV_PID=$!

# Poll for PR creation
echo "  Polling for PR creation..."
elapsed=0

while [ $elapsed -lt $MAX_WAIT ]; do
  PR_COUNT=$(gh pr list --repo "$REPO" --json number --jq 'length' 2>/dev/null || echo "0")

  if [ "$PR_COUNT" -gt 0 ]; then
    # Kill nw dev
    kill $NW_DEV_PID 2>/dev/null || true
    wait $NW_DEV_PID 2>/dev/null || true

    PR_URL=$(gh pr list --repo "$REPO" --limit 1 --json url --jq '.[0].url')
    PR_TITLE=$(gh pr list --repo "$REPO" --limit 1 --json title --jq '.[0].title')
    PR_BRANCH=$(gh pr list --repo "$REPO" --limit 1 --json headRefName --jq '.[0].headRefName')

    ok "PR created: $PR_URL"
    ok "Title: $PR_TITLE"
    ok "Branch: $PR_BRANCH"

    ISSUE_LABELS=$(gh issue view "$ISSUE_NUMBER" --repo "$REPO" --json labels --jq '.labels[].name' | tr '\n' ', ')
    if echo "$ISSUE_LABELS" | grep -q "in-review"; then
      ok "Issue label updated to 'in-review'"
    else
      warn "Issue label not updated to 'in-review' (current: $ISSUE_LABELS)"
    fi
    break
  fi

  # Check if nw dev is still running
  if ! kill -0 $NW_DEV_PID 2>/dev/null; then
    warn "nw dev process exited. Checking if PR was created..."
    PR_COUNT=$(gh pr list --repo "$REPO" --json number --jq 'length' 2>/dev/null || echo "0")
    if [ "$PR_COUNT" -gt 0 ]; then
      PR_URL=$(gh pr list --repo "$REPO" --limit 1 --json url --jq '.[0].url')
      ok "PR created: $PR_URL"
      break
    fi
    fail "nw dev exited without creating a PR"
  fi

  echo "  ⏳ Waiting... ($elapsed/${MAX_WAIT}s)"
  sleep $POLL_INTERVAL
  elapsed=$((elapsed + POLL_INTERVAL))
done

# Ensure nw dev is stopped
kill $NW_DEV_PID 2>/dev/null || true
wait $NW_DEV_PID 2>/dev/null || true

if [ $elapsed -ge $MAX_WAIT ]; then
  fail "Timeout waiting for developer after ${MAX_WAIT}s"
fi

# ─── Step 8: Summary ───────────────────────────────────────────────────────

step "Step 8/8: Results"

cd "$PROJECT_DIR"

echo -e "  ${GREEN}Full e2e flow completed successfully!${NC}"
echo ""
echo "  Repo:   https://github.com/$REPO"
echo "  Issue:  https://github.com/$REPO/issues/$ISSUE_NUMBER"
echo "  PR:     $PR_URL"
echo "  Local:  $PROJECT_DIR/$REPO_NAME"
echo ""
echo -e "  ${YELLOW}To cleanup: gh repo delete $REPO --yes && rm -rf $PROJECT_DIR/$REPO_NAME${NC}"
