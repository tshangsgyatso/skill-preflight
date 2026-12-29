import { readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { fetchGitHubSkill } from "../src/github.js";

describe("GitHub fetch", () => {
  it("downloads a tarball and extracts a skill without executing files", async () => {
    const archive = makeSkillTarball();
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("api.github.com/repos/")) {
        return new Response(JSON.stringify({ default_branch: "main" }), { status: 200 });
      }
      if (url.includes("codeload.github.com/")) {
        return new Response(archive, { status: 200 });
      }
      return new Response("not found", { status: 404 });
    };

    const result = await fetchGitHubSkill(
      { owner: "example", repo: "skills", subdir: "skills/clean-skill" },
      { fetchImpl },
    );
    try {
      const skillMd = await readFile(path.join(result.localPath, "SKILL.md"), "utf8");
      expect(skillMd).toContain("name: clean-skill");
    } finally {
      await result.cleanup();
    }
  });
});

function makeSkillTarball(): Buffer {
  const skill = `---
name: clean-skill
description: Fixture skill used by fetch tests.
---

# Clean Skill
`;
  const files = [
    { name: "skills-main/skills/clean-skill/SKILL.md", data: Buffer.from(skill) },
    { name: "skills-main/README.md", data: Buffer.from("# repo\n") },
  ];
  const packed = packTar(files);
  const withPax = Buffer.concat([paxHeader(), packed]);
  return gzipSync(withPax);
}

function paxHeader(): Buffer {
  const header = Buffer.alloc(512, 0);
  header.write("pax_global_header", 0, "utf8");
  header.write("0000644", 100, "utf8");
  header.write("0000000", 108, "utf8");
  header.write("0000000", 116, "utf8");
  header.write("00000000000", 124, "utf8");
  header.write("00000000000", 136, "utf8");
  header[156] = 103; // 'g'
  header.write("ustar", 257, "utf8");
  let checksum = 0;
  for (let i = 0; i < 512; i++) checksum += i >= 148 && i < 156 ? 32 : header[i] ?? 0;
  header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, "utf8");
  return header;
}

function packTar(files: Array<{ name: string; data: Buffer }>): Buffer {
  const chunks: Buffer[] = [];
  for (const file of files) {
    const header = Buffer.alloc(512, 0);
    header.write(file.name, 0, "utf8");
    header.write("0000644", 100, "utf8");
    header.write("0000000", 108, "utf8");
    header.write("0000000", 116, "utf8");
    header.write(file.data.length.toString(8).padStart(11, "0"), 124, "utf8");
    header.write("00000000000", 136, "utf8");
    header[156] = 48;
    header.write("ustar", 257, "utf8");
    let checksum = 0;
    for (let i = 0; i < 512; i++) checksum += i >= 148 && i < 156 ? 32 : header[i] ?? 0;
    header.write(checksum.toString(8).padStart(6, "0") + "\0 ", 148, "utf8");
    chunks.push(header);
    const padded = Buffer.alloc(Math.ceil(file.data.length / 512) * 512, 0);
    file.data.copy(padded);
    chunks.push(padded);
  }
  chunks.push(Buffer.alloc(1024, 0));
  return Buffer.concat(chunks);
}
