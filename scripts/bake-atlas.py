#!/usr/bin/env python3
"""Bake the wash coverage atlas from the runtime coupe GLB.

Offline counterpart of ``buildAtlas`` in src/stages/wash/atlas.ts. It reads the
GLB JSON/BIN chunks directly, applies the same body damage as createHero in
src/entities/car.ts, and writes a deterministic 512x512 RGBA coverage image
(coupe-atlas.png + pixel-identical lossless coupe-atlas.webp) plus its metadata.
No unwrap is baked: keep the runtime uv1 generation.
"""

from __future__ import annotations

import hashlib
import json
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "public" / "models" / "coupe-game.glb"
PNG_OUT = ROOT / "public" / "models" / "coupe-atlas.png"
WEBP_OUT = ROOT / "public" / "models" / "coupe-atlas.webp"
JSON_OUT = ROOT / "public" / "models" / "coupe-atlas.json"

SIZE = 512
PAD = 1.4
UV_CHANNEL = "uv1"
UV_ACCESSOR = "TEXCOORD_1"

GLB_MAGIC = 0x46546C67
GLB_VERSION = 2
JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942

COMPONENT_DTYPE = {
    5120: np.dtype("<i1"),
    5121: np.dtype("<u1"),
    5122: np.dtype("<i2"),
    5123: np.dtype("<u2"),
    5125: np.dtype("<u4"),
    5126: np.dtype("<f4"),
}
COMPONENT_COUNT = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read_glb(path: Path) -> tuple[dict, bytes]:
    data = path.read_bytes()
    magic, version, declared = struct.unpack_from("<III", data, 0)
    if magic != GLB_MAGIC or version != GLB_VERSION:
        raise ValueError(f"Not a GLB 2.0 file: {path}")
    if declared != len(data):
        raise ValueError(f"GLB length mismatch: header {declared}, file {len(data)}")

    doc: dict | None = None
    binary: bytes | None = None
    offset = 12
    while offset + 8 <= len(data):
        length, kind = struct.unpack_from("<II", data, offset)
        offset += 8
        chunk = data[offset : offset + length]
        if len(chunk) != length:
            raise ValueError("Truncated GLB chunk.")
        if kind == JSON_CHUNK:
            doc = json.loads(chunk.decode("utf-8"))
        elif kind == BIN_CHUNK:
            binary = chunk
        offset += length
    if doc is None or binary is None:
        raise ValueError("GLB needs both JSON and BIN chunks.")
    return doc, binary


# glTF normalized-integer decoding scales (KHR_mesh_quantization); same mapping as THREE.GLTFLoader.
NORMALIZED_SCALE = {5120: 127.0, 5121: 255.0, 5122: 32767.0, 5123: 65535.0, 5125: 4294967295.0}
NORMALIZED_SIGNED = {5120, 5122}


def read_accessor(doc: dict, binary: bytes, accessor_index: int) -> np.ndarray:
    accessor = doc["accessors"][accessor_index]
    if accessor.get("sparse"):
        raise ValueError("Sparse accessors are not supported by the atlas bake.")

    count = int(accessor["count"])
    width = COMPONENT_COUNT[accessor["type"]]
    component_type = int(accessor["componentType"])
    dtype = COMPONENT_DTYPE[component_type]
    view = doc["bufferViews"][accessor["bufferView"]]
    if view.get("buffer", 0) != 0:
        raise ValueError("Unexpected external GLB buffer.")

    base = int(view.get("byteOffset", 0)) + int(accessor.get("byteOffset", 0))
    stride = int(view.get("byteStride", dtype.itemsize * width))
    needed = (count - 1) * stride + dtype.itemsize * width if count else 0
    if base + needed > int(view.get("byteOffset", 0)) + int(view["byteLength"]) or base + needed > len(binary):
        raise ValueError(f"Accessor {accessor_index} exceeds its buffer view.")

    if stride == dtype.itemsize * width:
        values = np.frombuffer(binary, dtype=dtype, count=count * width, offset=base)
    else:
        values = np.ndarray(
            shape=(count, width),
            dtype=dtype,
            buffer=binary,
            offset=base,
            strides=(stride, dtype.itemsize),
        )
    values = values.reshape(count, width)
    if accessor.get("normalized"):
        # Normalized integer -> float32, matching the glTF spec / THREE.GLTFLoader decode.
        scale = NORMALIZED_SCALE[component_type]
        decoded = values.astype(np.float32) / np.float32(scale)
        if component_type in NORMALIZED_SIGNED:
            decoded = np.maximum(decoded, np.float32(-1.0))
        return decoded.astype(np.float32)
    return values


def body_primitive(doc: dict) -> dict:
    body_nodes = [node for node in doc.get("nodes", []) if node.get("name") == "body"]
    if len(body_nodes) != 1 or "mesh" not in body_nodes[0]:
        raise ValueError("Expected exactly one node named 'body' with a mesh.")
    mesh = doc["meshes"][body_nodes[0]["mesh"]]
    if mesh.get("name") != "body":
        raise ValueError("The body node references an unexpected mesh.")
    primitives = mesh.get("primitives", [])
    if len(primitives) != 1:
        raise ValueError("Expected the body mesh to have exactly one primitive.")
    primitive = primitives[0]
    for key in ("POSITION", UV_ACCESSOR):
        if key not in primitive.get("attributes", {}):
            raise ValueError(f"The body primitive is missing {key}.")
    return primitive


def damaged_positions(positions: np.ndarray) -> np.ndarray:
    """Float32 input -> float32 output, mirroring createHero's damaged array."""
    clean = positions.astype(np.float32, copy=False)
    damaged = np.empty_like(clean)
    for index in range(clean.shape[0]):
        x, y, z = (float(component) for component in clean[index])
        # math.exp matches JS Math.exp (both libm double precision).
        hood = math.exp(-(((x - 0.43) / 0.28) ** 2 + ((y - 0.91) / 0.24) ** 2 + ((z + 1.44) / 0.37) ** 2))
        fender = math.exp(-(((x - 0.95) / 0.29) ** 2 + ((y - 0.77) / 0.22) ** 2 + ((z + 1.27) / 0.29) ** 2))
        damaged[index, 0] = np.float32(x - 0.168 * fender)
        damaged[index, 1] = np.float32(y - 0.122 * hood + 0.021 * fender)
        damaged[index, 2] = np.float32(z + 0.052 * hood)
    return damaged


def triangle_area(a: tuple[float, float, float], b: tuple[float, float, float], c: tuple[float, float, float]) -> float:
    """Same arithmetic order as THREE.Triangle.getArea()."""
    abx, aby, abz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    acx, acy, acz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    cx, cy, cz = aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx
    return math.sqrt(cx * cx + cy * cy + cz * cz) * 0.5


def cross2(ax: float, ay: float, bx: float, by: float, qx: float, qy: float) -> float:
    """Same expression as cross() in src/stages/wash/atlas.ts."""
    return (bx - ax) * (qy - ay) - (by - ay) * (qx - ax)


def bake(doc: dict, binary: bytes) -> tuple[np.ndarray, dict]:
    primitive = body_primitive(doc)
    positions = read_accessor(doc, binary, primitive["attributes"]["POSITION"])
    uvs = read_accessor(doc, binary, primitive["attributes"][UV_ACCESSOR])
    if positions.ndim != 2 or positions.shape[1] != 3:
        raise ValueError("Expected VEC3 POSITION values.")
    if uvs.shape != (positions.shape[0], 2):
        raise ValueError("UV1 and POSITION counts do not match.")

    damaged = damaged_positions(positions)

    index_accessor = doc["accessors"][primitive["indices"]]
    if index_accessor["componentType"] not in (5123, 5125):
        raise ValueError("Expected uint16 or uint32 body indices.")
    if index_accessor["count"] % 3:
        raise ValueError("Expected triangles.")
    indices = read_accessor(doc, binary, primitive["indices"]).reshape(-1)
    if indices.max(initial=0) >= positions.shape[0]:
        raise ValueError("Index out of POSITION range.")

    uv_pixels = uvs.astype(np.float64) * SIZE
    uv_rows = uv_pixels.reshape(-1, 2)
    face_area: list[float] = []
    face_triangles: list[tuple[int, int, int]] = []
    face_det: list[float] = []

    for i in range(0, indices.shape[0], 3):
        ids = (int(indices[i]), int(indices[i + 1]), int(indices[i + 2]))
        pts = [uv_rows[vertex] for vertex in ids]
        if not all(0.0 <= value <= SIZE for point in pts for value in point):
            raise ValueError("Invalid UV bounds.")
        a, b, c = (tuple(float(v) for v in damaged[vertex]) for vertex in ids)
        area = triangle_area(a, b, c)
        if area < 1e-12:
            continue
        det = cross2(pts[0][0], pts[0][1], pts[1][0], pts[1][1], pts[2][0], pts[2][1])
        if abs(det) < 1e-9:  # allowSubtexel = true
            continue
        face_area.append(area)
        face_triangles.append(ids)
        face_det.append(det)

    if not face_area:
        raise ValueError("Empty UV coverage.")

    claims = np.full(SIZE * SIZE, -1, dtype=np.int32)
    strict = np.zeros(SIZE * SIZE, dtype=np.uint8)
    pixels = [0] * len(face_area)

    for face_id, (ids, det) in enumerate(zip(face_triangles, face_det)):
        a, b, c = (uv_rows[vertex] for vertex in ids)
        sign = 1.0 if det > 0 else -1.0
        x0 = max(0, math.floor(min(a[0], b[0], c[0])))
        x1 = min(SIZE - 1, math.ceil(max(a[0], b[0], c[0])))
        y0 = max(0, math.floor(min(a[1], b[1], c[1])))
        y1 = min(SIZE - 1, math.ceil(max(a[1], b[1], c[1])))
        if x0 > x1 or y0 > y1:
            continue

        qx = np.arange(x0, x1 + 1, dtype=np.float64) + 0.5
        qy = np.arange(y0, y1 + 1, dtype=np.float64) + 0.5
        gx, gy = np.meshgrid(qx, qy)  # row-major: y then x
        d0 = sign * cross2(a[0], a[1], b[0], b[1], gx, gy)
        d1 = sign * cross2(b[0], b[1], c[0], c[1], gx, gy)
        d2 = sign * cross2(c[0], c[1], a[0], a[1], gx, gy)
        inside = (d0 >= -1e-7) & (d1 >= -1e-7) & (d2 >= -1e-7)
        inner_flags = (d0 > 1e-7) & (d1 > 1e-7) & (d2 > 1e-7)

        for row, column in np.argwhere(inside):
            x = x0 + int(column)
            y = y0 + int(row)
            loc = y * SIZE + x
            inner = bool(inner_flags[row, column])
            previous = int(claims[loc])
            if previous >= 0:
                if strict[loc] and inner:
                    raise ValueError(f"Overlapping UV triangles at texel {int(x)},{int(y)}.")
                if not inner or strict[loc]:
                    continue
                pixels[previous] -= 1
            claims[loc] = face_id
            strict[loc] = 1 if inner else 0
            pixels[face_id] += 1

    max_density = 0.0
    for area, count in zip(face_area, pixels):
        if count:
            density = area / count
            if density > max_density:
                max_density = density
    if max_density <= 0:
        raise ValueError("Empty UV coverage.")

    weights: dict[int, int] = {}
    for face_id, count in enumerate(pixels):
        if count:
            # JS Math.round semantics: floor(x + 0.5), not Python banker's rounding.
            weights[face_id] = math.floor(65535.0 * (face_area[face_id] / count) / max_density + 0.5)

    rgba = np.zeros((SIZE * SIZE, 4), dtype=np.uint8)
    occupied_ids = np.flatnonzero(claims >= 0)
    owners = claims[occupied_ids]
    rgba[occupied_ids, 0] = np.array([weights[int(face)] >> 8 for face in owners], dtype=np.uint8)
    rgba[occupied_ids, 1] = np.array([weights[int(face)] & 255 for face in owners], dtype=np.uint8)
    rgba[occupied_ids, 3] = 255

    metadata = {
        "size": SIZE,
        "pad": PAD,
        "uvChannel": UV_CHANNEL,
        "triangles": len(face_area),
        "occupied": int(occupied_ids.size),
        "maxDensity": max_density,
        "sourceSha256": hashlib.sha256(SOURCE.read_bytes()).hexdigest(),
        "damaged": True,
    }
    return rgba, metadata


def main() -> None:
    doc, binary = read_glb(SOURCE)
    rgba, metadata = bake(doc, binary)
    image = Image.fromarray(rgba.reshape(SIZE, SIZE, 4), mode="RGBA")
    image.save(PNG_OUT, optimize=True)
    # Lossless WebP: pixel-identical RGBA; `exact` keeps transparent-texel RGB; `method=6` max compression.
    image.save(WEBP_OUT, "WEBP", lossless=True, exact=True, method=6)
    # Verify the written WebP round-trips bit-exactly (coverage semantics preserved).
    with Image.open(WEBP_OUT) as check:
        roundtrip = np.array(check.convert("RGBA"))
    if not np.array_equal(roundtrip, rgba.reshape(SIZE, SIZE, 4)):
        raise ValueError("Lossless WebP output does not round-trip to identical pixels.")
    JSON_OUT.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(
        f"wrote {PNG_OUT.name} ({PNG_OUT.stat().st_size} B), "
        f"{WEBP_OUT.name} ({WEBP_OUT.stat().st_size} B) and {JSON_OUT.name} ({JSON_OUT.stat().st_size} B)"
    )
    print(
        f"triangles={metadata['triangles']} occupied={metadata['occupied']} "
        f"maxDensity={metadata['maxDensity']!r} damaged={metadata['damaged']}"
    )


if __name__ == "__main__":
    main()
