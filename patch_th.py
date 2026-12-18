from collections import defaultdict
from copy import deepcopy
import hashlib
import json
import argparse
from pathlib import Path
import re
import struct

parser = argparse.ArgumentParser(description="Build the Thai patch for Exiled Exchange 2 v1.0.104.")
parser.add_argument("source", type=Path, help="Unmodified v1.0.104 app.asar")
parser.add_argument("output", type=Path, help="Path for the patched archive")
args = parser.parse_args()
if args.output.resolve() == args.source.resolve():
    parser.error("Choose a separate output path.")
raw = args.source.read_bytes()
_, header_size, _, json_size = struct.unpack_from("<4I", raw)
header = json.loads(raw[16:16 + json_size])
payload = raw[8 + header_size:]
entry = header["files"]["data"]["files"]["th"]["files"]["stats.ndjson"]
offset = int(entry["offset"])
old_size = entry["size"]
lines = payload[offset:offset + old_size].decode().splitlines()
skill_name = "กับดักสะเก็ดระเบิด"
assert not any(skill_name in line for line in lines)
skill = {
    "ref": "Grants Skill: Shrapnel Trap",
    "better": 0,
    "matchers": [
        {"string": f"ให้สกิล: {skill_name}"},
        {"string": f"ให้สกิล: <size:37>{{{skill_name}}}"},
    ],
    "trade": {"ids": None},
}
lines.append(json.dumps(skill, ensure_ascii=False))
rows = [json.loads(line) for line in lines]
stats = [stat for row in rows for stat in row.get("stats", [row])]
owners = defaultdict(set)
candidates = defaultdict(list)
for index, stat in enumerate(stats):
    for matcher in stat["matchers"]:
        owners[matcher.get("advanced") or matcher["string"]].add(index)
        changes = {}
        for key in ("string", "advanced"):
            if key in matcher:
                value = matcher[key]
                plain = re.sub(r"<size:[0-9]+>\{([^{}]+)\}", r"\1", value)
                normalized = re.sub(r"(?<!#)\+#", "#", plain)
                changes[key] = normalized
        candidate = deepcopy(matcher)
        candidate.update(changes)
        if matcher != candidate:
            candidates[candidate.get("advanced") or candidate["string"]].append((index, candidate))

added = []
skipped = []
for key, group in candidates.items():
    indexes_for_key = {index for index, _ in group}
    signatures = {json.dumps(matcher, sort_keys=True) for _, matcher in group}
    if key in owners or len(indexes_for_key) != 1 or len(signatures) != 1:
        skipped.append(key)
        continue
    index, candidate = group[0]
    stats[index]["matchers"].append(candidate)
    added.append((stats[index]["ref"], key))

assert ("Grants Skill: Parry", "ให้สกิล: แพรี่") in added
assert any(ref == "Skills which Throw Traps have +# Cooldown Use" for ref, _ in added)
data = ("\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n").encode()
print(f"Checked {len(stats)} Thai stat definitions, added {len(added)} variants, skipped {len(skipped)} overlapping keys.")
args.output.with_suffix(".audit.json").write_text(json.dumps({"definitions": len(stats), "added": added, "skipped": skipped}, ensure_ascii=False, indent=2), encoding="utf-8")
def entries(tree):
    for value in tree["files"].values():
        if "files" in value:
            yield from entries(value)
        elif "offset" in value:
            yield value

def fnv(text):
    value = 2166136261
    for byte in text.encode():
        value = ((value ^ byte) * 16777619) & 0xffffffff
    return value

def indexes(text):
    refs, matchers = [], []
    position = 0
    for line in text.splitlines(keepends=True):
        row = json.loads(line)
        for stat in row.get("stats", [row]):
            refs.append((fnv(stat["ref"]), position))
            for matcher in stat["matchers"]:
                matchers.append((fnv(matcher.get("advanced") or matcher["string"]), position))
        position += len(line.encode("utf-16-le")) // 2
    return [b"".join(struct.pack("<II", *row) for row in sorted(index, key=lambda row: row[0])) for index in (refs, matchers)]

files = header["files"]["data"]["files"]["th"]["files"]
names = ["stats-ref.index.bin", "stats-matcher.index.bin"]
before = indexes(payload[offset:offset + old_size].decode())
after = indexes(data.decode())
for name, previous in zip(names, before):
    ix = files[name]
    start = int(ix["offset"])
    assert previous == payload[start:start + ix["size"]], name

replacements = {int(files[name]["offset"]): content for name, content in zip(names, after)}
replacements[offset] = data
sha = lambda content: hashlib.sha256(content).hexdigest()
new_payload = bytearray()
cursor = 0
for record in sorted(entries(header), key=lambda record: int(record["offset"])):
    start = int(record["offset"])
    end = start + record["size"]
    new_payload.extend(payload[cursor:start])
    record["offset"] = str(len(new_payload))
    content = replacements.get(start, payload[start:end])
    if start in replacements:
        integrity = record["integrity"]
        block_size = integrity["blockSize"]
        integrity["hash"] = sha(content)
        integrity["blocks"] = [sha(content[i:i + block_size]) for i in range(0, len(content), block_size)]
        record["size"] = len(content)
    new_payload.extend(content)
    cursor = end
new_payload.extend(payload[cursor:])

packed = json.dumps(header, ensure_ascii=False, separators=(",", ":")).encode()
padding = b"\0" * (-len(packed) % 4)
frame = struct.pack("<4I", 4, 8 + len(packed) + len(padding), 4 + len(packed) + len(padding), len(packed))

assert all(sha(new_payload[int(e["offset"]):int(e["offset"]) + e["size"]]) == e["integrity"]["hash"] for e in entries(header) if "integrity" in e)
for ref, key in added:
    for packed_hash, start in struct.iter_unpack("<II", after[1]):
        if packed_hash == fnv(key):
            break
    else:
        raise AssertionError(key)
    line = data.decode().encode("utf-16-le")[start * 2:].decode("utf-16-le").split("\n", 1)[0]
    row = json.loads(line)
    assert any(stat["ref"] == ref and any((m.get("advanced") or m["string"]) == key for m in stat["matchers"]) for stat in row.get("stats", [row]))
args.output.write_bytes(frame + packed + padding + new_payload)
print("Verified installed-format indexes and packaged hashes.")


