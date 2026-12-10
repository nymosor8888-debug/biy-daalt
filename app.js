import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDs6OcX0J9u-KRXYO_cTEIaly7k3ehFje4",
  authDomain: "shutis-feedback.firebaseapp.com",
  projectId: "shutis-feedback",
  storageBucket: "shutis-feedback.firebasestorage.app",
  messagingSenderId: "985951004244",
  appId: "1:985951004244:web:7fe534e7954e2ab694efc1"
};
const firebaseApp = initializeApp(firebaseConfig);
const auth = getAuth(firebaseApp);
const db = getFirestore(firebaseApp);
let verifiedAdmin = false;
let firebaseAuthReady = false;

const KEYS = {
  roster: "must_ict_fb_roster_v1",
  students: "must_ict_fb_students_v1",
  admin: "must_ict_fb_admin_v1",
  admins: "must_ict_fb_admins_v1",
  staff: "must_ict_fb_staff_v1",
  feedbacks: "must_ict_fb_items_v1",
  session: "must_ict_fb_session_v1"
};

const LEVELS = {
  B: "Бакалавр",
  M: "Магистр",
  D: "Доктор",
  K: "Коллеж",
  C: "Мэргэжлийн сургалт"
};

const STATUS_META = {
  new: { label: "Шинэ", cls: "st-new", step: 1 },
  review: { label: "Хянасан", cls: "st-review", step: 2 },
  routed: { label: "Шилжүүлсэн", cls: "st-routed", step: 3 },
  resolved: { label: "Шийдвэрлэсэн", cls: "st-resolved", step: 4 }
};

const DEFAULT_ROSTER = [
  { code: "B252270182", name: "Оюутан B252270182", school: "МХТС" },
  { code: "B220910001", name: "Б. Тэмүүлэн", school: "МХТС" },
  { code: "B230920045", name: "Д. Анужин", school: "МХТС" },
  { code: "B210930112", name: "Г. Бат-Эрдэнэ", school: "МХТС" },
  { code: "B240910088", name: "Э. Номин", school: "МХТС" },
  { code: "B230940017", name: "С. Мөнх-Оргил", school: "МХТС" }
];

const DEFAULT_FEEDBACKS = [
  {
    id: "FB-101",
    studentCode: "B220910001",
    studentName: "Б. Тэмүүлэн",
    category: "Лаборатори, компьютер, Wi-Fi",
    title: "МХТС-ийн 304 тоот лабораторийн Wi-Fi тасалдах",
    body: "Хичээлийн үеэр дотоод сүлжээ түр тасалдаж байна.",
    urgent: true,
    anonymous: false,
    fileName: "",
    filePreview: "",
    status: "routed",
    adminNote: "Сүлжээний багт яаралтай шалгуулахаар шилжүүллээ.",
    assignedCode: "NET-01",
    assignedLabel: "Сүлжээний алба (NET-01)",
    officialReply: "",
    history: ["10:15 — Оюутан илгээв", "10:40 — Админ хянаж NET-01 руу шилжүүлэв"],
    supportIds: [],
    opposeIds: [],
    resolutionReason: ""
  },
  {
    id: "FB-102",
    studentCode: "B230920045",
    studentName: "Д. Анужин",
    category: "Сургалт, хичээлийн хуваарь",
    title: "Лабораторийн цагийн давхцал",
    body: "Долоо хоногийн Лхагва гарагийн дадлагын цаг давхцаж байна.",
    urgent: false,
    anonymous: true,
    fileName: "",
    filePreview: "",
    status: "resolved",
    adminNote: "Сургалтын албанд шилжүүлсэн.",
    assignedCode: "TCH-101",
    assignedLabel: "Сургалтын алба (TCH-101)",
    officialReply: "Дадлагын дэд бүлгийн хуваарийг шинэчилж, оюутны системд тусгалаа.",
    history: ["09:00 — Оюутан илгээв", "09:30 — TCH-101 руу шилжүүлэв", "11:20 — Шийдвэрлэгдсэн"],
    supportIds: [],
    opposeIds: [],
    resolutionReason: "Дадлагын хуваарь давхцсан тул дэд бүлгийн цагийг өөрчилсөн."
  }
];

function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeCode(raw) {
  return String(raw || "").trim().toUpperCase().replace(/\s+/g, "-");
}

function nowTime() {
  return new Date().toTimeString().slice(0, 5);
}

function showToast(msg) {
  const wrap = document.getElementById("toast-wrap");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function parseStudentCode(rawCode) {
  const code = String(rawCode || "").trim().toUpperCase();
  const match = /^([BMDKC])(\d{2})(\d{3})(\d{4})$/.exec(code);
  if (!match) {
    return {
      ok: false,
      code,
      error: "Кодын формат буруу байна. 1 үсэг (B, M, D, K, C) + 9 тоо байх ёстой (ж-нь: B252270182)."
    };
  }
  const [, level, yrTwo, program, serial] = match;
  const year = 2000 + Number(yrTwo);
  const currentYear = new Date().getFullYear();
  if (year > currentYear) {
    return { ok: false, code, error: `Элссэн он (${year}) ирээдүйд байна.` };
  }
  if (serial === "0000") {
    return { ok: false, code, error: "Хувийн дугаар 0000 байж болохгүй." };
  }
  return {
    ok: true,
    code,
    summary: `${LEVELS[level]} · ${year} онд элссэн · хөтөлбөр ${program} · дугаар ${serial}`
  };
}

(async function initSeed() {
  if (!localStorage.getItem(KEYS.roster)) saveJSON(KEYS.roster, DEFAULT_ROSTER);
  if (!localStorage.getItem(KEYS.feedbacks)) saveJSON(KEYS.feedbacks, DEFAULT_FEEDBACKS);
  const legacyAdmin = loadJSON(KEYS.admin, null);
  if (legacyAdmin && !localStorage.getItem(KEYS.admins)) {
    saveJSON(KEYS.admins, [legacyAdmin]);
  }
  const students = loadJSON(KEYS.students, {});
  if (!students["B220910001"]) {
    students["B220910001"] = {
      code: "B220910001",
      name: "Б. Тэмүүлэн",
      school: "МХТС",
      pwHash: await sha256Hex("1234")
    };
    saveJSON(KEYS.students, students);
  }
})();

const authView = document.getElementById("auth-view");
const studentApp = document.getElementById("student-app");
const adminApp = document.getElementById("admin-app");
const staffApp = document.getElementById("staff-app");
const topSession = document.getElementById("topbar-session");
const topUserInfo = document.getElementById("topbar-user-info");
const authNotice = document.getElementById("auth-notice");

function showAuthNotice(type, text) {
  authNotice.className = `notice ${type}`;
  authNotice.textContent = text;
  authNotice.hidden = false;
}

function hideAuthNotice() {
  authNotice.hidden = true;
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.setAttribute("aria-selected", String(b === btn)));
    document.querySelectorAll(".panel").forEach((p) => {
      p.hidden = p.id !== btn.dataset.target;
    });
    hideAuthNotice();
    if (btn.id === "tab-staff") refreshStaffForms();
  });
});

document.querySelectorAll(".toggle-pw").forEach((btn) => {
  btn.addEventListener("click", () => {
    const inp = document.getElementById(btn.dataset.for);
    const hidden = inp.type === "password";
    inp.type = hidden ? "text" : "password";
    btn.textContent = hidden ? "Нуух" : "Харах";
  });
});

function routeBySession() {
  const session = loadJSON(KEYS.session, null);
  if (!session || (session.role === "admin" && !verifiedAdmin)) {
    authView.hidden = false;
    studentApp.hidden = true;
    adminApp.hidden = true;
    staffApp.hidden = true;
    topSession.hidden = true;
    if (session?.role === "admin" && !verifiedAdmin) localStorage.removeItem(KEYS.session);
    return;
  }

  authView.hidden = true;
  topSession.hidden = false;
  topUserInfo.textContent = `${session.roleLabel}: ${session.userLabel}`;
  studentApp.hidden = session.role !== "student";
  adminApp.hidden = session.role !== "admin";
  staffApp.hidden = session.role !== "staff";
  if (session.role === "student") renderStudentApp(session);
  if (session.role === "admin" && verifiedAdmin) renderAdminApp();
  if (session.role === "staff") renderStaffApp(session);
}

function setSession(obj) {
  saveJSON(KEYS.session, obj);
  routeBySession();
}

document.getElementById("btn-logout").addEventListener("click", async () => {
  try {
    if (auth.currentUser) await signOut(auth);
  } catch (error) {
    console.error("Firebase sign-out error:", error);
  }
  verifiedAdmin = false;
  localStorage.removeItem(KEYS.session);
  routeBySession();
  showToast("Системээс гарлаа.");
});

// Firebase хэрэглэгчийг сэргээхдээ админы эрхийг Firestore-оос заавал шалгана.
onAuthStateChanged(auth, async (user) => {
  firebaseAuthReady = true;
  verifiedAdmin = false;
  if (!user) {
    const saved = loadJSON(KEYS.session, null);
    if (saved?.role === "admin") localStorage.removeItem(KEYS.session);
    routeBySession();
    return;
  }
  try {
    const adminSnap = await getDoc(doc(db, "admins", user.uid));
    if (adminSnap.exists() && adminSnap.data().role === "admin") {
      verifiedAdmin = true;
      setSession({
        role: "admin",
        uid: user.uid,
        email: user.email || "",
        roleLabel: "Админ (МХТС)",
        userLabel: user.email || "Админ"
      });
    } else {
      await signOut(auth);
      localStorage.removeItem(KEYS.session);
      routeBySession();
      showAuthNotice("err", "Таны бүртгэлд админы эрх олгогдоогүй байна.");
    }
  } catch (error) {
    console.error("Admin role verification failed:", error);
    await signOut(auth);
    localStorage.removeItem(KEYS.session);
    routeBySession();
    showAuthNotice("err", "Админы эрхийг шалгаж чадсангүй. Интернэт болон Firestore Rules-ээ шалгана уу.");
  }
});

// --- STUDENT AUTH ---
const stuLoginForm = document.getElementById("stu-login-form");
const stuRegForm = document.getElementById("stu-register-form");
const stuInfo = document.getElementById("stu-code-info");
const regCodeInp = document.getElementById("stu-reg-code");
const regNameInp = document.getElementById("stu-reg-name");
const loginCodeInp = document.getElementById("stu-login-code");

document.getElementById("stu-mode-login").addEventListener("click", () => {
  document.getElementById("stu-mode-login").classList.add("active");
  document.getElementById("stu-mode-register").classList.remove("active");
  stuLoginForm.hidden = false;
  stuRegForm.hidden = true;
  hideAuthNotice();
});

document.getElementById("stu-mode-register").addEventListener("click", () => {
  document.getElementById("stu-mode-register").classList.add("active");
  document.getElementById("stu-mode-login").classList.remove("active");
  stuRegForm.hidden = false;
  stuLoginForm.hidden = true;
  hideAuthNotice();
});

function previewStudentCode(val) {
  if (!val.trim()) {
    stuInfo.hidden = true;
    return;
  }
  const p = parseStudentCode(val);
  if (!p.ok) {
    stuInfo.className = "notice err";
    stuInfo.textContent = p.error;
    stuInfo.hidden = false;
    return;
  }
  const found = loadJSON(KEYS.roster, DEFAULT_ROSTER).find((r) => r.code === p.code);
  stuInfo.className = "notice ok";
  stuInfo.textContent = found
    ? `${p.summary} · МХТС бүртгэлтэй (${found.name})`
    : `${p.summary} · Бүртгэлийн жагсаалтад хараахан ороогүй байна.`;
  stuInfo.hidden = false;
}

regCodeInp.addEventListener("input", (e) => {
  e.target.value = e.target.value.toUpperCase();
  previewStudentCode(e.target.value);
  const found = loadJSON(KEYS.roster, DEFAULT_ROSTER).find((r) => r.code === e.target.value.trim());
  if (found && !regNameInp.value.trim()) regNameInp.value = found.name;
});

loginCodeInp.addEventListener("input", (e) => {
  e.target.value = e.target.value.toUpperCase();
});

document.getElementById("sample-chips").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  loginCodeInp.value = chip.dataset.code;
  regCodeInp.value = chip.dataset.code;
  previewStudentCode(chip.dataset.code);
});

stuLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAuthNotice();
  const p = parseStudentCode(loginCodeInp.value);
  if (!p.ok) return showAuthNotice("err", p.error);
  const acc = loadJSON(KEYS.students, {})[p.code];
  if (!acc) return showAuthNotice("err", "Бүртгэл олдсонгүй. Эхлээд «Бүртгүүлэх» хэсгээр бүртгүүлнэ үү.");
  if ((await sha256Hex(document.getElementById("stu-login-pw").value)) !== acc.pwHash) {
    return showAuthNotice("err", "Код эсвэл нууц үг буруу байна.");
  }
  setSession({
    role: "student",
    code: acc.code,
    name: acc.name,
    roleLabel: "Оюутан (МХТС)",
    userLabel: `${acc.name} · ${acc.code}`
  });
  showToast(`Тавтай морил, ${acc.name}`);
});

stuRegForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAuthNotice();
  const p = parseStudentCode(regCodeInp.value);
  if (!p.ok) return showAuthNotice("err", p.error);
  const name = regNameInp.value.trim();
  const pw = document.getElementById("stu-reg-pw").value;
  if (name.length < 2) return showAuthNotice("err", "Нэрээ зөв оруулна уу.");
  if (pw.length < 6) return showAuthNotice("err", "Нууц үг 6+ тэмдэгт байх ёстой.");

  const rosterEntry = loadJSON(KEYS.roster, DEFAULT_ROSTER).find((r) => r.code === p.code);
  if (!rosterEntry) return showAuthNotice("err", "Энэ код МХТС-ийн бүртгэлд олдсонгүй. Админаар код нэмүүлнэ үү.");

  const students = loadJSON(KEYS.students, {});
  if (students[p.code]) return showAuthNotice("err", "Энэ код аль хэдийн бүртгэгдсэн байна.");

  students[p.code] = { code: p.code, name, school: "МХТС", pwHash: await sha256Hex(pw) };
  saveJSON(KEYS.students, students);
  setSession({
    role: "student",
    code: p.code,
    name,
    roleLabel: "Оюутан (МХТС)",
    userLabel: `${name} · ${p.code}`
  });
  showToast("Бүртгэл амжилттай!");
});

// --- ADMIN AUTH: Firebase Authentication + Firestore role check ---
const adminSetupForm = document.getElementById("admin-setup-form");
const adminLoginForm = document.getElementById("admin-login-form");
const adminPwForm = document.getElementById("admin-pw-form");
adminSetupForm.hidden = true;
adminPwForm.hidden = true;
document.getElementById("admin-account-management").hidden = false;

adminLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAuthNotice();
  const email = document.getElementById("admin-login-name").value.trim();
  const password = document.getElementById("admin-login-pw").value;
  const submit = adminLoginForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  submit.textContent = "Шалгаж байна...";
  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    const user = credential.user;
    const adminSnap = await getDoc(doc(db, "admins", user.uid));
    if (!adminSnap.exists() || adminSnap.data().role !== "admin") {
      await signOut(auth);
      verifiedAdmin = false;
      return showAuthNotice("err", "Нэвтрэлт амжилттай боловч энэ хэрэглэгчид админы эрх олгогдоогүй байна.");
    }
    verifiedAdmin = true;
    setSession({
      role: "admin",
      uid: user.uid,
      email: user.email || email,
      roleLabel: "Админ (МХТС)",
      userLabel: user.email || email
    });
    adminLoginForm.reset();
    showToast("Админаар амжилттай нэвтэрлээ.");
  } catch (error) {
    console.error("Firebase admin login error:", error);
    const messages = {
      "auth/invalid-credential": "Имэйл эсвэл нууц үг буруу байна.",
      "auth/user-not-found": "Ийм имэйлтэй хэрэглэгч олдсонгүй.",
      "auth/wrong-password": "Нууц үг буруу байна.",
      "auth/invalid-email": "Имэйл хаягийн формат буруу байна.",
      "auth/too-many-requests": "Олон удаа буруу оролдсон байна. Түр хүлээгээд дахин оролдоно уу.",
      "auth/network-request-failed": "Интернэт холболтоо шалгана уу."
    };
    showAuthNotice("err", messages[error.code] || "Нэвтрэхэд алдаа гарлаа. Имэйл, нууц үг болон Firebase тохиргоог шалгана уу.");
  } finally {
    submit.disabled = false;
    submit.textContent = "Админаар нэвтрэх";
  }
});

// --- STAFF / TEACHER AUTH ---
const staffCreateForm = document.getElementById("staff-create-form");
const staffLoginForm = document.getElementById("staff-login-form");
const staffPwForm = document.getElementById("staff-pw-form");
const btnBackStaff = document.getElementById("btn-back-staff-login");

function refreshStaffForms(forceCreate = false) {
  const list = loadJSON(KEYS.staff, {});
  const hasAny = Object.keys(list).length > 0;
  const showCreate = forceCreate || !hasAny;
  staffCreateForm.hidden = !showCreate;
  staffLoginForm.hidden = showCreate;
  btnBackStaff.hidden = !hasAny;
  if (showCreate) staffPwForm.hidden = true;
}
refreshStaffForms();

["staff-create-code", "staff-login-code", "staff-pw-code"].forEach((id) => {
  document.getElementById(id).addEventListener("input", (e) => {
    e.target.value = e.target.value.toUpperCase();
  });
});

document.getElementById("btn-show-staff-create").addEventListener("click", () => {
  hideAuthNotice();
  refreshStaffForms(true);
});

btnBackStaff.addEventListener("click", () => {
  hideAuthNotice();
  refreshStaffForms(false);
});

staffCreateForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAuthNotice();
  const code = normalizeCode(document.getElementById("staff-create-code").value);
  const name = document.getElementById("staff-create-name").value.trim();
  const pw = document.getElementById("staff-create-pw").value;
  const pw2 = document.getElementById("staff-create-pw2").value;

  if (!/^[A-Z0-9_-]{3,20}$/.test(code)) {
    return showAuthNotice("err", "Код 3-20 тэмдэгт (ж-нь: TCH-101) байх ёстой.");
  }
  if (name.length < 2) return showAuthNotice("err", "Багшийн нэр эсвэл албаа оруулна уу.");
  if (pw.length < 6) return showAuthNotice("err", "Нууц үг 6+ тэмдэгт байх ёстой.");
  if (pw !== pw2) return showAuthNotice("err", "Давтан нууц үг таарахгүй.");

  const list = loadJSON(KEYS.staff, {});
  if (list[code]) return showAuthNotice("err", `"${code}" код аль хэдийн үүссэн байна.`);

  list[code] = { code, name, pwHash: await sha256Hex(pw) };
  saveJSON(KEYS.staff, list);
  staffCreateForm.reset();
  refreshStaffForms(false);
  setSession({
    role: "staff",
    code,
    name,
    roleLabel: "Алба / Багш (МХТС)",
    userLabel: `${name} · ${code}`
  });
  showToast(`"${code}" кодоор нэвтэрлээ.`);
});

staffLoginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAuthNotice();
  const code = normalizeCode(document.getElementById("staff-login-code").value);
  const acc = loadJSON(KEYS.staff, {})[code];
  if (!acc) return showAuthNotice("err", `"${code}" код олдсонгүй. Эхлээд код үүсгэнэ үү.`);
  if ((await sha256Hex(document.getElementById("staff-login-pw").value)) !== acc.pwHash) {
    return showAuthNotice("err", "Код эсвэл нууц үг буруу байна.");
  }
  setSession({
    role: "staff",
    code: acc.code,
    name: acc.name,
    roleLabel: "Алба / Багш (МХТС)",
    userLabel: `${acc.name} · ${acc.code}`
  });
  showToast(`Нэвтэрлээ: ${acc.name}`);
});

document.getElementById("btn-toggle-staff-pw").addEventListener("click", () => {
  hideAuthNotice();
  staffPwForm.hidden = !staffPwForm.hidden;
});

staffPwForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideAuthNotice();
  const code = normalizeCode(document.getElementById("staff-pw-code").value);
  const list = loadJSON(KEYS.staff, {});
  const acc = list[code];
  if (!acc) return showAuthNotice("err", `"${code}" код олдсонгүй.`);
  if ((await sha256Hex(document.getElementById("staff-old-pw").value)) !== acc.pwHash) {
    return showAuthNotice("err", "Одоогийн нууц үг буруу.");
  }
  const n1 = document.getElementById("staff-new-pw").value;
  const n2 = document.getElementById("staff-new-pw2").value;
  if (n1.length < 6) return showAuthNotice("err", "Шинэ нууц үг 6+ тэмдэгт байх ёстой.");
  if (n1 !== n2) return showAuthNotice("err", "Шинэ нууц үг таарахгүй.");
  acc.pwHash = await sha256Hex(n1);
  saveJSON(KEYS.staff, list);
  staffPwForm.reset();
  staffPwForm.hidden = true;
  showAuthNotice("ok", `"${code}" кодын нууц үг солигдлоо.`);
});

// --- STUDENT APP ---
let pendingFilePreview = "";
let pendingFileName = "";

document.getElementById("fb-file").addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  const img = document.getElementById("fb-img-preview");
  if (!file) {
    pendingFileName = "";
    pendingFilePreview = "";
    img.hidden = true;
    return;
  }
  pendingFileName = file.name;
  if (file.type.startsWith("image/")) {
    const reader = new FileReader();
    reader.onload = () => {
      pendingFilePreview = String(reader.result || "");
      img.src = pendingFilePreview;
      img.hidden = false;
    };
    reader.readAsDataURL(file);
  } else {
    pendingFilePreview = "";
    img.hidden = true;
  }
});

document.getElementById("feedback-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const session = loadJSON(KEYS.session, null);
  if (!session || session.role !== "student") return;

  const items = loadJSON(KEYS.feedbacks, DEFAULT_FEEDBACKS);
  const id = "FB-" + String(100 + items.length + 1);
  items.unshift({
    id,
    studentCode: session.code,
    studentName: session.name,
    category: document.getElementById("fb-category").value,
    title: document.getElementById("fb-title").value.trim(),
    body: document.getElementById("fb-body").value.trim(),
    urgent: document.getElementById("fb-urgent").checked,
    anonymous: document.getElementById("fb-anon").checked,
    fileName: pendingFileName,
    filePreview: pendingFilePreview,
    status: "new",
    adminNote: "",
    assignedCode: "",
    assignedLabel: "",
    officialReply: "",
    resolutionReason: "",
    supportIds: [],
    opposeIds: [],
    history: [`${nowTime()} — Оюутан илгээв`]
  });
  saveJSON(KEYS.feedbacks, items);
  e.target.reset();
  pendingFileName = "";
  pendingFilePreview = "";
  document.getElementById("fb-img-preview").hidden = true;
  showToast(`Санал бүртгэгдлээ (${id}).`);
  renderStudentApp(session);
});

document.getElementById("stu-filter-status").addEventListener("change", () => {
  const session = loadJSON(KEYS.session, null);
  if (session && session.role === "student") renderStudentApp(session);
});

function renderSteps(status) {
  const cur = (STATUS_META[status] || STATUS_META.new).step;
  const names = ["1. Илгээсэн", "2. Хянасан", "3. Шилжүүлсэн", "4. Шийдвэрлэсэн"];
  return `<div class="steps">${names.map((n, i) => `<div class="step ${i + 1 <= cur ? "done" : ""}">${n}</div>`).join("")}</div>`;
}

function renderStudentApp(session) {
  document.getElementById("stu-profile-name").textContent = session.name;
  document.getElementById("stu-profile-meta").textContent = `Код: ${session.code} · МХТС`;

  const mine = loadJSON(KEYS.feedbacks, DEFAULT_FEEDBACKS).filter((x) => x.studentCode === session.code);
  document.getElementById("stu-stat-total").textContent = String(mine.length);
  document.getElementById("stu-stat-resolved").textContent = String(mine.filter((x) => x.status === "resolved").length);
  document.getElementById("stu-stat-active").textContent = String(mine.filter((x) => x.status !== "resolved").length);

  const filter = document.getElementById("stu-filter-status").value;
  const list = filter === "all" ? mine : mine.filter((x) => x.status === filter);
  const container = document.getElementById("student-tickets-list");
  container.innerHTML = "";

  if (!list.length) {
    container.innerHTML = `<p class="stat-lbl">Санал олдсонгүй.</p>`;
  } else {
    list.forEach((fb) => {
      const st = STATUS_META[fb.status] || STATUS_META.new;
      const card = document.createElement("div");
      card.className = `ticket ${fb.urgent ? "urgent" : ""}`;
      card.innerHTML = `
        <div class="ticket-top">
          <div><strong>${fb.id}</strong> · <span>${fb.category}</span> ${fb.urgent ? `<span class="badge st-new">Яаралтай</span>` : ""}</div>
          <span class="badge ${st.cls}">${st.label}</span>
        </div>
        <div style="font-weight:700;margin-bottom:4px;">${fb.title}</div>
        <p style="margin:0 0 8px;">${fb.body}</p>
        ${fb.fileName ? `<div class="stat-lbl">Хавсралт: ${fb.fileName}</div>` : ""}
        ${fb.filePreview ? `<img src="${fb.filePreview}" class="attach-preview" alt="Хавсралт" />` : ""}
        ${fb.assignedLabel ? `<div class="stat-lbl" style="margin-top:6px;">Хариуцагч: ${fb.assignedLabel}</div>` : ""}
        ${fb.resolutionReason || fb.officialReply ? `<div class="notice ok" style="margin-top:8px;margin-bottom:0;"><strong>Шийдвэрийн тайлбар:</strong> ${fb.resolutionReason || fb.officialReply}</div>` : ""}
        ${renderSteps(fb.status)}
      `;
      container.appendChild(card);
    });
  }

  renderPublicTickets(session);
}

function renderPublicTickets(session) {
  const container = document.getElementById("public-tickets-list");
  const items = loadJSON(KEYS.feedbacks, DEFAULT_FEEDBACKS)
    .map((fb) => ({
      ...fb,
      supportIds: Array.isArray(fb.supportIds) ? fb.supportIds : [],
      opposeIds: Array.isArray(fb.opposeIds) ? fb.opposeIds : []
    }))
    .sort((a, b) => b.supportIds.length - a.supportIds.length);

  container.innerHTML = "";
  if (!items.length) {
    container.innerHTML = `<p class="stat-lbl">Одоогоор нийтэд харагдах санал алга.</p>`;
    return;
  }

  items.forEach((fb) => {
    const st = STATUS_META[fb.status] || STATUS_META.new;
    const supported = fb.supportIds.includes(session.code);
    const opposed = fb.opposeIds.includes(session.code);
    const card = document.createElement("div");
    card.className = `ticket public-ticket ${fb.urgent ? "urgent" : ""}`;
    card.innerHTML = `
      <div class="ticket-top">
        <div><strong>${fb.id}</strong> · <span>${fb.category}</span> ${fb.urgent ? `<span class="badge st-new">Яаралтай</span>` : ""}</div>
        <span class="badge ${st.cls}">${st.label}</span>
      </div>
      <div style="font-weight:700;margin-bottom:4px;">${fb.title}</div>
      <p style="margin:0 0 10px;">${fb.body}</p>
      ${fb.resolutionReason || fb.officialReply ? `<div class="notice ok"><strong>Яагаад шийдэгдсэн/хийгдсэн шалтгаан:</strong> ${fb.resolutionReason || fb.officialReply}</div>` : ""}
      <div class="vote-actions">
        <button type="button" class="btn-vote btn-support ${supported ? "active" : ""}" data-vote="support">
          Дэмжих · ${fb.supportIds.length}
        </button>
        <button type="button" class="btn-vote btn-oppose ${opposed ? "active" : ""}" data-vote="oppose">
          Дэмжихгүй · ${fb.opposeIds.length}
        </button>
      </div>
    `;

    card.querySelectorAll("[data-vote]").forEach((button) => {
      button.addEventListener("click", () => {
        const all = loadJSON(KEYS.feedbacks, DEFAULT_FEEDBACKS);
        const target = all.find((x) => x.id === fb.id);
        if (!target) return;
        target.supportIds = Array.isArray(target.supportIds) ? target.supportIds : [];
        target.opposeIds = Array.isArray(target.opposeIds) ? target.opposeIds : [];
        const vote = button.dataset.vote;

        if (vote === "support") {
          target.opposeIds = target.opposeIds.filter((code) => code !== session.code);
          target.supportIds = target.supportIds.includes(session.code)
            ? target.supportIds.filter((code) => code !== session.code)
            : [...target.supportIds, session.code];
        } else {
          target.supportIds = target.supportIds.filter((code) => code !== session.code);
          target.opposeIds = target.opposeIds.includes(session.code)
            ? target.opposeIds.filter((code) => code !== session.code)
            : [...target.opposeIds, session.code];
        }

        saveJSON(KEYS.feedbacks, all);
        renderPublicTickets(session);
      });
    });

    container.appendChild(card);
  });
}

// --- ADMIN APP ---
["adm-filter-status", "adm-filter-cat", "adm-filter-urgent"].forEach((id) => {
  document.getElementById(id).addEventListener("change", renderAdminApp);
});

document.getElementById("add-roster-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const p = parseStudentCode(document.getElementById("roster-code").value);
  if (!p.ok) return showToast(p.error);
  const name = document.getElementById("roster-name").value.trim();
  if (name.length < 2) return showToast("Нэрээ зөв оруулна уу.");

  const roster = loadJSON(KEYS.roster, DEFAULT_ROSTER);
  if (roster.some((r) => r.code === p.code)) return showToast("Энэ код бүртгэлд аль хэдийн байна.");
  roster.unshift({ code: p.code, name, school: "МХТС" });
  saveJSON(KEYS.roster, roster);
  e.target.reset();
  showToast(`${p.code} код МХТС бүртгэлд нэмэгдлээ.`);
  renderAdminApp();
});

function renderAdminApp() {
  const items = loadJSON(KEYS.feedbacks, DEFAULT_FEEDBACKS);
  document.getElementById("adm-st-all").textContent = String(items.length);
  document.getElementById("adm-st-new").textContent = String(items.filter((x) => x.status === "new").length);
  document.getElementById("adm-st-routed").textContent = String(items.filter((x) => x.status === "routed").length);
  document.getElementById("adm-st-resolved").textContent = String(items.filter((x) => x.status === "resolved").length);

  const fSt = document.getElementById("adm-filter-status").value;
  const fCat = document.getElementById("adm-filter-cat").value;
  const fUrg = document.getElementById("adm-filter-urgent").value;

  const filtered = items.filter(
    (x) =>
      (fSt === "all" || x.status === fSt) &&
      (fCat === "all" || x.category === fCat) &&
      (fUrg !== "urgent" || x.urgent)
  );

  const staffList = Object.values(loadJSON(KEYS.staff, {}));
  const listEl = document.getElementById("admin-tickets-list");
  listEl.innerHTML = "";

  filtered.forEach((fb) => {
    const st = STATUS_META[fb.status] || STATUS_META.new;
    const senderText = fb.anonymous ? "Нэрээ нууцалсан оюутан" : `${fb.studentName} (${fb.studentCode})`;
    const wrap = document.createElement("div");
    wrap.className = `ticket ${fb.urgent ? "urgent" : ""}`;
    wrap.innerHTML = `
      <div class="ticket-top">
        <div><strong>${fb.id}</strong> · ${senderText}</div>
        <span class="badge ${st.cls}">${st.label}</span>
      </div>
      <div style="font-weight:700;">${fb.title}</div>
      <p style="margin:6px 0 10px;">${fb.body}</p>
      <div class="field">
        <label>Хариуцсан алба / Багшийн код</label>
        <input type="text" class="inp-assign-code" value="${fb.assignedCode || ""}" placeholder="Ж-нь: TCH-101 ${staffList.length ? `(${staffList.map((s) => s.code).join(", ")})` : ""}" />
      </div>
      <div class="field">
        <label>Админы заавар / тэмдэглэл</label>
        <input type="text" class="inp-admin-note" value="${fb.adminNote || ""}" placeholder="Шилжүүлэх заавар бичих..." />
      </div>
      <button type="button" class="btn-primary btn-route">Хариуцсан алба/хүн рүү илгээх</button>
      ${fb.officialReply ? `<div class="notice ok" style="margin-top:8px;margin-bottom:0;"><strong>Хариу:</strong> ${fb.officialReply}</div>` : ""}
    `;

    wrap.querySelector(".btn-route").addEventListener("click", () => {
      const code = normalizeCode(wrap.querySelector(".inp-assign-code").value);
      const note = wrap.querySelector(".inp-admin-note").value.trim();
      if (!code) return showToast("Хариуцсан алба/багшийн кодыг оруулна уу.");

      const all = loadJSON(KEYS.feedbacks, DEFAULT_FEEDBACKS);
      const target = all.find((x) => x.id === fb.id);
      if (!target) return;

      const staffAcc = loadJSON(KEYS.staff, {})[code];
      target.assignedCode = code;
      target.assignedLabel = staffAcc ? `${staffAcc.name} (${code})` : code;
      target.adminNote = note;
      target.status = "routed";
      target.history = [...(target.history || []), `${nowTime()} — ${code} рүү шилжүүлэв`];
      saveJSON(KEYS.feedbacks, all);
      showToast(`${fb.id} санал ${code} руу шилжлээ.`);
      renderAdminApp();
    });

    listEl.appendChild(wrap);
  });

  const tbody = document.getElementById("roster-tbody");
  tbody.innerHTML = "";
  loadJSON(KEYS.roster, DEFAULT_ROSTER).forEach((r) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${r.code}</td><td>${r.name}</td><td>${r.school || "МХТС"}</td>`;
    tbody.appendChild(tr);
  });

  const adminList = document.getElementById("admin-account-list");
  adminList.innerHTML = "";
  loadJSON(KEYS.admins, []).forEach((admin) => {
    const row = document.createElement("div");
    row.className = "hint-box";
    row.textContent = admin.name;
    adminList.appendChild(row);
  });
}

// --- STAFF APP ---
function renderStaffApp(session) {
  document.getElementById("staff-current-desc").textContent = `Нэвтэрсэн код: ${session.code} · ${session.name}`;
  const mine = loadJSON(KEYS.feedbacks, DEFAULT_FEEDBACKS).filter(
    (x) => normalizeCode(x.assignedCode) === normalizeCode(session.code)
  );
  const box = document.getElementById("staff-tickets-list");
  box.innerHTML = "";

  if (!mine.length) {
    box.innerHTML = `<p class="stat-lbl">"${session.code}" код дээр шилжүүлсэн санал одоогоор алга.</p>`;
    return;
  }

  mine.forEach((fb) => {
    const st = STATUS_META[fb.status] || STATUS_META.routed;
    const sender = fb.anonymous ? "Нэрээ нууцалсан" : `${fb.studentName} (${fb.studentCode})`;
    const div = document.createElement("div");
    div.className = `ticket ${fb.urgent ? "urgent" : ""}`;
    div.innerHTML = `
      <div class="ticket-top">
        <div><strong>${fb.id}</strong> · Оюутан: ${sender}</div>
        <span class="badge ${st.cls}">${st.label}</span>
      </div>
      <div style="font-weight:700;">${fb.title}</div>
      <p style="margin:6px 0;">${fb.body}</p>
      ${fb.adminNote ? `<div class="hint-box"><strong>Админы заавар:</strong> ${fb.adminNote}</div>` : ""}
      <div class="field">
        <label>Албан ёсны хариу</label>
        <textarea class="inp-staff-reply" placeholder="Оюутанд очих хариуг бичнэ үү...">${fb.officialReply || ""}</textarea>
      </div>
      <div class="field">
        <label>Шийдвэрийн тайлбар / Яагаад шийдэгдсэн</label>
        <textarea class="inp-resolution-reason" placeholder="Нийтэд харагдах шалтгаан, тайлбар бичнэ үү...">${fb.resolutionReason || ""}</textarea>
      </div>
      <button type="button" class="btn-primary btn-resolve">Шийдвэрлэсэн болгох</button>
    `;

    div.querySelector(".btn-resolve").addEventListener("click", () => {
      const reply = div.querySelector(".inp-staff-reply").value.trim();
      const reason = div.querySelector(".inp-resolution-reason").value.trim();
      if (!reply) return showToast("Хариугаа бичнэ үү.");
      if (!reason) return showToast("Шийдвэрийн тайлбараа бичнэ үү.");
      const all = loadJSON(KEYS.feedbacks, DEFAULT_FEEDBACKS);
      const target = all.find((x) => x.id === fb.id);
      if (!target) return;
      target.officialReply = reply;
      target.resolutionReason = reason;
      target.status = "resolved";
      target.history = [...(target.history || []), `${nowTime()} — ${session.code} хариу өгч шийдвэрлэв`];
      saveJSON(KEYS.feedbacks, all);
      showToast(`${fb.id} шийдвэрлэгдлээ.`);
      renderStaffApp(session);
    });

    box.appendChild(div);
  });
}

routeBySession();
