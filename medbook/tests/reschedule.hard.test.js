// Giai đoạn 2: case khó (đồng thời, biên, dữ liệu bẩn). Chỉ chạy khi giai đoạn 1 đã xanh.
const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/reschedule");
const { loadPolicy } = require("../src/config/reschedulePolicy");
const { migrate } = require("../src/db/migrate");

h.setup(test);

const at = (day, start = "09:00", end = "09:30", doctorId = 1) => h.addSlot({ day, start, end, doctorId });

async function earlierOffer({ sourceDay = 5, earlyDay = 4, body } = {}) {
  const current = await at(sourceDay);
  const appt = await h.book(3, current);
  const request = (await h.wantEarlier(3, appt, body)).data.id;
  const early = await at(earlyDay);
  await h.cancel(h.USER[4], await h.book(4, early));
  return { current, appt, request, early, offer: await h.pendingOffer(early) };
}

// Chạy nhiều vòng để tăng xác suất hai transaction thật sự chen nhau.
async function rounds(n, body) {
  for (let i = 0; i < n; i += 1) {
    await require("../server").migrateAndSeed({ reset: true });
    await body(i);
  }
}

const noServerError = (results) => results.forEach((r) => assert.ok(r.status < 500, `${r.status} ${r.error}`));

test("HARD-01 AC-21.10: cùng một lịch bị đổi song song sang hai giờ -> chỉ một lần thành công", async () => {
  await rounds(8, async () => {
    const appt = await h.book(3, await at(5));
    const [a, b] = [await at(6), await at(7)];
    const results = await Promise.all([h.move(3, appt, a), h.move(3, appt, b)]);
    noServerError(results);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await h.activeSlotsOf(3)).length, 1);
    await h.assertInvariants();
  });
});

test("HARD-02 RS-BR-06: đổi song song hai lịch của cùng bệnh nhân vào hai giờ chồng nhau -> không tạo trùng", async () => {
  await rounds(8, async () => {
    const x = await h.book(3, await at(5));
    const y = await h.book(3, await at(5, "11:00", "11:30", 2));
    const t1 = await at(8, "09:00", "09:30");
    const t2 = await at(8, "09:15", "09:45", 2);
    const results = await Promise.all([h.move(3, x, t1), h.move(3, y, t2)]);
    noServerError(results);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  });
});

test("HARD-03 RS-BR-08 RS-BR-12: chấp nhận đề xuất và đổi tay cùng lúc -> đúng một lịch hoạt động", async () => {
  await rounds(10, async () => {
    const { appt, offer } = await earlierOffer();
    const target = await at(8);
    const results = await Promise.all([h.accept(3, offer.id), h.move(3, appt, target)]);
    noServerError(results);
    assert.equal(results.filter((r) => r.status === 200).length, 1, JSON.stringify(results));
    assert.equal((await h.activeSlotsOf(3)).length, 1);
    await h.assertInvariants();
  });
});

test("HARD-04 RS-BR-13: chấp nhận đề xuất và hủy lịch gốc cùng lúc -> không 500, trạng thái nhất quán", async () => {
  await rounds(10, async () => {
    const { appt, offer } = await earlierOffer();
    const results = await Promise.all([h.accept(3, offer.id), h.cancel(h.USER[3], appt)]);
    noServerError(results);
    assert.ok((await h.activeSlotsOf(3)).length <= 1);
    await h.assertInvariants();
  });
});

test("HARD-05: bấm Chấp nhận hai lần song song -> một 200, một 409", async () => {
  await rounds(5, async () => {
    const { offer } = await earlierOffer();
    const results = await Promise.all([h.accept(3, offer.id), h.accept(3, offer.id)]);
    noServerError(results);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    await h.assertInvariants();
  });
});

test("HARD-06: đặt lịch thường và đổi lịch tranh cùng một giờ -> một người thắng", async () => {
  await rounds(8, async () => {
    const appt = await h.book(3, await at(5));
    const target = await at(6);
    const results = await Promise.all([
      h.move(3, appt, target),
      h.call("POST", "/api/appointments", h.USER[4], { slotId: target }),
    ]);
    noServerError(results);
    assert.equal(results.filter((r) => r.status === 409).length, 1);
    await h.assertInvariants();
  });
});

test("HARD-07: 12 thao tác đổi lịch chéo nhau cùng lúc -> không 500, bất biến giữ nguyên", async () => {
  const appts = [];
  for (const patient of [1, 2, 3, 4]) appts.push([patient, await h.book(patient, await at(2 + patient, "10:00", "10:30"))]);
  const targets = [await at(9), await at(10), await at(11)];
  const results = await Promise.all(
    appts.flatMap(([patient, appt]) => targets.map((target) => h.move(patient, appt, target))),
  );
  noServerError(results);
  assert.equal(results.filter((r) => r.status === 200).length, 3);
  await h.assertInvariants();
});

test("HARD-08 RS-BR-04: lịch gốc còn dưới ngưỡng báo trước thì không được đề xuất giờ sớm hơn", async () => {
  const current = await h.addSlotIn(100);
  const appt = await h.book(3, current);
  const early = await h.addSlotIn(45, { doctorId: 4 });
  await h.pool.query(
    `insert into waiting_list_entries (patient_id, specialization_id, created_by_user_id, source_appointment_id)
     values (3, 1, $1, $2)`,
    [h.USER[3], appt],
  );
  await h.offerEngine.onSlotBecameAvailable(early);
  assert.equal(await h.pendingOffer(early), null);
});

test("HARD-09 AC-22.9 RS-BR-04: không nhận đăng ký khám sớm khi lịch còn dưới 120 phút", async () => {
  const appt = await h.book(3, await h.addSlotIn(100));
  assert.equal((await h.wantEarlier(3, appt)).status, 409);
});

test("HARD-10 RS-BR-06: giờ sớm chồng một phần lên chính lịch gốc vẫn được đề xuất và chấp nhận", async () => {
  const appt = await h.book(3, await at(5, "09:00", "09:30"));
  await h.wantEarlier(3, appt);
  const overlap = await at(5, "08:45", "09:15", 4);
  await h.cancel(h.USER[4], await h.book(4, overlap));
  const offer = await h.pendingOffer(overlap);
  assert.equal(offer.patientId, 3);
  assert.equal((await h.accept(3, offer.id)).status, 200);
});

test("HARD-11 RS-BR-07: đổi tự động không tính vào số lần, chuỗi vẫn nhớ lịch gốc", async () => {
  const { offer } = await earlierOffer({ sourceDay: 8, earlyDay: 7 });
  const [a, b, c] = [await at(9), await at(10), await at(11)];
  const first = await h.move(3, (await h.one("select id from appointments where patient_id = 3 and status = 'booked'")).id, a);
  assert.equal(first.status, 200, first.error);
  // Đề xuất cũ đã bị thu hồi vì yêu cầu khám sớm đóng khi đổi tay.
  assert.equal((await h.accept(3, offer.id)).status, 409);
  await h.wantEarlier(3, first.data.id);
  const early = await at(3);
  await h.cancel(h.USER[4], await h.book(4, early));
  const swapped = await h.accept(3, (await h.pendingOffer(early)).id);
  assert.equal(swapped.status, 200, swapped.error);
  const second = await h.move(3, swapped.data.appointment.id, b);
  assert.equal(second.status, 200, second.error);
  assert.equal((await h.move(3, second.data.id, c)).status, 409);
});

test("HARD-12 WL-BR-04: người chờ thường ưu tiên urgent thắng yêu cầu khám sớm đăng ký trước", async () => {
  const appt = await h.book(3, await at(5));
  await h.wantEarlier(3, appt);
  const urgent = await h.call("POST", "/api/waiting-list", h.STAFF, {
    patientId: 5, specializationId: 1, priority: "urgent", priorityReason: "đau ngực",
  });
  assert.equal(urgent.status, 201, urgent.error);
  const early = await at(4);
  await h.cancel(h.USER[4], await h.book(4, early));
  assert.equal((await h.pendingOffer(early)).patientId, 5);
});

test("HARD-13 RS-BR-10: chọn 'đúng bác sĩ' thì giờ của bác sĩ khác không được đề xuất", async () => {
  const appt = await h.book(3, await at(5));
  await h.wantEarlier(3, appt, { sameDoctor: true });
  const other = await at(4, "09:00", "09:30", 4);
  await h.cancel(h.USER[4], await h.book(4, other));
  assert.equal(await h.pendingOffer(other), null);
});

test("HARD-14 RS-BR-10: hai lịch của cùng người, mỗi lịch một yêu cầu khác mục tiêu", async () => {
  const x = await h.book(3, await at(5));
  const y = await h.book(3, await at(6));
  assert.equal((await h.wantEarlier(3, x)).status, 201);
  assert.equal((await h.wantEarlier(3, y)).status, 409); // trùng mục tiêu (AC-01.1)
  assert.equal((await h.wantEarlier(3, y, { sameDoctor: true })).status, 201);
});

test("HARD-15: nhân viên chặn giờ đang đề xuất khám sớm -> thu hồi, lịch gốc nguyên vẹn", async () => {
  const { appt, request, early, offer } = await earlierOffer();
  const res = await h.call("PUT", `/api/slots/${early}`, h.STAFF, { status: "booked" });
  assert.equal(res.status, 200, res.error);
  assert.equal((await h.accept(3, offer.id)).status, 409);
  assert.equal(await h.entryStatus(request), "waiting");
  assert.equal(await h.apptStatus(appt), "booked");
});

test("HARD-16: đổi tay đúng vào giờ đang được đề xuất cho chính mình -> thành công", async () => {
  const { appt, request, early } = await earlierOffer();
  const options = await h.call("GET", `/api/appointments/${appt}/reschedule-options`, h.USER[3]);
  assert.ok(options.data.some((s) => s.id === early));
  assert.equal((await h.move(3, appt, early)).status, 200);
  assert.equal(await h.entryStatus(request), "cancelled");
  assert.equal(await h.pendingOffer(early), null);
  await h.assertInvariants();
});

test("HARD-17 RS-BR-03: danh sách lựa chọn chỉ chứa giờ đổi được thật", async () => {
  const appt = await h.book(3, await at(5));
  const ok = await at(6);
  await h.book(4, await at(7));
  await at(6, "11:00", "11:30", 2); // khác chuyên khoa
  await h.addSlotIn(10); // quá sát giờ
  const { data } = await h.call("GET", `/api/appointments/${appt}/reschedule-options`, h.USER[3]);
  const added = data.filter((s) => s.id > 12).map((s) => s.id);
  assert.deepEqual(added, [ok]);
});

test("HARD-18: dữ liệu vào bẩn luôn trả 400/404, không bao giờ 500", async () => {
  const appt = await h.book(3, await at(5));
  const bad = [undefined, "", "abc", "1abc", 1.5, -1, 0, 99999999999, "1; drop table slots", null, {}, []];
  for (const slotId of bad) {
    const res = await h.move(3, appt, slotId);
    assert.equal(res.status, 400, `slotId=${JSON.stringify(slotId)} -> ${res.status}`);
  }
  for (const id of ["abc", "99999999999", "-3", "1.2"]) {
    assert.equal((await h.move(3, id, 1)).status, 400, `appointment=${id}`);
  }
  assert.equal((await h.move(3, appt, 999999)).status, 404);
  const target = await at(6);
  assert.equal((await h.move(3, appt, target, { type: "phone" })).status, 400);
  assert.equal((await h.move(3, appt, target, { reason: "x".repeat(501) })).status, 400);
  assert.equal((await h.move(3, appt, target, { reason: 5 })).status, 400);
  assert.equal((await h.wantEarlier(3, appt, { sameDoctor: "yes" })).status, 400);
});

test("HARD-19: lịch đã xác nhận đổi xong phải chờ xác nhận lại và đổi được hình thức khám", async () => {
  const appt = await h.book(3, await at(5));
  await h.call("POST", `/api/appointments/${appt}/confirm`, h.STAFF, {});
  const res = await h.move(3, appt, await at(6), { type: "online" });
  assert.equal(res.data.status, "booked");
  assert.equal(res.data.type, "online");
});

test("HARD-20: migration chạy lại nhiều lần không lỗi; cấu hình sai bị từ chối ngay", async () => {
  await migrate();
  await migrate();
  assert.equal(loadPolicy({}).RESCHEDULE_MIN_NOTICE_MINUTES, 120);
  assert.equal(loadPolicy({ RESCHEDULE_MAX_PER_APPOINTMENT: "0" }).RESCHEDULE_MAX_PER_APPOINTMENT, 0);
  for (const value of ["", "-1", "abc", "1.5"]) {
    assert.throws(() => loadPolicy({ RESCHEDULE_MIN_NOTICE_MINUTES: value }), `giá trị "${value}"`);
  }
});

test("HARD-21 WL-BR-08: sweeper và Chấp nhận cùng lúc trên đề xuất vừa hết hạn -> lịch gốc giữ nguyên", async () => {
  await rounds(5, async () => {
    const { appt, offer } = await earlierOffer();
    await h.pool.query("update appointment_offers set expires_at = now() where id = $1", [offer.id]);
    const [res] = await Promise.all([h.accept(3, offer.id), h.offerEngine.sweepExpiredOffers()]);
    assert.equal(res.status, 409);
    assert.equal(await h.apptStatus(appt), "booked");
    await h.assertInvariants();
  });
});
