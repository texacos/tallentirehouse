"""Read-only media dry-run. Input comes from dry-run-input.sql via the read tool.

No database writes, registration, uploads, moves or deletion. Downloads are
streamed solely from this app's existing delivery URLs, with resumable local
checkpoints. Raw bytes are never saved in the project or sent elsewhere.
Run: python3 .lovable/media/dry-run.py INPUT.json OUTPUT_DIR
"""
import base64
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urlsplit

import requests

ROOT = Path(__file__).resolve().parents[2]
LOCAL = "http://localhost:8080"
PRIMARY = "https://tallentirehouse.com"
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg", ".avif", ".ico"}
VIDEO_EXT = {".mp4", ".webm", ".mov"}


def group_key(url):
    """Known generated renditions share a candidate asset, never a physical file."""
    match = re.match(r"/api/public/(product|hero)-images/([^/]+)/", url)
    if match:
        return f"{match[1]}:{match[2]}"
    match = re.match(r"(/products/[^/]+/\d+)(?:-w\d+)?\.\w+$", url)
    if match:
        return f"static:{match[1]}"
    return url


def main():
    source = json.loads(Path(sys.argv[1]).read_text())
    output = Path(sys.argv[2])
    output.mkdir(parents=True, exist_ok=True)
    checkpoint_path = output / "checkpoint.json"
    checkpoint = json.loads(checkpoint_path.read_text()) if checkpoint_path.exists() else {}
    items = []
    for obj in source["objects"]:
        prefix = "product-images" if obj["bucket_id"] == "product-images" else "hero-images"
        meta = obj["metadata"] or {}
        url = f"/api/public/{prefix}/{obj['name']}"
        items.append({"key": f"{obj['bucket_id']}:{obj['name']}", "url": url,
                      "source": "cloud", "bytes": int(meta.get("size", 0)),
                      "fingerprint": str(meta.get("eTag", "")) + str(meta.get("lastModified", "")),
                      "role": "original" if "/original/" in obj["name"] else "derivative"})

    for file in sorted((ROOT / "public").rglob("*")):
        if file.is_file() and file.suffix.lower() in IMAGE_EXT | VIDEO_EXT:
            url = "/" + str(file.relative_to(ROOT / "public"))
            items.append({"key": "static:" + url, "url": url, "source": "static",
                          "bytes": file.stat().st_size,
                          "sha256": hashlib.sha256(file.read_bytes()).hexdigest(),
                          "role": "derivative" if re.search(r"-w\d+\.", url) else "delivery"})

    pointer_sources = {}
    for pointer in sorted((ROOT / "src").rglob("*.asset.json")):
        asset = json.loads(pointer.read_text())
        if Path(asset.get("original_filename", "")).suffix.lower() not in IMAGE_EXT | VIDEO_EXT:
            continue
        url = asset["url"]
        items.append({"key": "cdn:" + asset["asset_id"], "url": url, "source": "cdn",
                      "bytes": asset.get("size", 0), "fingerprint": asset.get("asset_id", ""),
                      "original_filename": asset.get("original_filename"), "role": "delivery"})
        pointer_sources[str(pointer.relative_to(ROOT))] = url

    refs = source["references"]
    # Preserve each code-backed association without attempting to rewrite it.
    for code in sorted((ROOT / "src").rglob("*")):
        if code.suffix not in {".ts", ".tsx", ".css"}:
            continue
        text = code.read_text()
        for path, url in pointer_sources.items():
            alias = "@/" + path.removeprefix("src/")
            if alias in text or Path(path).name in text:
                refs.append({"context_type": "code", "context_id": str(code.relative_to(ROOT)),
                             "slot": "asset_pointer", "position": 0, "url": url})
        for url in sorted(set(re.findall(r"[\"'](/(?:products|images)/[^\"']+\.(?:jpg|png|webp|svg))[\"']", text))):
            refs.append({"context_type": "code", "context_id": str(code.relative_to(ROOT)),
                         "slot": "static", "position": 0, "url": url})

    # Hash all currently stored files sequentially, in bounded logical batches.
    # Persist every successful result; errors are retried on the next invocation.
    session = requests.Session()
    for i, item in enumerate(items):
        previous = checkpoint.get(item["key"])
        if previous and previous.get("fingerprint") == item.get("fingerprint") and previous.get("status") == "ok" and item["source"] != "static":
            item.update(previous)
        elif item["source"] == "static":
            item["status"] = "ok"
        else:
            try:
                if not item["url"].startswith("/") or item["url"].startswith("//"):
                    raise ValueError("Unexpected non-app locator; manual verification required")
                host = PRIMARY if item["source"] == "cdn" else LOCAL
                with session.get(host + item["url"], stream=True, timeout=(10, 30), allow_redirects=False) as response:
                    response.raise_for_status()
                    if response.is_redirect:
                        raise ValueError("Redirect requires manual verification")
                    digest = hashlib.sha256()
                    length = 0
                    for chunk in response.iter_content(65536):
                        length += len(chunk)
                        if length > 100 * 1024 * 1024:
                            raise ValueError("Audit per-file safety limit reached")
                        digest.update(chunk)
                    if length != item["bytes"]:
                        raise ValueError(f"Metadata size mismatch: {length} vs {item['bytes']}")
                    item.update(sha256=digest.hexdigest(), status="ok")
            except Exception as error:
                item.update(status="error", error=str(error))
        checkpoint[item["key"]] = item
        checkpoint_path.write_text(json.dumps(checkpoint, indent=2))
        if (i + 1) % 25 == 0 or i + 1 == len(items):
            print(f"Checked {i + 1}/{len(items)} files; batch {(i // 25) + 1}", flush=True)

    urls = {i["url"]: i for i in items}
    referenced_groups = {group_key(r["url"]) for r in refs if not r["url"].startswith("data:")}
    missing = []
    embedded_bytes = 0
    for ref in refs:
        url = ref["url"]
        if url.startswith("data:"):
            try:
                data = base64.b64decode(url.split(",", 1)[1], validate=True)
                ref["embedded_sha256"] = hashlib.sha256(data).hexdigest()
                ref["embedded_bytes"] = len(data)
                embedded_bytes += len(data)
                ref["url"] = "embedded:" + ref["embedded_sha256"]
            except Exception:
                missing.append({**ref, "url": "embedded:invalid", "error": "Invalid embedded bytes"})
        elif url not in urls:
            # Non-app external references are reported, never fetched blindly.
            missing.append(ref)
    duplicates = defaultdict(list)
    for item in items:
        if item.get("sha256"):
            duplicates[item["sha256"]].append(item)
    duplicates = [v for v in duplicates.values() if len(v) > 1]
    unused = [i for i in items if group_key(i["url"]) not in referenced_groups]
    originals = [i for i in items if i["role"] == "original"]
    known_groups = {group_key(i["url"]) for i in items}
    original_groups = {group_key(i["url"]) for i in originals}
    result = {
        "captured_at": source["captured_at"], "mode": "dry_run", "registration_performed": False,
        "source_counts": source["counts"], "physical_files": len(items),
        "by_source": dict(Counter(i["source"] for i in items)),
        "physical_bytes": sum(i["bytes"] for i in items), "embedded_bytes": embedded_bytes,
        "cloud_original_bytes": sum(i["bytes"] for i in originals if i["source"] == "cloud"),
        "cloud_derivative_bytes": sum(i["bytes"] for i in items if i["source"] == "cloud" and i["role"] == "derivative"),
        "candidate_asset_groups": len(known_groups), "references": len(refs),
        "references_by_context": dict(Counter(r["context_type"] for r in refs)),
        "unused_files": len(unused), "unused_bytes": sum(i["bytes"] for i in unused),
        "unused_cloud_groups": sorted({group_key(i["url"]) for i in unused if i["source"] == "cloud"}),
        "cloud_groups_without_original": sorted({group_key(i["url"]) for i in items if i["source"] == "cloud"} - original_groups),
        "duplicate_groups": len(duplicates),
        "exact_duplicate_potential_bytes": sum(sum(i["bytes"] for i in d) - d[0]["bytes"] for d in duplicates),
        "errors": [i for i in items if i.get("status") != "ok"], "missing_or_external_references": missing,
        "items": items, "assignments": refs, "duplicate_files": duplicates,
        "limitations": ["Candidate grouping is not registration or physical consolidation.",
                       "Static/CDN delivery files are not guaranteed to be original uploads.",
                       "Unused classification covers discovered current assignments, not all historic revisions or external consumers.",
                       "Storage allowance, billing rates and previous-version classification are not available from this inventory."]}
    (output / "report.json").write_text(json.dumps(result, indent=2))
    summary = {k: v for k, v in result.items() if k not in {"items", "assignments", "duplicate_files"}}
    (output / "summary.json").write_text(json.dumps(summary, indent=2))
    print(json.dumps(summary, indent=2), flush=True)


if __name__ == "__main__":
    main()