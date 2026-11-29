import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { adminCode, doctorCode, patientCode, phcCode, visitCode } from "../src/lib/codes.ts";
import { assertWithinRoot, isValidUuid, resolveSafeAudioRelativePath } from "../src/lib/audio-path.ts";

test("code helpers format codes consistently and avoid collisions", () => {
  assert.match(patientCode(), /^PT-[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(doctorCode("PHC-1042", 9), "DR-1042-09");
  assert.equal(adminCode("PHC-1042"), "ADM-1042");
  assert.equal(phcCode(1043), "PHC-1043");
  assert.equal(visitCode(7, new Date(2026, 10, 28)), "VS-20261128-0007");

  const generated = new Set(Array.from({ length: 50 }, () => visitCode()));
  assert.equal(generated.size, 50);
  for (const code of generated) {
    assert.match(code, /^VS-\d{8}-[A-HJ-NP-Z2-9]{6}$/);
  }
});

test("isValidUuid validates strict UUID strings", () => {
  assert.equal(isValidUuid("dddddddd-0000-0000-0000-000000000001"), true);
  assert.equal(isValidUuid("../etc/passwd"), false);
  assert.equal(isValidUuid(""), false);
  assert.equal(isValidUuid(null), false);
});

test("resolveSafeAudioRelativePath accepts valid audio/<uuid>/<file> and rejects traversal", () => {
  const visitId = "dddddddd-0000-0000-0000-000000000001";
  const ok = resolveSafeAudioRelativePath(`/audio/${visitId}/1700000-abc.webm`);
  assert.deepEqual(ok, {
    relativePath: `audio/${visitId}/1700000-abc.webm`,
    visitId,
    filename: "1700000-abc.webm",
  });

  const winSlashes = resolveSafeAudioRelativePath(`audio\\${visitId}\\clip.ogg`);
  assert.equal(winSlashes?.relativePath, `audio/${visitId}/clip.ogg`);

  const upperId = "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE";
  const upperResolved = resolveSafeAudioRelativePath(`audio/${upperId}/seg-1.webm`);
  assert.deepEqual(upperResolved, {
    relativePath: `audio/${upperId.toLowerCase()}/seg-1.webm`,
    visitId: upperId.toLowerCase(),
    filename: "seg-1.webm",
  });

  assert.equal(resolveSafeAudioRelativePath(`audio/${visitId}/../../secret.txt`), null);
  assert.equal(resolveSafeAudioRelativePath(`../audio/${visitId}/clip.webm`), null);
  assert.equal(resolveSafeAudioRelativePath(`demo/seg-1.mp3`), null);
  assert.equal(resolveSafeAudioRelativePath(`audio/not-a-uuid/clip.webm`), null);
  assert.equal(resolveSafeAudioRelativePath(`audio/${visitId}/.env`), null);
  assert.equal(resolveSafeAudioRelativePath(`audio/${visitId}/clip.webm\0.txt`), null);
});

test("assertWithinRoot enforces storage root containment", () => {
  const root = path.resolve("storage", "audio");
  const inside = assertWithinRoot(root, "dddddddd-0000-0000-0000-000000000001/clip.webm");
  assert.equal(inside.startsWith(root + path.sep), true);
  assert.throws(() => assertWithinRoot(root, "../outside.txt"), /Invalid storage path/);
  assert.throws(() => assertWithinRoot(root, "."), /Invalid storage path/);

  const fsRoot = path.parse(process.cwd()).root;
  assert.equal(assertWithinRoot(fsRoot, "clip.webm"), path.join(fsRoot, "clip.webm"));
  assert.throws(() => assertWithinRoot(fsRoot, "."), /Invalid storage path/);
  assert.throws(() => assertWithinRoot(fsRoot, ""), /Invalid storage path/);
});
