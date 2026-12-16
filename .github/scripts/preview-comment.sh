#!/usr/bin/env bash
# The one Preview comment per pull request (RIZ-69), found by a marker on its first line.
#   preview-comment.sh find <pr>   prints the comment id, or nothing when there is none
#   preview-comment.sh post <pr>   creates or updates it; the body (Markdown) comes on stdin
# Needs GH_TOKEN and GITHUB_REPOSITORY (both set in GitHub Actions). Only comments written by
# the Actions bot count, so a person quoting the marker cannot redirect the update.
set -euo pipefail

marker='<!-- jejak-preview -->'
bot='github-actions[bot]'
command="${1:-}"
pr="${2:-}"

if [[ ! "$pr" =~ ^[1-9][0-9]*$ ]] || [[ "$command" != find && "$command" != post ]]; then
  echo "usage: preview-comment.sh find|post <pr-number>" >&2
  exit 2
fi

find_comment() {
  gh api "repos/${GITHUB_REPOSITORY}/issues/${pr}/comments" --paginate \
    --jq ".[] | select(.user.login == \"${bot}\" and (.body | startswith(\"${marker}\"))) | .id" |
    head -n 1
}

if [[ "$command" == find ]]; then
  find_comment
  exit 0
fi

body="$(printf '%s\n%s' "$marker" "$(cat)")"
id="$(find_comment)"
if [[ -n "$id" ]]; then
  gh api --method PATCH "repos/${GITHUB_REPOSITORY}/issues/comments/${id}" -f body="$body" >/dev/null
  echo "updated comment ${id}"
else
  gh api --method POST "repos/${GITHUB_REPOSITORY}/issues/${pr}/comments" -f body="$body" >/dev/null
  echo "created comment"
fi
