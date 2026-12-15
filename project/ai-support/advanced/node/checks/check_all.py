import subprocess, sys
from pathlib import Path

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
ok_count = 0
for i in range(1, 15):
    script = Path("checks") / f"check_cs{i}.py"
    if not script.is_file():
        print(f"✗ 缺少 {script}")
        continue
    cmd = [sys.executable, str(script)] + ([] if i == 1 else [BASE])
    proc = subprocess.run(cmd, capture_output=True, text=True)
    out = (proc.stdout or "").strip()
    passed = proc.returncode == 0 and "✗" not in out and "通过" in out
    print(f"{'✓' if passed else '✗'} 第 {i:02d} 关 ({script.name})")
    if not passed:
        print(out or proc.stderr)
    ok_count += int(passed)

print(f"\n全量回归完成：{ok_count} / 14 关全部通过")
sys.exit(0 if ok_count == 14 else 1)
