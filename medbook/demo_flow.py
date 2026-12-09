#!/usr/bin/env python3
"""Demo end-to-end luồng: Reset -> A & B giữ chỗ -> Nhân viên xác nhận -> B hủy -> A nhận đề xuất."""

import argparse
import json
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

BASE_URL = "http://localhost:4300"
MEDBOOK_DIR = Path(__file__).resolve().parent

STAFF_MAI_ID = 2     # mai.staff@medbook.local
PATIENT_B_ID = 1     # an@medbook.local (B giữ slot 3 rồi hủy)
PATIENT_A_ID = 6     # nam@medbook.local (A giữ slot 8 + đăng ký chờ BS. Hùng)


def run(cmd: list[str]) -> str:
    res = subprocess.run(cmd, cwd=MEDBOOK_DIR, capture_output=True, text=True)
    if res.returncode != 0:
        print(res.stderr or res.stdout, file=sys.stderr)
        sys.exit(res.returncode)
    return res.stdout.strip()


def api_request(method: str, path: str, user_id: int, payload: dict | None = None) -> dict:
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        method=method,
        headers={
            "Content-Type": "application/json",
            "x-demo-user-id": str(user_id),
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code} on {method} {path}: {e.read().decode()}", file=sys.stderr)
        sys.exit(1)


def wait_step(pause: bool, msg: str) -> None:
    if pause:
        input(f"\n[Enter để tiếp tục: {msg}] ")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Demo E2E: Reset -> A & B giữ chỗ -> Staff xác nhận -> B hủy -> A nhận offer."
    )
    parser.add_argument(
        "--pause",
        action="store_true",
        help="Dừng chờ nhấn Enter giữa từng bước để vừa chạy vừa trình bày trên UI.",
    )
    args = parser.parse_args()

    print("=== BƯỚC 0: Reset sạch DB (dữ liệu ban đầu) ===")
    run([
        "docker", "compose", "exec", "-T", "app",
        "node", "-e", "require('./src/db/seed').seed({ reset: true }).then(() => process.exit(0))",
    ])
    print("-> Đã reset DB sạch.")

    wait_step(args.pause, "Bệnh nhân B và A giữ chỗ")
    print("\n=== BƯỚC 1: Bệnh nhân B và A giữ chỗ ===")
    appt_b = api_request("POST", "/api/appointments", PATIENT_B_ID, {"slotId": 3, "type": "in_person"})["data"]
    print(f"-> B (an@medbook.local) đã giữ chỗ slot 3: {appt_b['date']} {appt_b['startTime']}-{appt_b['endTime']} ({appt_b['doctorName']}), id={appt_b['id']}")

    appt_a = api_request("POST", "/api/appointments", PATIENT_A_ID, {"slotId": 8, "type": "in_person"})["data"]
    print(f"-> A (nam@medbook.local) đã giữ chỗ slot 8: {appt_a['date']} {appt_a['startTime']}-{appt_a['endTime']} ({appt_a['doctorName']}), id={appt_a['id']}")

    wl_a = api_request("POST", "/api/waiting-list", PATIENT_A_ID, {
        "specializationId": 1,
        "doctorId": 1,
        "preferredType": "in_person",
    })["data"]
    print(f"-> A (nam@medbook.local) đã đăng ký danh sách chờ BS. Phạm Mạnh Hùng (Tim mạch), entry_id={wl_a['id']}")

    wait_step(args.pause, "Nhân viên xác nhận lịch của B và A")
    print("\n=== BƯỚC 2: Nhân viên (mai.staff@medbook.local) xác nhận lịch ===")
    conf_b = api_request("POST", f"/api/appointments/{appt_b['id']}/confirm", STAFF_MAI_ID)["data"]
    conf_a = api_request("POST", f"/api/appointments/{appt_a['id']}/confirm", STAFF_MAI_ID)["data"]
    print(f"-> Lịch B (id={conf_b['id']}): {conf_b['status']}")
    print(f"-> Lịch A (id={conf_a['id']}): {conf_a['status']}")

    wait_step(args.pause, "Bệnh nhân B hủy lịch để kích hoạt điều phối")
    print("\n=== BƯỚC 3: Bệnh nhân B (an@medbook.local) hủy lịch slot 3 ===")
    cancel_b = api_request("POST", f"/api/appointments/{appt_b['id']}/cancel", PATIENT_B_ID)["data"]
    print(f"-> Lịch B (id={cancel_b['id']}): {cancel_b['status']}")

    print("\n=== BƯỚC 4: Kiểm tra Bệnh nhân A (nam@medbook.local) nhận đề xuất ===")
    offers_a = api_request("GET", "/api/my-offers", PATIENT_A_ID)["data"]
    if not offers_a:
        print("-> Chưa thấy đề xuất nào cho A!", file=sys.stderr)
        sys.exit(1)

    offer = offers_a[0]
    print(
        f"-> Thành công! A (nam@medbook.local) đã nhận đề xuất offer_id={offer['id']}: "
        f"{offer['date']} {offer['startTime']}-{offer['endTime']} "
        f"({offer['doctorName']}), trạng thái={offer['status']}."
    )
    print("\nMở http://localhost:4300 đăng nhập nam@medbook.local (demo123) để Chấp nhận / Từ chối đề xuất.")


if __name__ == "__main__":
    main()
