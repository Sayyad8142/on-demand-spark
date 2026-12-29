import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach(dir => rmSync(dir, { recursive: true, force: true })));
function artifactCheck(abis: string[], expected: string[], broken = "") {
  const dir = mkdtempSync(join(tmpdir(), "worker-size-check-")); dirs.push(dir);
  const python = `
import sys,zipfile,importlib.util
from pathlib import Path
spec=importlib.util.spec_from_file_location('sizecheck','scripts/check-android-size-artifacts.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
p=Path(sys.argv[1])/'test.apk'
with zipfile.ZipFile(p,'w') as z:
 for abi in ${JSON.stringify(abis)}:
  if ${JSON.stringify(broken)}!='library':z.writestr('lib/'+abi+'/libmlkit_google_ocr_pipeline.so',b'native fixture')
 if ${JSON.stringify(broken)}!='web':z.writestr('assets/public/index.html','worker fixture')
 if ${JSON.stringify(broken)}!='model':z.writestr('assets/mlkit-google-ocr-models/model.tflite',b'model fixture')
module.inspect_package(p,set(${JSON.stringify(expected)}))
`;
  return spawnSync("python3", ["-c", python, dir], { encoding: "utf8", env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
}
describe("Isolated Android size candidates preserve device support", () => {
  it('removes obsolete generated web assets before a repeated isolated build', () => {
    const dir = mkdtempSync(join(tmpdir(), 'worker-clean-build-')); dirs.push(dir);
    const oldDist = join(dir, 'source', 'dist'); mkdirSync(oldDist, { recursive: true });
    writeFileSync(join(oldDist, 'obsolete.js'), 'old generated fixture');
    const source = readFileSync('scripts/android-size-candidates.sh', 'utf8');
    const preparation = source.match(/python3 - <<'PY'\n([\s\S]*?)\nPY/)![1];
    const run = spawnSync('python3', ['-c', preparation], { encoding: 'utf8', env: { ...process.env, DIDI_SIZE_SOURCE: process.cwd(), DIDI_SIZE_OUT: dir, ANDROID_HOME: '/tmp/isolated-no-sdk', PYTHONDONTWRITEBYTECODE: '1' } });
    expect(run.status, run.stderr).toBe(0); expect(existsSync(oldDist)).toBe(false);
    expect(existsSync(join(dir, 'source', 'android', 'app', 'build.gradle'))).toBe(true);
  });
  it.each(["arm64-v8a", "armeabi-v7a"])("accepts a complete %s package", abi => expect(artifactCheck([abi], [abi]).status).toBe(0));
  it("accepts universal coverage without discontinuing x86 devices", () => {
    const abis = ["arm64-v8a", "armeabi-v7a", "x86", "x86_64"];
    expect(artifactCheck(abis, abis).status).toBe(0);
  });
  it("rejects missing device architectures", () => expect(artifactCheck(["arm64-v8a"], ["arm64-v8a", "armeabi-v7a"]).status).not.toBe(0));
  it.each(["library", "web", "model"])("rejects a missing %s payload", broken => expect(artifactCheck(["arm64-v8a"], ["arm64-v8a"], broken).status).not.toBe(0));
  it("keeps shrinking confined to unsigned isolated copies", () => {
    const source = readFileSync("scripts/android-size-candidates.sh", "utf8");
    expect(source).toContain("def hasReleaseSigning = false");
    expect(source).toContain("signingConfig = null");
    expect(source).toContain("DIDI_CANDIDATE_SHRINKING:-false");
    const gradle = readFileSync("android/app/build.gradle", "utf8");
    expect(gradle).toContain("minifyEnabled false");
    expect(gradle).not.toContain("sizeCandidate");
  });
});