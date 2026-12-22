// Giai đoạn 1: mỗi Acceptance Criteria của specs/002-smart-reschedule có ít nhất một ca.
const test = require("node:test");
const assert = require("node:assert/strict");
const h = require("./helpers/reschedule");

h.setup(test);

// Lịch của bệnh nhân 3 vào ngày +5, kèm một giờ trống ngày +4 và ngày +6.
async function scene() {
  const current = await h.addSlot({ day: 5 });
  const appt = await h.book(3, current);
  return { current, appt };
}

test("AC-21.1 RS-BR-08 RS-BR-15: đổi lịch thành công, giờ cũ mở lại, có lịch sử và thông báo", async () => {
  const { current, appt } = await scene();
  const target = await h.addSlot({ day: 6 });
  const res = await h.move(3, appt, target, { reason: "bận việc" });
  assert.equal(res.status, 200, res.error);
  assert.equal(res.data.status, "booked");
  assert.equal(await h.apptStatus(appt), "cancelled");
  assert.equal(await h.slotStatus(current), "available");
  assert.equal(await h.slotStatus(target), "booked");
  const n = await h.one("select count(*)::int as c from notifications where event_type = 'appointment_rescheduled'");
  assert.equal(n.c, 4); // bệnh nhân + 3 nhân viên
});

test("AC-21.2 RS-BR-01: không đổi được lịch của người khác (403)", async () => {
  const { appt } = await scene();
  const target = await h.addSlot({ day: 6 });
  assert.equal((await h.move(4, appt, target)).status, 403);
  assert.equal(await h.apptStatus(appt), "booked");
  assert.equal(await h.slotStatus(target), "available");
});

test("AC-21.3 RS-BR-02: lịch đã hủy -> 409, lịch không tồn tại -> 404", async () => {
  const { appt } = await scene();
  const target = await h.addSlot({ day: 6 });
  await h.cancel(h.USER[3], appt);
  assert.equal((await h.move(3, appt, target)).status, 409);
  assert.equal((await h.move(3, 9999, target)).status, 404);
});

test("AC-21.4 RS-BR-03: giờ đã đặt / bị giữ / khác chuyên khoa / chính nó -> 409, lịch cũ giữ nguyên", async () => {
  const { current, appt } = await scene();
  const booked = await h.addSlot({ day: 6 });
  await h.book(4, booked);
  const otherSpec = await h.addSlot({ day: 6, doctorId: 2 });
  const held = await h.addSlot({ day: 7 });
  const heldAppt = await h.book(5, held);
  await h.waitFor(2);
  await h.cancel(h.USER[5], heldAppt); // giờ held được giữ cho bệnh nhân 2
  assert.ok(await h.pendingOffer(held));
  for (const target of [booked, otherSpec, held, current]) {
    assert.equal((await h.move(3, appt, target)).status, 409, `slot ${target}`);
  }
  assert.equal(await h.apptStatus(appt), "booked");
  assert.equal(await h.slotStatus(current), "booked");
});

test("AC-21.5 RS-BR-04: bệnh nhân không đổi được khi lịch cũ còn dưới 120 phút", async () => {
  const current = await h.addSlotIn(100);
  const appt = await h.book(3, current);
  const target = await h.addSlot({ day: 6 });
  const res = await h.move(3, appt, target);
  assert.equal(res.status, 409);
  assert.match(res.error, /120/);
});

test("AC-21.6 RS-BR-05: giờ mới bắt đầu trong dưới 30 phút -> 409", async () => {
  const { appt } = await scene();
  const soon = await h.addSlotIn(20);
  assert.equal((await h.move(3, appt, soon)).status, 409);
});

test("AC-21.7 RS-BR-06: giờ mới trùng lịch khác của bệnh nhân -> 409", async () => {
  const { appt } = await scene();
  await h.book(3, await h.addSlot({ day: 6, start: "10:00", end: "10:30", doctorId: 2 }));
  const clash = await h.addSlot({ day: 6, start: "10:15", end: "10:45" });
  assert.equal((await h.move(3, appt, clash)).status, 409);
});

test("AC-21.8 RS-BR-06: giờ mới chỉ chồng lên chính lịch đang đổi -> thành công", async () => {
  const { appt } = await scene();
  const overlapSelf = await h.addSlot({ day: 5, start: "09:15", end: "09:45", doctorId: 4 });
  assert.equal((await h.move(3, appt, overlapSelf)).status, 200);
});

test("AC-21.9 RS-BR-07: bệnh nhân tự đổi tối đa 2 lần, nhân viên vẫn đổi được", async () => {
  const { appt } = await scene();
  const [a, b, c, d] = await Promise.all([6, 7, 8, 9].map((day) => h.addSlot({ day })));
  const first = await h.move(3, appt, a);
  const second = await h.move(3, first.data.id, b);
  const third = await h.move(3, second.data.id, c);
  assert.equal(third.status, 409);
  const byStaff = await h.call("POST", `/api/appointments/${second.data.id}/reschedule`, h.STAFF, { slotId: d });
  assert.equal(byStaff.status, 200, byStaff.error);
});

test("AC-21.10: hai người cùng đổi vào một giờ -> đúng một người thắng", async () => {
  const a3 = await h.book(3, await h.addSlot({ day: 5 }));
  const a4 = await h.book(4, await h.addSlot({ day: 5, start: "10:00", end: "10:30" }));
  const target = await h.addSlot({ day: 6 });
  const results = await Promise.all([h.move(3, a3, target), h.move(4, a4, target)]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  await h.assertInvariants();
});

test("AC-22.1 RS-BR-10: đăng ký khám sớm tạo yêu cầu chờ gắn lịch, mức normal", async () => {
  const { appt } = await scene();
  const res = await h.wantEarlier(3, appt);
  assert.equal(res.status, 201, res.error);
  assert.equal(res.data.status, "waiting");
  assert.equal(res.data.priority, "normal");
  assert.equal(res.data.sourceAppointmentId, appt);
});

test("AC-22.2 RS-BR-10: đăng ký khám sớm lần hai -> 409", async () => {
  const { appt } = await scene();
  await h.wantEarlier(3, appt);
  assert.equal((await h.wantEarlier(3, appt)).status, 409);
  assert.equal((await h.wantEarlier(3, appt, { sameDoctor: true })).status, 409);
});

test("AC-22.3 RS-BR-01 RS-BR-02: lịch người khác 403, lịch đã hủy 409", async () => {
  const { appt } = await scene();
  assert.equal((await h.wantEarlier(4, appt)).status, 403);
  await h.cancel(h.USER[3], appt);
  assert.equal((await h.wantEarlier(3, appt)).status, 409);
});

// Bệnh nhân 3 muốn khám sớm; người khác hủy một giờ ngày +4.
async function earlierOffer() {
  const { current, appt } = await scene();
  const request = (await h.wantEarlier(3, appt)).data.id;
  const early = await h.addSlot({ day: 4 });
  await h.cancel(h.USER[4], await h.book(4, early));
  return { current, appt, request, early, offer: await h.pendingOffer(early) };
}

test("AC-22.4 RS-BR-09: giờ sớm hơn được mở -> bệnh nhân nhận đề xuất", async () => {
  const { offer } = await earlierOffer();
  assert.equal(offer.patientId, 3);
  const mine = await h.call("GET", "/api/my-offers?status=pending", h.USER[3]);
  assert.ok(mine.data[0].replacesLabel);
});

test("AC-22.5 RS-BR-11: giờ muộn hơn lịch đang giữ -> không đề xuất", async () => {
  const { appt } = await scene();
  await h.wantEarlier(3, appt);
  const later = await h.addSlot({ day: 8 });
  await h.cancel(h.USER[4], await h.book(4, later));
  assert.equal(await h.pendingOffer(later), null);
});

test("AC-22.6 RS-BR-08: chấp nhận -> hoán đổi nguyên tử", async () => {
  const { current, appt, request, early, offer } = await earlierOffer();
  const res = await h.accept(3, offer.id);
  assert.equal(res.status, 200, res.error);
  assert.equal(await h.apptStatus(appt), "cancelled");
  assert.equal(await h.slotStatus(current), "available");
  assert.equal(await h.slotStatus(early), "booked");
  assert.equal(await h.entryStatus(request), "fulfilled");
  assert.deepEqual(await h.activeSlotsOf(3), [early]);
});

test("AC-22.7: từ chối hoặc hết hạn -> lịch cũ giữ nguyên", async () => {
  const first = await earlierOffer();
  assert.equal((await h.decline(3, first.offer.id)).status, 200);
  assert.equal(await h.apptStatus(first.appt), "booked");
  const second = await h.addSlot({ day: 3 });
  await h.cancel(h.USER[5], await h.book(5, second));
  const offer = await h.pendingOffer(second);
  await h.pool.query("update appointment_offers set expires_at = now() - interval '1 second' where id = $1", [offer.id]);
  await h.offerEngine.sweepExpiredOffers();
  assert.equal(await h.apptStatus(first.appt), "booked");
  assert.equal(await h.entryStatus(first.request), "waiting");
});

test("AC-22.8 RS-BR-12: lịch gốc đã đổi trạng thái -> chấp nhận bị 409, không tạo lịch", async () => {
  const { appt, early, offer } = await earlierOffer();
  // Mô phỏng hook dọn dẹp bị lỗi: lịch gốc hủy thẳng trong DB, đề xuất vẫn pending.
  await h.pool.query("update appointments set status = 'cancelled' where id = $1", [appt]);
  assert.equal((await h.accept(3, offer.id)).status, 409);
  assert.equal(await h.slotStatus(early), "available");
  assert.deepEqual(await h.activeSlotsOf(3), []);
});

test("AC-23.1 RS-BR-09: giờ cũ của người được đổi sớm được mời cho người đang chờ", async () => {
  const { current, offer } = await earlierOffer();
  await h.waitFor(5);
  await h.accept(3, offer.id);
  assert.equal((await h.pendingOffer(current)).patientId, 5);
});

test("AC-23.2 RS-BR-11: chuỗi ba tầng dịch chuyển lần lượt rồi dừng", async () => {
  const day5 = await h.addSlot({ day: 5 });
  const day7 = await h.addSlot({ day: 7 });
  const appt2 = await h.book(2, await h.addSlot({ day: 4 }));
  const appt3 = await h.book(3, day5);
  const appt4 = await h.book(4, day7);
  await h.wantEarlier(3, appt3);
  await h.wantEarlier(4, appt4);
  const day4 = (await h.one("select slot_id from appointments where id = $1", [appt2])).slot_id;

  await h.cancel(h.USER[2], appt2);
  await h.accept(3, (await h.pendingOffer(day4)).id);
  await h.accept(4, (await h.pendingOffer(day5)).id);

  assert.deepEqual(await h.activeSlotsOf(3), [day4]);
  assert.deepEqual(await h.activeSlotsOf(4), [day5]);
  assert.equal(await h.pendingOffer(day7), null);
  assert.equal(await h.slotStatus(day7), "available");
  await h.assertInvariants();
});

test("AC-23.3 RS-BR-13: hủy lịch gốc -> yêu cầu đóng, đề xuất thu hồi, mời người kế", async () => {
  const { appt, request, early } = await earlierOffer();
  await h.waitFor(5);
  await h.cancel(h.USER[3], appt);
  assert.equal(await h.entryStatus(request), "cancelled");
  assert.equal((await h.pendingOffer(early)).patientId, 5);
  await h.assertInvariants();
});

test("AC-23.4 RS-BR-13: đổi tay lịch gốc -> yêu cầu khám sớm tự đóng", async () => {
  const { appt, request, early } = await earlierOffer();
  const target = await h.addSlot({ day: 6 });
  assert.equal((await h.move(3, appt, target)).status, 200);
  assert.equal(await h.entryStatus(request), "cancelled");
  assert.equal(await h.pendingOffer(early), null);
  await h.assertInvariants();
});

test("AC-23.5 RS-BR-14: không mời lại đúng giờ bệnh nhân vừa đổi đi", async () => {
  const { current, appt } = await scene();
  const entry = await h.waitFor(3); // yêu cầu chờ thường cùng chuyên khoa
  await h.move(3, appt, await h.addSlot({ day: 6 }));
  assert.equal(await h.pendingOffer(current), null);
  assert.equal(await h.entryStatus(entry), "waiting");
});

test("AC-24.1: nhân viên xem lịch sử đủ người đổi, giờ cũ, giờ mới, kiểu", async () => {
  const { offer } = await earlierOffer();
  await h.accept(3, offer.id);
  const res = await h.call("GET", "/api/reschedules", h.STAFF);
  assert.equal(res.status, 200);
  const [row] = res.data;
  assert.equal(row.kind, "waitlist");
  assert.ok(row.from > row.to && row.actorName && row.patientName);
});

test("AC-24.2: bệnh nhân không xem được lịch sử toàn hệ thống, chỉ xem của mình", async () => {
  const { appt } = await scene();
  await h.move(3, appt, await h.addSlot({ day: 6 }));
  assert.equal((await h.call("GET", "/api/reschedules", h.USER[3])).status, 403);
  assert.equal((await h.call("GET", "/api/my-reschedules", h.USER[3])).data.length, 1);
  assert.equal((await h.call("GET", "/api/my-reschedules", h.USER[4])).data.length, 0);
});

test("AC-25.1 RS-BR-04: nhân viên đổi hộ được lịch còn dưới 120 phút", async () => {
  const appt = await h.book(3, await h.addSlotIn(100));
  const target = await h.addSlot({ day: 6 });
  const res = await h.call("POST", `/api/appointments/${appt}/reschedule`, h.STAFF, { slotId: target });
  assert.equal(res.status, 200, res.error);
  const n = await h.one("select count(*)::int as c from notifications where user_id = $1", [h.USER[3]]);
  assert.equal(n.c, 1);
});
