import { describe, expect, it } from "vitest";
import { parseGitHubTarget, parseSkillsShTarget } from "../src/github.js";
import { extractTar } from "../src/tar.js";

describe("target parsing", () => {
  it("parses GitHub repo and tree URLs", () => {
    expect(parseGitHubTarget("https://github.com/vercel-labs/agent-skills")).toEqual({
      owner: "vercel-labs",
      repo: "agent-skills",
    });
    expect(parseGitHubTarget("https://github.com/vercel-labs/agent-skills/tree/main/skills/web-design-guidelines")).toEqual({
      owner: "vercel-labs",
      repo: "agent-skills",
      ref: "main",
      subdir: "skills/web-design-guidelines",
    });
  });

  it("parses owner/repo and owner/repo/skill shorthand", () => {
    expect(parseGitHubTarget("vercel-labs/agent-skills")).toEqual({
      owner: "vercel-labs",
      repo: "agent-skills",
    });
    expect(parseGitHubTarget("vercel-labs/agent-skills/web-design-guidelines")).toEqual({
      owner: "vercel-labs",
      repo: "agent-skills",
      skill: "web-design-guidelines",
    });
  });

  it("parses skills.sh URLs", () => {
    expect(parseSkillsShTarget("https://skills.sh/vercel-labs/agent-skills/web-design-guidelines")).toEqual({
      owner: "vercel-labs",
      repo: "agent-skills",
      skill: "web-design-guidelines",
    });
    expect(parseSkillsShTarget("https://www.skills.sh/vercel-labs/agent-skills")).toEqual({
      owner: "vercel-labs",
      repo: "agent-skills",
    });
  });
});

describe("tar extractor", () => {
  it("rejects path traversal entries", () => {
    const header = Buffer.alloc(512, 0);
    header.write("../escape.txt", 0, "utf8");
    header.write("00000000000", 124, "utf8");
    header[156] = 48;
    expect(() => extractTar(header)).toThrow(/unsafe archive path/);
  });
});
