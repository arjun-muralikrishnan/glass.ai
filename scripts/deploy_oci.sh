#!/usr/bin/env bash

set -euo pipefail

OCI_NAMESPACE="${OCI_NAMESPACE_NAME:-${OCI_NAMESPACE:-}}"
OCI_BUCKET="${OCI_BUCKET_NAME:-${OCI_BUCKET:-}}"

if [[ -z "$OCI_NAMESPACE" || -z "$OCI_BUCKET" ]]; then
  echo "Set OCI_NAMESPACE_NAME (or OCI_NAMESPACE) and OCI_BUCKET_NAME (or OCI_BUCKET)." >&2
  exit 1
fi

if ! command -v oci >/dev/null 2>&1; then
  echo "OCI CLI ('oci') is required." >&2
  exit 1
fi

npm run build

OCI_OBJECT_PREFIX="${OCI_OBJECT_PREFIX:-}"
OCI_OBJECT_PREFIX="${OCI_OBJECT_PREFIX#/}"
OCI_OBJECT_PREFIX="${OCI_OBJECT_PREFIX%/}"

upload_args=(--namespace-name "$OCI_NAMESPACE" --bucket-name "$OCI_BUCKET" --src-dir out --overwrite)
if [[ -n "$OCI_OBJECT_PREFIX" ]]; then
  upload_args+=(--object-prefix "$OCI_OBJECT_PREFIX")
fi

oci os object bulk-upload "${upload_args[@]}" --include '*.html' --content-type text/html
oci os object bulk-upload "${upload_args[@]}" --include '*.js' --include '*.mjs' --content-type application/javascript
oci os object bulk-upload "${upload_args[@]}" --include '*.css' --content-type text/css
oci os object bulk-upload "${upload_args[@]}" --include '*.json' --content-type application/json

oci os object bulk-upload "${upload_args[@]}" \
  --exclude '*.html' \
  --exclude '*.js' \
  --exclude '*.mjs' \
  --exclude '*.css' \
  --exclude '*.json'
