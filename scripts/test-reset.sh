#!/bin/bash
set -e

REPO_NAME="cacota"
GITHUB_USER=$(gh api user --jq '.login')
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

# Load API key from .env
if [ -f "$PROJECT_DIR/.env" ]; then
  source "$PROJECT_DIR/.env"
fi

if [ -z "$GEMINI_API_KEY" ]; then
  echo "Error: GEMINI_API_KEY not set. Create a .env file with GEMINI_API_KEY=your-key"
  exit 1
fi

echo "=== Cleaning up ==="

# Delete local repo if exists
if [ -d "$PROJECT_DIR/$REPO_NAME" ]; then
  echo "Removing local directory: $PROJECT_DIR/$REPO_NAME"
  rm -rf "$PROJECT_DIR/$REPO_NAME"
fi

# Delete remote repo if exists
if gh repo view "$GITHUB_USER/$REPO_NAME" &>/dev/null; then
  echo "Deleting remote repo: $GITHUB_USER/$REPO_NAME"
  gh repo delete "$GITHUB_USER/$REPO_NAME" --yes
fi

echo ""
echo "=== Running nw init ==="

cd "$PROJECT_DIR"
nw init \
  --name "$REPO_NAME" \
  --description "description cacota" \
  --language typescript \
  --framework express \
  --test-runner vitest \
  --git-provider github \
  --pm-provider github-projects \
  --enable-refiner \
  --enable-developer \
  --model gemini-2.5-flash \
  --api-key "$GEMINI_API_KEY"

echo ""
echo "=== Creating test issue ==="

gh issue create \
  --repo "$GITHUB_USER/$REPO_NAME" \
  --title "Add a hello function" \
  --body "Create a file hello.ts that exports a function returning Hello World, with a test file"

echo ""
echo "=== Done ==="
echo "Repo created: https://github.com/$GITHUB_USER/$REPO_NAME"
echo "Local path: $PROJECT_DIR/$REPO_NAME"
echo ""
echo "Next steps:"
echo "  1. Wait for the refiner to add the 'ready' label (~1-2 min)"
echo "  2. cd $REPO_NAME && nw dev"
