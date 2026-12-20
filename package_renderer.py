import argparse
import hashlib
import json
import re
import struct
from pathlib import Path

STYLESHEET_LINK = re.compile(
    rb'<link\b(?=[^>]*\brel="stylesheet")(?=[^>]*\bhref="/assets/([\w.-]+\.css)")[^>]*>',
    re.IGNORECASE,
)
ENTRY_SCRIPT = re.compile(rb'<script\b[^>]*\bsrc="/assets/([\w.-]+\.js)"')
BLOCK_SIZE = 4 * 1024 * 1024


def inline_overlay_styles(page, assets_dir):
    """Keep the overlay shell and stylesheet in the same HTML response."""
    links = list(STYLESHEET_LINK.finditer(page))
    if not links:
        raise ValueError("The renderer HTML has no local stylesheet")

    def replace_link(match):
        asset = assets_dir / match.group(1).decode("ascii")
        styles = asset.read_bytes()
        styles = re.sub(rb'^@charset\s+"UTF-8";\s*', b"", styles, count=1, flags=re.I)
        if not styles.strip() or re.search(rb"</\s*style\b", styles, re.I):
            raise ValueError(f"Unable to inline {asset.name}")
        return b"<style>\n" + styles + b"\n</style>"

    return STYLESHEET_LINK.sub(replace_link, page)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def append_file(payload, data):
    entry = {
        "size": len(data),
        "offset": str(len(payload)),
        "integrity": {
            "algorithm": "SHA256",
            "hash": digest(data),
            "blockSize": BLOCK_SIZE,
            "blocks": [
                digest(data[start : start + BLOCK_SIZE])
                for start in range(0, len(data), BLOCK_SIZE)
            ],
        },
    }
    payload.extend(data)
    return entry


def verify_files(files, payload):
    for name, entry in files.items():
        if "files" in entry:
            verify_files(entry["files"], payload)
        elif "offset" in entry and "integrity" in entry:
            start = int(entry["offset"])
            if digest(payload[start : start + entry["size"]]) != entry["integrity"]["hash"]:
                raise ValueError(f"Archive integrity mismatch for {name}")


def package_renderer(source, dist, output):
    if source.resolve() == output.resolve():
        raise ValueError("Choose a separate output path from the source archive")
    archive = source.read_bytes()
    prefix, header_size, _, json_size = struct.unpack_from("<4I", archive)
    if prefix != 4:
        raise ValueError("Unrecognized ASAR header")
    header = json.loads(archive[16 : 16 + json_size])
    files = header["files"]
    payload = bytearray(archive[8 + header_size :])
    assets_dir = dist / "assets"
    page = (dist / "index.html").read_bytes()
    entry_script = ENTRY_SCRIPT.search(page)
    if not entry_script:
        raise ValueError("Missing renderer entry script")
    script = (assets_dir / entry_script.group(1).decode("ascii")).read_bytes()
    if "ตัวกรองแนะนำ".encode() not in script:
        raise ValueError("The renderer build must include the Thai recommendations")
    page = inline_overlay_styles(page, assets_dir)

    assets = files["assets"]["files"]
    for asset in sorted(assets_dir.iterdir()):
        if asset.is_file():
            data = asset.read_bytes()
            previous_hash = assets.get(asset.name, {}).get("integrity", {}).get("hash")
            if previous_hash != digest(data):
                assets[asset.name] = append_file(payload, data)
    files["index.html"] = append_file(payload, page)

    thai = files["data"]["files"]["th"]["files"]
    if not thai["stats.ndjson"].get("integrity"):
        raise ValueError("Missing Thai stat data in the source archive")
    thai["client_strings.js"] = append_file(
        payload, (dist / "data/th/client_strings.js").read_bytes()
    )
    verify_files(files, payload)

    metadata = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode()
    padding = b"\0" * (-len(metadata) % 4)
    frame = struct.pack(
        "<4I", 4, 8 + len(metadata) + len(padding),
        4 + len(metadata) + len(padding), len(metadata),
    )
    with output.open("xb") as result:
        result.write(frame + metadata + padding)
        result.write(payload)
    print("Verified packaged files and inline overlay styles")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Package the patched EE2 v1.0.104 renderer.")
    parser.add_argument("source", type=Path, help="Thai-patched v1.0.104 app.asar")
    parser.add_argument("dist", type=Path, help="Patched renderer's dist directory")
    parser.add_argument("output", type=Path, help="Path for the new app.asar")
    args = parser.parse_args()
    package_renderer(args.source, args.dist, args.output)
