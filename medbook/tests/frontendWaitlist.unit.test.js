// Unit test T13 + T14 (`public/js/state.js`, `public/js/views/patient.js`, `public/js/views/staff.js`).
const test = require("node:test");
const assert = require("node:assert/strict");

class MockClassList {
  constructor(initial = "") {
    this._set = new Set(String(initial).split(/\s+/).filter(Boolean));
  }
  add(...tokens) {
    tokens.forEach((t) => this._set.add(t));
  }
  remove(...tokens) {
    tokens.forEach((t) => this._set.delete(t));
  }
  toggle(token, force) {
    if (force === undefined) {
      if (this._set.has(token)) this._set.delete(token);
      else this._set.add(token);
      return this._set.has(token);
    }
    if (force) this._set.add(token);
    else this._set.delete(token);
    return Boolean(force);
  }
  contains(token) {
    return this._set.has(token);
  }
}

function parseAttributes(attrText) {
  const attrs = {};
  const attrRegex = /([a-zA-Z0-9_:-]+)(?:\s*=\s*"([^"]*)")?/g;
  let match;
  while ((match = attrRegex.exec(attrText)) !== null) {
    attrs[match[1]] = match[2] !== undefined ? match[2] : "";
  }
  return attrs;
}

function toCamelCase(name) {
  return name.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
}

class MockElement {
  constructor(tag = "div", attrs = {}) {
    this.tagName = tag.toUpperCase();
    this.attrs = { ...attrs };
    this.classList = new MockClassList(attrs.class || "");
    this.dataset = {};
    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith("data-")) {
        this.dataset[toCamelCase(k.slice(5))] = v;
      }
    }
    this.value = attrs.value ?? "";
    this.disabled = Object.prototype.hasOwnProperty.call(attrs, "disabled");
    this.textContent = "";
    this.children = [];
    this.listeners = {};
    this._innerHTML = "";
  }

  get innerHTML() {
    return this._innerHTML;
  }

  set innerHTML(html) {
    this._innerHTML = String(html || "");
    this.children = parseHtmlFragment(this._innerHTML);
  }

  addEventListener(type, fn) {
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push(fn);
  }

  async trigger(type, event = {}) {
    const handlers = this.listeners[type] || [];
    for (const fn of handlers) {
      await fn(event);
    }
  }

  matchesSingle(selector) {
    let rest = selector.trim();
    const tagMatch = rest.match(/^[a-zA-Z0-9]+/);
    if (tagMatch) {
      if (this.tagName !== tagMatch[0].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    const classMatches = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)];
    for (const m of classMatches) {
      if (!this.classList.contains(m[1])) return false;
    }
    const attrMatches = [...rest.matchAll(/\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g)];
    for (const m of attrMatches) {
      const attrName = m[1];
      if (!(attrName in this.attrs)) return false;
      if (m[2] !== undefined && this.attrs[attrName] !== m[2]) return false;
    }
    return true;
  }

  matches(selector) {
    return selector
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .some((part) => this.matchesSingle(part));
  }

  querySelectorAll(selector) {
    const found = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) found.push(child);
        walk(child);
      }
    };
    walk(this);
    return found;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

const VOID_TAGS = new Set(["input", "br", "hr", "img"]);

function parseHtmlFragment(html) {
  const root = new MockElement("root");
  const stack = [root];
  const tokenRegex = /(<\/?[a-zA-Z0-9]+(?:\s+[^<>]*)?\/?>)|([^<]+)/g;
  let match;
  while ((match = tokenRegex.exec(html)) !== null) {
    const tagToken = match[1];
    const textToken = match[2];
    if (textToken !== undefined) {
      const parent = stack[stack.length - 1];
      parent.textContent += textToken;
      continue;
    }
    if (tagToken.startsWith("</")) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const selfClosing = tagToken.endsWith("/>");
    const inner = tagToken.slice(1, selfClosing ? -2 : -1).trim();
    const spaceIdx = inner.search(/\s/);
    const tagName = (spaceIdx === -1 ? inner : inner.slice(0, spaceIdx)).toLowerCase();
    const attrText = spaceIdx === -1 ? "" : inner.slice(spaceIdx + 1);
    const node = new MockElement(tagName, parseAttributes(attrText));
    stack[stack.length - 1].children.push(node);
    if (!selfClosing && !VOID_TAGS.has(tagName)) {
      stack.push(node);
    }
  }
  return root.children;
}

function createDomHarness() {
  const elements = new Map();
  const dispatchedEvents = [];
  const intervals = [];
  const clearedIntervals = [];
  let nextTimerId = 1;

  const ensureElement = (id) => {
    if (!elements.has(id)) {
      elements.set(id, new MockElement("div", { id }));
    }
    return elements.get(id);
  };

  // Pre-create toast node used across handlers
  ensureElement("toast");

  const documentMock = {
    getElementById: (id) => ensureElement(id),
  };

  const windowMock = {
    setTimeout: (_fn, _ms) => nextTimerId++,
    clearTimeout: (_id) => {},
    setInterval: (fn, ms) => {
      const id = nextTimerId++;
      intervals.push({ id, fn, ms });
      return id;
    },
    clearInterval: (id) => {
      clearedIntervals.push(id);
    },
    dispatchEvent: (event) => {
      dispatchedEvents.push(event);
      return true;
    },
  };

  return {
    elements,
    ensureElement,
    dispatchedEvents,
    intervals,
    clearedIntervals,
    documentMock,
    windowMock,
  };
}

let savedGlobals;
let stateModule;
let patientModule;
let staffModule;
let mainModule;

test.before(async () => {
  savedGlobals = {
    document: globalThis.document,
    window: globalThis.window,
    fetch: globalThis.fetch,
    localStorage: globalThis.localStorage,
  };
  const h = createDomHarness();
  globalThis.document = h.documentMock;
  globalThis.window = h.windowMock;
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
  globalThis.__MEDBOOK_SKIP_BOOT__ = true;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ data: [] }) });

  stateModule = await import("../public/js/state.js");
  patientModule = await import("../public/js/views/patient.js");
  staffModule = await import("../public/js/views/staff.js");
  mainModule = await import("../public/js/main.js");
});

test.after(() => {
  mainModule?.stopPolling();
  patientModule?.stopOfferCountdown();
  globalThis.document = savedGlobals.document;
  globalThis.window = savedGlobals.window;
  globalThis.fetch = savedGlobals.fetch;
  globalThis.localStorage = savedGlobals.localStorage;
  delete globalThis.__MEDBOOK_SKIP_BOOT__;
});

function setupTestContext(routes = {}) {
  const harness = createDomHarness();
  const requests = [];
  globalThis.document = harness.documentMock;
  globalThis.window = harness.windowMock;
  globalThis.fetch = async (path, options = {}) => {
    const method = (options.method || "GET").toUpperCase();
    requests.push({ path, method, options });
    const key = `${method} ${path}`;
    const handler = routes[key] || routes[path];
    if (!handler) {
      throw new Error(`Unexpected fetch call: ${key}`);
    }
    const result = typeof handler === "function" ? await handler(options) : handler;
    const status = result.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => result.body ?? { data: result.data },
    };
  };

  stateModule.state.user = null;
  stateModule.state.users = [];
  stateModule.state.specializations = [];
  stateModule.state.doctors = [];

  return { harness, requests };
}

test("UT-LB1 T13/T14: state.labels ánh xạ đầy đủ nhãn tiếng Việt cho waitlist, priority và offer", () => {
  const { labels } = stateModule;
  for (const key of [
    "waiting",
    "offered",
    "fulfilled",
    "normal",
    "high",
    "urgent",
    "pending",
    "accepted",
    "declined",
    "expired",
    "revoked",
  ]) {
    assert.equal(typeof labels[key], "string");
    assert.ok(labels[key].length > 0, `Missing label for ${key}`);
  }
});

test("UT-P1 T13/WL-BR-01: renderWaitlistOptions nạp chuyên khoa, bác sĩ (tùy chọn) và thoát XSS", () => {
  const { harness } = setupTestContext();
  stateModule.state.specializations = [{ id: 1, name: "Tim mạch <script>" }];
  stateModule.state.doctors = [{ id: 10, name: "BS. An", specialization: "Tim mạch" }];

  patientModule.renderWaitlistOptions();

  const specHtml = harness.ensureElement("wlSpecialization").innerHTML;
  const docHtml = harness.ensureElement("wlDoctor").innerHTML;
  assert.ok(specHtml.includes('value="1"'));
  assert.ok(specHtml.includes("Tim mạch &lt;script&gt;"));
  assert.ok(!specHtml.includes("<script>"));
  assert.ok(docHtml.includes('<option value="">Bất kỳ bác sĩ</option>'));
  assert.ok(docHtml.includes("BS. An · Tim mạch"));

  stateModule.state.specializations = [];
  patientModule.renderWaitlistOptions();
  assert.ok(harness.ensureElement("wlSpecialization").innerHTML.includes("Chưa có chuyên khoa"));
});

test("UT-P2 T13/WL-BR-01/WL-BR-02/AC-01.1: createWaitingListEntry không gửi patientId/priority và reset ngày sau khi tạo", async () => {
  const { harness, requests } = setupTestContext({
    "POST /api/waiting-list": { status: 201, data: { id: 99 } },
    "GET /api/my-waiting-list": { data: [] },
  });
  stateModule.state.user = { id: 1, role: "patient" };
  harness.ensureElement("wlSpecialization").value = "2";
  harness.ensureElement("wlDoctor").value = "";
  harness.ensureElement("wlPreferredType").value = "online";
  harness.ensureElement("wlDateFrom").value = "2026-12-10";
  harness.ensureElement("wlDateTo").value = "";

  let prevented = false;
  await patientModule.createWaitingListEntry({
    preventDefault() {
      prevented = true;
    },
  });

  assert.equal(prevented, true);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].path, "/api/waiting-list");
  assert.equal(requests[0].options.headers["X-Demo-User-Id"], "1");

  const payload = JSON.parse(requests[0].options.body);
  assert.deepEqual(payload, {
    specializationId: 2,
    doctorId: null,
    preferredType: "online",
    desiredDateFrom: "2026-12-10",
    desiredDateTo: null,
  });
  assert.equal("patientId" in payload, false);
  assert.equal("priority" in payload, false);

  assert.equal(harness.ensureElement("wlDateFrom").value, "");
  assert.equal(harness.ensureElement("wlDateTo").value, "");
  assert.equal(harness.ensureElement("toast").textContent, "Đã đăng ký vào danh sách chờ");
  assert.equal(requests[1].path, "/api/my-waiting-list");
});

test("UT-P3 T13/WL-BR-12: các hàm patient.js bỏ qua khi role không phải patient", async () => {
  const { requests } = setupTestContext();
  stateModule.state.user = { id: 5, role: "staff" };

  let prevented = false;
  await patientModule.createWaitingListEntry({ preventDefault: () => (prevented = true) });
  await patientModule.loadMyWaitingList();
  await patientModule.loadMyOffers();
  await patientModule.loadPatientNotifications();

  assert.equal(prevented, true);
  assert.equal(requests.length, 0);
});

test("UT-P4 T13/AC-01.3/AC-01.4/WL-BR-02: loadMyWaitingList chỉ hiện nút Hủy cho waiting/offered và hiển thị ưu tiên chỉ đọc", async () => {
  const { harness } = setupTestContext({
    "GET /api/my-waiting-list": {
      data: [
        {
          id: 1,
          specialization: "Nhi <img onerror=alert(1)>",
          doctorName: null,
          preferredType: "in_person",
          desiredDateFrom: null,
          desiredDateTo: null,
          priority: "urgent",
          status: "waiting",
        },
        {
          id: 2,
          specialization: "Nội",
          doctorName: "BS. Bình",
          preferredType: "online",
          desiredDateFrom: "2026-12-10",
          desiredDateTo: "2026-12-12",
          priority: "normal",
          status: "fulfilled",
        },
      ],
    },
  });
  stateModule.state.user = { id: 1, role: "patient" };

  await patientModule.loadMyWaitingList();
  const list = harness.ensureElement("myWaitlist");
  assert.ok(list.innerHTML.includes("Nhi &lt;img onerror=alert(1)&gt;"));
  assert.ok(list.innerHTML.includes("Khẩn cấp"));
  assert.ok(list.innerHTML.includes("Bất kỳ bác sĩ"));
  assert.equal(list.querySelectorAll("[data-cancel-wl]").length, 1);
  assert.equal(list.querySelector("[data-cancel-wl]").dataset.cancelWl, "1");
});

test("UT-P5 T13/AC-01.4: bấm Hủy yêu cầu chờ gọi POST cancel, reload và hiện toast khi gặp lỗi 409", async () => {
  const { harness, requests } = setupTestContext({
    "GET /api/my-waiting-list": {
      data: [
        {
          id: 7,
          specialization: "Tim mạch",
          doctorName: "BS. An",
          preferredType: "in_person",
          desiredDateFrom: null,
          desiredDateTo: null,
          priority: "normal",
          status: "offered",
        },
      ],
    },
    "POST /api/waiting-list/7/cancel": { status: 200, data: { id: 7, status: "cancelled" } },
    "GET /api/my-offers?status=pending": { data: [] },
  });
  stateModule.state.user = { id: 1, role: "patient" };

  await patientModule.loadMyWaitingList();
  const cancelBtn = harness.ensureElement("myWaitlist").querySelector("[data-cancel-wl]");
  await cancelBtn.trigger("click");

  assert.ok(requests.some((r) => r.method === "POST" && r.path === "/api/waiting-list/7/cancel"));
  assert.ok(requests.some((r) => r.method === "GET" && r.path === "/api/my-offers?status=pending"));
  assert.equal(harness.ensureElement("toast").textContent, "Đã hủy yêu cầu chờ");

  // Error 409 surfaced to toast via onClick
  setupTestContext({
    "GET /api/my-waiting-list": {
      data: [
        {
          id: 8,
          specialization: "Tim mạch",
          doctorName: null,
          preferredType: "in_person",
          desiredDateFrom: null,
          desiredDateTo: null,
          priority: "normal",
          status: "waiting",
        },
      ],
    },
    "POST /api/waiting-list/8/cancel": {
      status: 409,
      body: { error: "Yêu cầu chờ đã đóng" },
    },
  });
  stateModule.state.user = { id: 1, role: "patient" };
  await patientModule.loadMyWaitingList();
  const btn2 = globalThis.document.getElementById("myWaitlist").querySelector("[data-cancel-wl]");
  await btn2.trigger("click");
  assert.equal(globalThis.document.getElementById("toast").textContent, "Yêu cầu chờ đã đóng");
});

test("UT-P6 T13/WL-BR-05/WL-BR-07: loadMyOffers lọc pending, tính đếm ngược MM:SS và quản lý timer", async () => {
  const futureIso = new Date(Date.now() + 125_000).toISOString();
  const { harness } = setupTestContext({
    "GET /api/my-offers?status=pending": {
      data: [
        {
          id: 11,
          status: "pending",
          expiresAt: futureIso,
          doctorName: "BS. An",
          specialization: "Tim mạch",
          date: "2026-12-10",
          startTime: "09:00",
          endTime: "09:30",
          room: "P101",
          preferredType: "in_person",
        },
        {
          id: 12,
          status: "expired",
          expiresAt: futureIso,
          doctorName: "BS. B",
          specialization: "Nội",
          date: "2026-12-10",
          startTime: "10:00",
          endTime: "10:30",
          room: "P102",
          preferredType: "online",
        },
      ],
    },
  });
  stateModule.state.user = { id: 1, role: "patient" };

  await patientModule.loadMyOffers();
  const list = harness.ensureElement("patientOffers");
  const cards = list.querySelectorAll("[data-expires-at]");
  assert.equal(cards.length, 1);
  const countdownText = cards[0].querySelector(".offer-countdown").textContent;
  assert.match(countdownText, /^Còn 02:0[45]$/);
  assert.equal(harness.intervals.length, 1);
  assert.equal(harness.intervals[0].ms, 1000);

  patientModule.stopOfferCountdown();
  assert.deepEqual(harness.clearedIntervals, [harness.intervals[0].id]);
});

test("UT-P7 T13/WL-BR-05/WL-BR-07/AC-02.3: loadMyOffers vô hiệu hóa nút khi offer quá hạn", async () => {
  const pastIso = new Date(Date.now() - 5_000).toISOString();
  const { harness } = setupTestContext({
    "GET /api/my-offers?status=pending": {
      data: [
        {
          id: 21,
          status: "pending",
          expiresAt: pastIso,
          doctorName: "BS. An",
          specialization: "Tim mạch",
          date: "2026-12-10",
          startTime: "09:00",
          endTime: "09:30",
          room: "P101",
          preferredType: "in_person",
        },
      ],
    },
  });
  stateModule.state.user = { id: 1, role: "patient" };

  await patientModule.loadMyOffers();
  const card = harness.ensureElement("patientOffers").querySelector("[data-expires-at]");
  assert.equal(card.querySelector(".offer-countdown").textContent, "Đã hết hạn");
  assert.equal(card.classList.contains("is-expired"), true);
  assert.equal(card.querySelector("[data-accept-offer]").disabled, true);
  assert.equal(card.querySelector("[data-decline-offer]").disabled, true);
  patientModule.stopOfferCountdown();
});

test("UT-P8 T13/AC-02.1/AC-02.2: acceptOffer phát medbook:reload; declineOffer reload offers và waitlist", async () => {
  const { harness, requests } = setupTestContext({
    "POST /api/offers/31/accept": { status: 200, data: { offer: { id: 31 } } },
    "POST /api/offers/32/decline": { status: 200, data: { id: 32, status: "declined" } },
    "GET /api/my-offers?status=pending": { data: [] },
    "GET /api/my-waiting-list": { data: [] },
    "GET /api/notifications": { data: [] },
  });
  stateModule.state.user = { id: 1, role: "patient" };

  await patientModule.acceptOffer(31);
  assert.equal(harness.ensureElement("toast").textContent, "Đã chấp nhận đề xuất và đặt lịch thành công");
  assert.equal(harness.dispatchedEvents.length, 1);
  assert.equal(harness.dispatchedEvents[0].type, "medbook:reload");

  await patientModule.declineOffer(32);
  assert.equal(harness.ensureElement("toast").textContent, "Đã từ chối đề xuất");
  assert.ok(requests.some((r) => r.path === "/api/my-offers?status=pending"));
  assert.ok(requests.some((r) => r.path === "/api/my-waiting-list"));
  assert.ok(requests.some((r) => r.path === "/api/notifications"));
});

test("UT-P9 T13/WL-BR-13/US-05: loadPatientNotifications cập nhật badge chưa đọc và đánh dấu đã đọc", async () => {
  let readCalled = false;
  const { harness } = setupTestContext({
    "GET /api/notifications": () => ({
      data: readCalled
        ? [
            {
              id: 50,
              title: "Có lịch trống",
              message: "Mời bạn xác nhận",
              isRead: true,
              createdAt: "2026-12-03T08:00:00.000Z",
            },
          ]
        : [
            {
              id: 50,
              title: "Có lịch trống",
              message: "Mời bạn xác nhận",
              isRead: false,
              createdAt: "2026-12-03T08:00:00.000Z",
            },
          ],
    }),
    "POST /api/notifications/50/read": () => {
      readCalled = true;
      return { status: 200, data: { id: 50, isRead: true } };
    },
  });
  stateModule.state.user = { id: 1, role: "patient" };

  await patientModule.loadPatientNotifications();
  const badge = harness.ensureElement("patientUnreadBadge");
  assert.equal(badge.textContent, "1");
  assert.equal(badge.classList.contains("hidden"), false);

  const btn = harness.ensureElement("patientNotifications").querySelector("[data-read-notif]");
  assert.equal(btn.dataset.readNotif, "50");
  await btn.trigger("click");

  assert.equal(readCalled, true);
  assert.equal(badge.textContent, "0");
  assert.equal(badge.classList.contains("hidden"), true);
});

test("UT-ST1 T14/US-04: renderStaffWaitlistOptions lọc bệnh nhân và syncCreatePriorityReasonUI ẩn/hiện ô nhập lý do khác", () => {
  const { harness } = setupTestContext();
  stateModule.state.users = [
    { id: 1, name: "Nguyễn Văn A", email: "a@demo.vn", role: "patient", patientId: 11 },
    { id: 2, name: "Nhân viên B", email: "b@demo.vn", role: "staff", patientId: null },
  ];
  stateModule.state.specializations = [{ id: 3, name: "Da liễu" }];
  stateModule.state.doctors = [{ id: 8, name: "BS. C", specialization: "Da liễu" }];

  staffModule.renderStaffWaitlistOptions();

  const patientOpts = harness.ensureElement("staffWlCreatePatient").innerHTML;
  assert.ok(patientOpts.includes("Nguyễn Văn A (a@demo.vn)"));
  assert.ok(!patientOpts.includes("Nhân viên B"));
  assert.ok(harness.ensureElement("staffWlSpecialization").innerHTML.includes("Tất cả chuyên khoa"));
  assert.ok(harness.ensureElement("staffWlCreateDoctor").innerHTML.includes("Bất kỳ bác sĩ"));

  const reasonSelect = harness.ensureElement("staffWlCreateReasonSelect");
  const customWrap = harness.ensureElement("staffWlCreateReasonCustomWrap");
  assert.equal(customWrap.classList.contains("hidden"), true);

  reasonSelect.value = "__other__";
  staffModule.syncCreatePriorityReasonUI();
  assert.equal(customWrap.classList.contains("hidden"), false);
});

test("UT-ST2 T14/WL-BR-01/WL-BR-02/US-04: createStaffWaitingListEntry bắt buộc lý do cho high/urgent và gửi đủ payload", async () => {
  const { harness, requests } = setupTestContext({
    "POST /api/waiting-list": { status: 201, data: { id: 101 } },
    "GET /api/waiting-list": { data: [] },
  });
  stateModule.state.user = { id: 2, role: "staff" };
  harness.ensureElement("staffWlCreatePatient").value = "11";
  harness.ensureElement("staffWlCreateSpecialization").value = "3";
  harness.ensureElement("staffWlCreateDoctor").value = "8";
  harness.ensureElement("staffWlCreateType").value = "in_person";
  harness.ensureElement("staffWlCreateDateFrom").value = "2026-12-15";
  harness.ensureElement("staffWlCreateDateTo").value = "2026-12-20";
  harness.ensureElement("staffWlCreatePriority").value = "urgent";
  harness.ensureElement("staffWlCreateReasonSelect").value = "";
  harness.ensureElement("staffWlCreateReasonCustom").value = "";

  await assert.rejects(
    () => staffModule.createStaffWaitingListEntry({ preventDefault() {} }),
    /Vui lòng chọn hoặc nhập lý do ưu tiên/,
  );
  assert.equal(requests.length, 0);

  harness.ensureElement("staffWlCreateReasonSelect").value = "__other__";
  harness.ensureElement("staffWlCreateReasonCustom").value = "  Cấp cứu sau phẫu thuật  ";
  await staffModule.createStaffWaitingListEntry({ preventDefault() {} });

  assert.equal(requests[0].method, "POST");
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    patientId: 11,
    specializationId: 3,
    doctorId: 8,
    preferredType: "in_person",
    desiredDateFrom: "2026-12-15",
    desiredDateTo: "2026-12-20",
    priority: "urgent",
    priorityReason: "Cấp cứu sau phẫu thuật",
  });
  assert.equal(harness.ensureElement("staffWlCreateReasonCustom").value, "");
  assert.equal(harness.ensureElement("toast").textContent, "Đã tạo yêu cầu chờ cho bệnh nhân");
});

test("UT-ST3 T14/US-04/WL-BR-12: loadStaffWaitingList truyền query bộ lọc và chỉ hiện nút quản lý khi waiting/offered", async () => {
  const { harness, requests } = setupTestContext({
    "GET /api/waiting-list?specializationId=3&priority=high&status=waiting": {
      data: [
        {
          id: 15,
          patientName: "Bệnh nhân A",
          specialization: "Da liễu",
          doctorName: null,
          preferredType: "in_person",
          desiredDateFrom: null,
          desiredDateTo: null,
          priority: "high",
          priorityReason: "Người cao tuổi / trẻ nhỏ / phụ nữ mang thai",
          status: "waiting",
        },
        {
          id: 16,
          patientName: "Bệnh nhân B",
          specialization: "Nội",
          doctorName: "BS. C",
          preferredType: "online",
          desiredDateFrom: null,
          desiredDateTo: null,
          priority: "normal",
          priorityReason: null,
          status: "cancelled",
        },
      ],
    },
  });
  stateModule.state.user = { id: 2, role: "staff" };
  harness.ensureElement("staffWlSpecialization").value = "3";
  harness.ensureElement("staffWlDoctor").value = "";
  harness.ensureElement("staffWlPriority").value = "high";
  harness.ensureElement("staffWlStatus").value = "waiting";

  await staffModule.loadStaffWaitingList();
  assert.equal(
    requests[0].path,
    "/api/waiting-list?specializationId=3&priority=high&status=waiting",
  );
  const list = harness.ensureElement("staffWaitlist");
  assert.equal(list.querySelectorAll("[data-update-priority]").length, 1);
  assert.equal(list.querySelectorAll("[data-staff-cancel-wl]").length, 1);
  assert.ok(list.innerHTML.includes("Lý do ưu tiên: Người cao tuổi"));

  // Guard for patient role
  const reqCountBefore = requests.length;
  stateModule.state.user = { id: 1, role: "patient" };
  await staffModule.loadStaffWaitingList();
  assert.equal(requests.length, reqCountBefore);
});

test("UT-ST4 T14/WL-BR-02/US-04: updateWaitingListPriority kiểm tra lý do bắt buộc và gọi PATCH priority", async () => {
  const { harness, requests } = setupTestContext({
    "PATCH /api/waiting-list/15/priority": { status: 200, data: { id: 15, priority: "high" } },
    "GET /api/waiting-list": { data: [] },
  });
  stateModule.state.user = { id: 2, role: "staff" };

  const container = harness.ensureElement("staffWaitlist");
  container.innerHTML = `
    <div>
      <select data-wl-priority="15"></select>
      <select data-wl-reason-select="15"></select>
      <input data-wl-reason-custom="15" />
    </div>
  `;
  container.querySelector('[data-wl-priority="15"]').value = "high";
  container.querySelector('[data-wl-reason-select="15"]').value = "";
  container.querySelector('[data-wl-reason-custom="15"]').value = "";

  await assert.rejects(
    () => staffModule.updateWaitingListPriority(15, container),
    /Vui lòng chọn hoặc nhập lý do ưu tiên/,
  );

  container.querySelector('[data-wl-reason-select="15"]').value =
    "Lịch tái khám quan trọng theo chỉ định bác sĩ";
  await staffModule.updateWaitingListPriority(15, container);

  assert.equal(requests[0].method, "PATCH");
  assert.equal(requests[0].path, "/api/waiting-list/15/priority");
  assert.deepEqual(JSON.parse(requests[0].options.body), {
    priority: "high",
    priorityReason: "Lịch tái khám quan trọng theo chỉ định bác sĩ",
  });
  assert.equal(harness.ensureElement("toast").textContent, "Đã cập nhật mức ưu tiên");
});

test("UT-ST5 T14/US-04: cancelStaffWaitingListEntry gọi POST cancel và reload waitlist + offers", async () => {
  const { harness, requests } = setupTestContext({
    "POST /api/waiting-list/22/cancel": { status: 200, data: { id: 22, status: "cancelled" } },
    "GET /api/waiting-list": { data: [] },
    "GET /api/offers": { data: [] },
  });
  stateModule.state.user = { id: 2, role: "staff" };

  await staffModule.cancelStaffWaitingListEntry(22);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].path, "/api/waiting-list/22/cancel");
  assert.equal(harness.ensureElement("toast").textContent, "Đã hủy yêu cầu chờ");
  assert.ok(requests.some((r) => r.path === "/api/waiting-list"));
  assert.ok(requests.some((r) => r.path === "/api/offers"));
});

test("UT-ST6 T14/US-05: loadStaffOffers lọc theo status khi có giá trị và render trạng thái rỗng", async () => {
  const { harness, requests } = setupTestContext({
    "GET /api/offers?status=pending": {
      data: [
        {
          id: 40,
          patientName: "Bệnh nhân A",
          doctorName: "BS. An",
          specialization: "Tim mạch",
          date: "2026-12-10",
          startTime: "09:00",
          endTime: "09:30",
          expiresAt: "2026-12-03T09:15:00.000Z",
          priority: "urgent",
          status: "pending",
        },
      ],
    },
    "GET /api/offers": { data: [] },
  });
  stateModule.state.user = { id: 2, role: "staff" };
  harness.ensureElement("staffOfferStatus").value = "pending";

  await staffModule.loadStaffOffers();
  assert.equal(requests[0].path, "/api/offers?status=pending");
  assert.ok(harness.ensureElement("staffOffers").innerHTML.includes("Bệnh nhân A · BS. An"));
  assert.ok(harness.ensureElement("staffOffers").innerHTML.includes("Chờ phản hồi"));

  harness.ensureElement("staffOfferStatus").value = "";
  await staffModule.loadStaffOffers();
  assert.equal(requests[1].path, "/api/offers");
  assert.ok(harness.ensureElement("staffOffers").innerHTML.includes("Chưa có đề xuất điều phối nào."));
});

test("UT-ST7 T14/WL-BR-13/US-05: loadStaffNotifications cập nhật badge chưa đọc và đánh dấu đã đọc", async () => {
  let read = false;
  const { harness } = setupTestContext({
    "GET /api/notifications": () => ({
      data: [
        {
          id: 60,
          title: "Hàng chờ trống",
          message: "Không có ứng viên phù hợp",
          isRead: read,
          createdAt: "2026-12-03T08:00:00.000Z",
        },
      ],
    }),
    "POST /api/notifications/60/read": () => {
      read = true;
      return { status: 200, data: { id: 60, isRead: true } };
    },
  });
  stateModule.state.user = { id: 2, role: "staff" };

  await staffModule.loadStaffNotifications();
  const badge = harness.ensureElement("staffUnreadBadge");
  assert.equal(badge.textContent, "1");
  assert.equal(badge.classList.contains("hidden"), false);

  const btn = harness.ensureElement("staffNotifications").querySelector("[data-staff-read-notif]");
  await btn.trigger("click");
  assert.equal(read, true);
  assert.equal(badge.textContent, "0");
  assert.equal(badge.classList.contains("hidden"), true);
});

test("UT-P10 T13: loadMyOffers bỏ qua khi logout giữa request và tự dừng timer khi offer hết hạn qua tick", async () => {
  const { harness } = setupTestContext({
    "GET /api/my-offers?status=pending": async () => {
      stateModule.state.user = null;
      return {
        data: [
          {
            id: 71,
            status: "pending",
            expiresAt: new Date(Date.now() + 60_000).toISOString(),
            doctorName: "BS. An",
            specialization: "Tim mạch",
            date: "2026-12-10",
            startTime: "09:00",
            endTime: "09:30",
            room: "P101",
            preferredType: "in_person",
          },
        ],
      };
    },
  });
  stateModule.state.user = { id: 1, role: "patient" };
  harness.ensureElement("patientOffers").innerHTML = "OLD";

  await patientModule.loadMyOffers();
  assert.equal(harness.ensureElement("patientOffers").innerHTML, "OLD");
  assert.equal(harness.intervals.length, 0);

  // Tick expiration stops interval automatically
  const soonIso = new Date(Date.now() + 1500).toISOString();
  const ctx2 = setupTestContext({
    "GET /api/my-offers?status=pending": {
      data: [
        {
          id: 72,
          status: "pending",
          expiresAt: soonIso,
          doctorName: "BS. An",
          specialization: "Tim mạch",
          date: "2026-12-10",
          startTime: "09:00",
          endTime: "09:30",
          room: "P101",
          preferredType: "in_person",
        },
      ],
    },
  });
  stateModule.state.user = { id: 1, role: "patient" };
  await patientModule.loadMyOffers();
  assert.equal(ctx2.harness.intervals.length, 1);

  const card = ctx2.harness.ensureElement("patientOffers").querySelector("[data-expires-at]");
  card.dataset.expiresAt = new Date(Date.now() - 1000).toISOString();
  ctx2.harness.intervals[0].fn();
  assert.equal(card.querySelector(".offer-countdown").textContent, "Đã hết hạn");
  assert.deepEqual(ctx2.harness.clearedIntervals, [ctx2.harness.intervals[0].id]);
});

test("UT-ST8 T14: staff.js thoát XSS ở danh sách chờ/thông báo và ẩn hiện ô lý do khác khi đổi select", async () => {
  const { harness } = setupTestContext({
    "GET /api/waiting-list": {
      data: [
        {
          id: 91,
          patientName: "A <script>alert(1)</script>",
          specialization: "Tim mạch",
          doctorName: null,
          preferredType: "in_person",
          desiredDateFrom: null,
          desiredDateTo: null,
          priority: "high",
          priorityReason: "Lý do <img onerror=alert(1)>",
          status: "waiting",
        },
      ],
    },
    "GET /api/notifications": {
      data: [
        {
          id: 92,
          title: "<b>Tiêu đề</b>",
          message: "<script>bad()</script>",
          isRead: false,
          createdAt: "2026-12-03T08:00:00.000Z",
        },
      ],
    },
  });
  stateModule.state.user = { id: 2, role: "staff" };

  await staffModule.loadStaffWaitingList();
  const wlList = harness.ensureElement("staffWaitlist");
  assert.ok(!wlList.innerHTML.includes("<script>"));
  assert.ok(wlList.innerHTML.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));

  const reasonSelect = wlList.querySelector('[data-wl-reason-select="91"]');
  const customInput = wlList.querySelector('[data-wl-reason-custom="91"]');
  reasonSelect.value = "__other__";
  await reasonSelect.trigger("change");
  assert.equal(customInput.classList.contains("hidden"), false);

  reasonSelect.value = "";
  await reasonSelect.trigger("change");
  assert.equal(customInput.classList.contains("hidden"), true);

  await staffModule.loadStaffNotifications();
  const notifHtml = harness.ensureElement("staffNotifications").innerHTML;
  assert.ok(!notifHtml.includes("<script>"));
  assert.ok(notifHtml.includes("&lt;b&gt;Tiêu đề&lt;/b&gt;"));
});

test("UT-M1 T13/T14/WL-BR-13: main.js startPolling/stopPolling quản lý timer 15000ms và loadAfterLogin reset bộ lọc bác sĩ", async () => {
  const { harness, requests } = setupTestContext({
    "GET /api/specializations": { data: [{ id: 1, name: "Tim mạch" }] },
    "GET /api/doctors?": { data: [{ id: 10, name: "BS. An", specialization: "Tim mạch", room: "A1", availableSlots: 1 }] },
    "GET /api/my-appointments": { data: [] },
    "GET /api/my-waiting-list": { data: [] },
    "GET /api/my-offers?status=pending": { data: [] },
    "GET /api/notifications": { data: [] },
  });
  stateModule.state.user = { id: 1, name: "An", email: "an@demo", role: "patient" };
  harness.ensureElement("specializationFilter").value = "99";
  harness.ensureElement("doctorSearch").value = "Lọc cũ";

  await mainModule.loadAfterLogin();

  assert.equal(harness.ensureElement("specializationFilter").value, "");
  assert.equal(harness.ensureElement("doctorSearch").value, "");
  assert.ok(requests.some((r) => r.path === "/api/doctors?"));
  assert.equal(harness.intervals.length, 1);
  assert.equal(harness.intervals[0].ms, 15000);

  const countBeforePoll = requests.length;
  await harness.intervals[0].fn();
  const polledPaths = requests.slice(countBeforePoll).map((r) => r.path);
  assert.ok(polledPaths.includes("/api/my-offers?status=pending"));
  assert.ok(polledPaths.includes("/api/notifications"));

  mainModule.stopPolling();
  assert.ok(harness.clearedIntervals.includes(harness.intervals[0].id));
});

test("UT-M2 DEF-02/AC-02.3/WL-BR-07: loadAfterLogin giữ nguyên offerCountdownTimer sau startPolling và hết hạn đúng lúc", async () => {
  const futureIso = new Date(Date.now() + 2000).toISOString();
  const { harness } = setupTestContext({
    "GET /api/specializations": { data: [{ id: 1, name: "Tim mạch" }] },
    "GET /api/doctors?": { data: [] },
    "GET /api/my-appointments": { data: [] },
    "GET /api/my-waiting-list": { data: [] },
    "GET /api/my-offers?status=pending": {
      data: [
        {
          id: 77,
          slotDate: "2026-12-20",
          startTime: "09:00",
          endTime: "09:30",
          doctorName: "BS. An",
          specialization: "Tim mạch",
          room: "P101",
          status: "pending",
          expiresAt: futureIso,
        },
      ],
    },
    "GET /api/notifications": { data: [] },
  });
  stateModule.state.user = { id: 1, name: "Huy", email: "huy@demo", role: "patient" };

  await mainModule.loadAfterLogin();

  const countdownTimer = harness.intervals.find((item) => item.ms === 1000);
  const pollTimer = harness.intervals.find((item) => item.ms === 15000);
  assert.ok(countdownTimer, "Phải khởi tạo offerCountdownTimer 1000ms");
  assert.ok(pollTimer, "Phải khởi tạo pollTimer 15000ms");
  assert.equal(
    harness.clearedIntervals.includes(countdownTimer.id),
    false,
    "startPolling() không được xóa offerCountdownTimer vừa tạo",
  );

  const card = harness.ensureElement("patientOffers").querySelector("[data-expires-at]");
  card.dataset.expiresAt = new Date(Date.now() - 1000).toISOString();
  countdownTimer.fn();

  assert.equal(card.querySelector(".offer-countdown").textContent, "Đã hết hạn");
  assert.equal(card.querySelector("[data-accept-offer]").disabled, true);
  assert.equal(card.querySelector("[data-decline-offer]").disabled, true);
  assert.ok(harness.clearedIntervals.includes(countdownTimer.id));

  mainModule.stopPolling();
});

test("UT-M3 DEF-02/WL-BR-13: startPolling chỉ reset pollTimer, stopPolling dọn sạch cả pollTimer và offerCountdownTimer", async () => {
  const futureIso = new Date(Date.now() + 60000).toISOString();
  const { harness } = setupTestContext({
    "GET /api/my-offers?status=pending": {
      data: [
        {
          id: 88,
          slotDate: "2026-12-20",
          startTime: "10:00",
          endTime: "10:30",
          doctorName: "BS. Bình",
          specialization: "Nội",
          room: "P102",
          status: "pending",
          expiresAt: futureIso,
        },
      ],
    },
  });
  stateModule.state.user = { id: 1, name: "Huy", email: "huy@demo", role: "patient" };

  await patientModule.loadMyOffers();
  const countdownTimer = harness.intervals.find((item) => item.ms === 1000);
  assert.ok(countdownTimer);

  mainModule.startPolling();
  const firstPollTimer = harness.intervals.find((item) => item.ms === 15000);
  assert.ok(firstPollTimer);
  assert.equal(harness.clearedIntervals.includes(countdownTimer.id), false);

  mainModule.startPolling();
  const pollTimers = harness.intervals.filter((item) => item.ms === 15000);
  assert.equal(pollTimers.length, 2);
  assert.ok(harness.clearedIntervals.includes(firstPollTimer.id));
  assert.equal(harness.clearedIntervals.includes(countdownTimer.id), false);

  mainModule.stopPolling();
  assert.ok(harness.clearedIntervals.includes(pollTimers[1].id));
  assert.ok(harness.clearedIntervals.includes(countdownTimer.id));
});

test("UT-M4 AC-02.3: loadMyOffers không tạo offerCountdownTimer khi mọi đề xuất pending đều đã hết hạn", async () => {
  const pastIso = new Date(Date.now() - 5000).toISOString();
  const { harness } = setupTestContext({
    "GET /api/my-offers?status=pending": {
      data: [
        {
          id: 99,
          slotDate: "2026-12-20",
          startTime: "11:00",
          endTime: "11:30",
          doctorName: "BS. Chi",
          specialization: "Nhi",
          room: "P103",
          status: "pending",
          expiresAt: pastIso,
        },
      ],
    },
  });
  stateModule.state.user = { id: 1, name: "Huy", email: "huy@demo", role: "patient" };

  await patientModule.loadMyOffers();

  const countdownTimer = harness.intervals.find((item) => item.ms === 1000);
  assert.equal(countdownTimer, undefined);
  const card = harness.ensureElement("patientOffers").querySelector("[data-expires-at]");
  assert.equal(card.querySelector(".offer-countdown").textContent, "Đã hết hạn");
  assert.equal(card.querySelector("[data-accept-offer]").disabled, true);
  assert.equal(card.querySelector("[data-decline-offer]").disabled, true);
});
