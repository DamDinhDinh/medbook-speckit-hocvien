#!/usr/bin/env python3
"""Reset MedBook DB về trạng thái ban đầu sạch sẽ để tự thao tác demo từ đầu."""

import subprocess
import sys
from pathlib import Path

MEDBOOK_DIR = Path(__file__).resolve().parent


def main() -> None:
    res = subprocess.run(
        [
            "docker", "compose", "exec", "-T", "app",
            "node", "-e", "require('./src/db/seed').seed({ reset: true }).then(() => process.exit(0))",
        ],
        cwd=MEDBOOK_DIR,
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        print(res.stderr or res.stdout, file=sys.stderr)
        sys.exit(res.returncode)
    print("Đã reset DB về trạng thái ban đầu sạch sẽ.")


if __name__ == "__main__":
    main()
