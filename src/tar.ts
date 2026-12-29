import { gunzipSync } from "node:zlib";

export interface TarEntry {
  name: string;
  data: Buffer;
  type: "file" | "directory" | "other";
}

const MAX_UNCOMPRESSED = 50 * 1024 * 1024;

export function extractTarGz(archive: Buffer): TarEntry[] {
  const tar = gunzipSync(archive);
  if (tar.length > MAX_UNCOMPRESSED) {
    throw new Error(`Archive expands beyond ${MAX_UNCOMPRESSED} bytes`);
  }
  return extractTar(tar);
}

export function extractTar(tar: Buffer): TarEntry[] {
  const entries: TarEntry[] = [];
  let offset = 0;

  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    if (header.every((byte) => byte === 0)) break;

    const name = readString(header, 0, 100);
    const prefix = readString(header, 345, 155);
    const fullName = prefix ? `${prefix}/${name}` : name;
    const size = parseOctal(readString(header, 124, 12));
    const typeflag = header[156] ?? 0;
    offset += 512;

    const data = tar.subarray(offset, offset + size);
    offset += Math.ceil(size / 512) * 512;

    if (!fullName || fullName === "./") continue;
    assertSafePath(fullName);

    // Skip PAX / GNU metadata records. GitHub tarballs include pax_global_header.
    if (typeflag === 103 || typeflag === 120 || typeflag === 76 || typeflag === 75) {
      continue;
    }

    if (typeflag === 0 || typeflag === 48) {
      entries.push({ name: normalizeTarName(fullName), data: Buffer.from(data), type: "file" });
    } else if (typeflag === 53) {
      entries.push({ name: normalizeTarName(fullName), data: Buffer.alloc(0), type: "directory" });
    } else {
      entries.push({ name: normalizeTarName(fullName), data: Buffer.alloc(0), type: "other" });
    }
  }

  return entries;
}

function readString(buf: Buffer, start: number, length: number): string {
  const slice = buf.subarray(start, start + length);
  const end = slice.indexOf(0);
  return slice.subarray(0, end === -1 ? slice.length : end).toString("utf8").trim();
}

function parseOctal(value: string): number {
  const cleaned = value.replace(/\0/g, "").trim();
  if (!cleaned) return 0;
  const parsed = Number.parseInt(cleaned, 8);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeTarName(name: string): string {
  return name.replace(/^\.\//, "").replace(/\/+$/, "");
}

function assertSafePath(name: string): void {
  const normalized = name.replaceAll("\\", "/");
  if (normalized.startsWith("/") || normalized.split("/").includes("..")) {
    throw new Error(`Refusing unsafe archive path: ${name}`);
  }
}
