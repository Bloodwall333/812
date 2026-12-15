#!/usr/bin/env bash
# Retry only temporary Maven/Gradle transport failures; never compiler or test errors.
set -euo pipefail
[[ $# -gt 0 ]] || exit 2
log=$(mktemp)
trap 'rm -f "$log"' EXIT
for attempt in 1 2 3; do
  : > "$log"
  set +e
  "$@" 2>&1 | tee "$log"
  status=$?
  set -e
  if [[ "$status" == 0 ]]; then exit 0; fi
  if [[ "$attempt" == 3 ]] || ! grep -Eq 'Could not (resolve|GET|HEAD|get resource|download)' "$log" || ! grep -Eq 'Received status code (429|502|503|504) from server' "$log"; then
    exit "$status"
  fi
  if grep -Eq 'error: (cannot find symbol|incompatible types|invalid method reference)|Compilation error|[Tt]here were failing tests' "$log"; then exit "$status"; fi
  delay=$((45 * attempt))
  printf '::warning::Falha temporária do repositório de dependências. Nova tentativa após %s s (%s/3).\n' "$delay" "$attempt"
  sleep "$delay"
done
exit 1
