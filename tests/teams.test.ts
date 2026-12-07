import { describe, expect, it } from "vitest";
import { effectivePlan } from "@/lib/plans";
import { canManage, canSee } from "@/lib/teams";
import { splitSections } from "@/lib/file-client";
import { fingerprint, normalize } from "@/lib/errors";

const free = { plan: "free", planStatus: "active", currentPeriodEnd: null };
const T = "11111111-1111-1111-1111-111111111111";

describe("team plan", () => {
  it("a free member of a Business team gets Business", () => expect(effectivePlan({ ...free, teamPlan: "business" }).id).toBe("business"));
  it("a team that lapsed to free doesn't downgrade a Pro member", () =>
    expect(effectivePlan({ plan: "pro", planStatus: "active", currentPeriodEnd: new Date(Date.now() + 864e5), teamPlan: "free" }).id).toBe("pro"));
});

describe("document access", () => {
  const me = { id: "a", teamId: T, teamRole: "member" };
  const admin = { id: "b", teamId: T, teamRole: "admin" };
  const outsider = { id: "c", teamId: null, teamRole: null };
  const sharedByA = { userId: "a", teamId: T, folderId: "f" };
  const privateOfA = { userId: "a", teamId: null, folderId: null };
  const privateOfB = { userId: "b", teamId: T, folderId: null };
  it("uploader always sees and manages their document", () => {
    expect(canSee(me, privateOfA)).toBe(true);
    expect(canManage(me, privateOfA)).toBe(true);
  });
  it("team sees documents in team folders only", () => {
    expect(canSee(admin, sharedByA)).toBe(true);
    expect(canSee(me, privateOfB)).toBe(false);
    expect(canSee(outsider, sharedByA)).toBe(false);
  });
  it("admins manage shared documents, members only their own", () => {
    expect(canManage(admin, sharedByA)).toBe(true);
    expect(canManage({ ...me, id: "d" }, sharedByA)).toBe(false);
  });
});

describe("word sections", () => {
  it("keeps paragraphs together and respects the size", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Paragraph ${i} ` + "word ".repeat(40)).join("\n\n");
    const s = splitSections(text, 1000);
    expect(s.length).toBeGreaterThan(5);
    expect(s.every((x) => x.length <= 1000)).toBe(true);
    expect(s.join("\n\n").replace(/\s+/g, " ").trim()).toBe(text.replace(/\s+/g, " ").trim());
  });
  it("cuts a very long paragraph at sentence ends", () => {
    const s = splitSections("This is a sentence. ".repeat(300), 1000);
    expect(s.every((x) => x.length <= 1000 && x.endsWith("."))).toBe(true);
  });
});

describe("error grouping", () => {
  it("ignores ids and numbers", () => {
    expect(normalize("Doc 3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90 failed after 1234ms")).toBe("Doc :id failed after Nms");
    expect(fingerprint({ source: "server", message: "timeout 30s", path: "/a" })).toBe(fingerprint({ source: "server", message: "timeout 45s", path: "/a" }));
  });
});
