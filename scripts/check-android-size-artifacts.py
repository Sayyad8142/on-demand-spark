"""Check isolated package ABI/OCR preservation; never signs, installs or uploads."""
import hashlib
import json
import sys
import zipfile
from pathlib import Path

ABIS = {"armeabi-v7a", "arm64-v8a", "x86", "x86_64"}


def inspect_package(path, expected_abis):
    with zipfile.ZipFile(path) as archive:
        if archive.testzip() is not None:
            raise ValueError("Corrupt Android package")
        names = archive.namelist()
        prefix = "base/" if path.suffix == ".aab" else ""
        found = {name.split("/")[1] for name in names if name.startswith("lib/")}
        if prefix:
            found = {name.split("/")[2] for name in names if name.startswith("base/lib/")}
        if found != set(expected_abis):
            raise ValueError(f"Unexpected native ABI coverage: {sorted(found)}")
        for abi in expected_abis:
            library = f"{prefix}lib/{abi}/libmlkit_google_ocr_pipeline.so"
            if library not in names or archive.getinfo(library).file_size == 0:
                raise ValueError(f"Missing OCR native library for {abi}")
        if not any(name.startswith(prefix + "assets/public/") and name.endswith("index.html") for name in names):
            raise ValueError("Missing Worker web entry point")
        if not any("ocr" in name.lower() and not name.endswith(".so") for name in names):
            raise ValueError("Missing bundled OCR assets")
    return {"file": str(path), "bytes": path.stat().st_size, "abis": sorted(found),
            "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "signed": False,
            "physical_verification": "pending"}


def main():
    root, report = Path(sys.argv[1]), Path(sys.argv[2])
    results = {}
    for label, suffix, expected in [("arm64", "arm64-v8a", {"arm64-v8a"}),
                                    ("armv7", "armeabi-v7a", {"armeabi-v7a"}),
                                    ("universal", "universal", ABIS)]:
        files = list(root.glob(f"apk/sizeCandidate/*-{suffix}-sizeCandidate-unsigned.apk"))
        if len(files) != 1:
            raise ValueError(f"Missing or ambiguous {label} APK")
        results[label] = inspect_package(files[0], expected)
    files = list(root.glob("bundle/sizeCandidate/*.aab"))
    if len(files) != 1:
        raise ValueError("Missing or ambiguous AAB")
    results["aab"] = inspect_package(files[0], ABIS)
    report.write_text(json.dumps(results, indent=2) + "\n")
    print(json.dumps({label: entry["bytes"] for label, entry in results.items()}))


if __name__ == "__main__":
    main()