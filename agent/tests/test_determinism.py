"""같은 가짜 보관함이면 해시 시드가 달라도 결과 JSON이 같아야 해요.

집합(set)을 도는 순서는 PYTHONHASHSEED에 따라 바뀌어요. 같은 수끼리 순서를 집합에 맡기면
CI의 샘플 비교가 가끔만 실패해서(#70) 시드를 바꿔 가며 명령을 실제로 돌려 봐요.
"""

import json
import os
import subprocess
import sys
from pathlib import Path

from vault_agent.fake_vault import generate

AGENT = Path(__file__).resolve().parent.parent
SEEDS = ("0", "1", "2", "3")


def _outputs(vault: Path, out: Path, seed: str) -> dict[str, object]:
    out.mkdir()
    runs = {
        "stats": ["stats", str(vault), "--out", str(out / "stats.json"), "--source", "sample",
                  "--notes-out", str(out / "notes.sample.json")],
        "eval": ["eval", str(vault), "--out", str(out / "eval.json")],
        "weekly": ["weekly", str(vault), "--week", "2026-11-09", "--out", str(out / "weekly.sample.json")],
        "monthly": ["monthly", str(vault), "--month", "2026-11", "--out", str(out / "monthly.sample.json")],
        "nudge": ["nudge", str(vault), "--today", "2026-12-10", "--out", str(out / "nudge.sample.json")],
    }
    env = {**os.environ, "PYTHONHASHSEED": seed}
    for name, args in runs.items():
        done = subprocess.run([sys.executable, "-m", "vault_agent.cli", *args], cwd=AGENT, env=env,
                              capture_output=True, text=True)
        assert done.returncode == 0, f"{name} 실패: {done.stderr}"
    result = {}
    for f in sorted(out.iterdir()):
        data = json.loads(f.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            data.pop("generatedAt", None)
        result[f.name] = data
    return result


def test_outputs_do_not_depend_on_hash_seed(tmp_path):
    vault = tmp_path / "fv"
    generate(vault)
    first = _outputs(vault, tmp_path / f"seed{SEEDS[0]}", SEEDS[0])
    assert set(first) == {"stats.json", "notes.sample.json", "eval.json", "weekly.sample.json",
                          "monthly.sample.json", "nudge.sample.json"}
    for seed in SEEDS[1:]:
        other = _outputs(vault, tmp_path / f"seed{seed}", seed)
        for name in first:
            assert other[name] == first[name], f"{name}이 PYTHONHASHSEED={seed}에서 달라요"
