#!/usr/bin/env python3
"""Reset MedBook DB, seed waiting list demo data, and optionally trigger an offer."""

import argparse
import json
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE_URL = "http://localhost:4300"
MEDBOOK_DIR = Path(__file__).resolve().parent


def run(cmd: list[str]) -> str:
    res = subprocess.run(cmd, cwd=MEDBOOK_DIR, capture_output=True, text=True)
    if res.returncode != 0:
        print(res.stderr or res.stdout, file=sys.stderr)
        sys.exit(res.returncode)
    return res.stdout.strip()


def api_post(path: str, user_id: int, payload: dict | None = None) -> dict:
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "x-demo-user-id": str(user_id),
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code} on {path}: {e.read().decode()}", file=sys.stderr)
        sys.exit(1)


def main() -> None:
    parser = argparse.ArgumentParser(description="Reset & seed MedBook demo data.")
    parser.add_argument(
        "--no-trigger",
        action="store_true",
        help="Chỉ reset DB và nạp danh sách chờ, không tự đặt/hủy slot 3 để tạo offer.",
    )
    args = parser.parse_args()

    print("1. Resetting & seeding base data...")
    run([
        "docker", "compose", "exec", "-T", "app",
        "node", "-e", "require('./src/db/seed').seed({ reset: true }).then(() => process.exit(0))",
    ])

    print("2. Seeding 3 waiting list entries (Tim mạch: normal, high, urgent)...")
    run([
        "docker", "compose", "exec", "-T", "db",
        "psql", "-U", "medbook", "-d", "medbook", "-c",
        (
            "INSERT INTO waiting_list_entries "
            "(patient_id, specialization_id, doctor_id, preferred_type, priority, status, created_by_user_id) VALUES "
            "(3, 1, NULL, 'in_person', 'normal', 'waiting', 2), "
            "(4, 1, 1, 'in_person', 'high', 'waiting', 2), "
            "(5, 1, NULL, 'online', 'urgent', 'waiting', 2);"
        ),
    ])

    if not args.no_trigger:
        print("3. Booking & cancelling slot 3 as an@medbook.local to trigger offer...")
        booked = api_post("/api/appointments", user_id=1, payload={"slotId": 3, "type": "in_person"})
        appt_id = booked["data"]["id"]
        api_post(f"/api/appointments/{appt_id}/cancel", user_id=1)
        print("Done! Offer created for nam@medbook.local (slot 3: tomorrow 09:00-09:30).")
    else:
        print("Done! DB reset and waiting list seeded (no offer triggered yet).")


if __name__ == "__main__":
    main()
