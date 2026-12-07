/* J-재물관리 - Firebase Auth / Firestore 데이터 계층 */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, getRedirectResult, GoogleAuthProvider,
  signInWithPopup, signInWithRedirect, signOut, setPersistence, browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, doc, addDoc, updateDoc, deleteDoc, getDocs, writeBatch,
  onSnapshot, query, orderBy, serverTimestamp, arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* 허용 계정은 평문 대신 SHA-256 해시로만 보관한다(공개 저장소 노출 방지). */
export const ALLOWED_EMAIL_SHA256 = "380e489689d05510d3a373d82c53f7988364f923c9ef83c3a826d51eb0a48194";
export const COLLECTION = "assets";

let currentEmail = "";

export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text == null ? "" : text).trim().toLowerCase());
  if (!(window.crypto && window.crypto.subtle && window.crypto.subtle.digest)) {
    throw new Error("이 브라우저에서는 계정 확인용 해시를 계산할 수 없습니다. HTTPS 주소로 접속하십시오.");
  }
  const buf = await window.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isAllowedEmail(email) {
  const hash = await sha256Hex(email);
  return hash === ALLOWED_EMAIL_SHA256;
}

const firebaseConfig = {
  apiKey: "AIzaSyC-gDbdKa1VeUAwex-Hi422_6QMQZleFAA",
  authDomain: "my-home-st-k-edufine.firebaseapp.com",
  projectId: "my-home-st-k-edufine",
  storageBucket: "my-home-st-k-edufine.firebasestorage.app",
  messagingSenderId: "156895796570",
  appId: "1:156895796570:web:867ab3937bc02364456763"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let redirectChecked = false;

export function initAuth({ onUser, onNotice }) {
  setPersistence(auth, browserLocalPersistence).catch(() => {});

  if (!redirectChecked) {
    redirectChecked = true;
    getRedirectResult(auth)
      .then((res) => {
        if (res && res.user) verifyUser(res.user, onUser, onNotice);
      })
      .catch((err) => onNotice(errorText(err)));
  }

  onAuthStateChanged(auth, (user) => {
    if (!user) { onUser(null); return; }
    verifyUser(user, onUser, onNotice);
  });
}

async function verifyUser(user, onUser, onNotice) {
  const email = (user.email || "").toLowerCase();
  let allowed = false;
  try {
    allowed = await isAllowedEmail(email);
  } catch (err) {
    onNotice(errorText(err));
    return;
  }
  if (!allowed) {
    onNotice("인가되지 않은 계정입니다. (" + (user.email || "이메일 없음") + ")");
    signOut(auth).catch(() => {});
    onUser(null);
    return;
  }
  currentEmail = email;
  onUser(user);
}

export async function signIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    if (err && (err.code === "auth/popup-blocked" || err.code === "auth/operation-not-supported-in-this-environment")) {
      await signInWithRedirect(auth, provider);
      return;
    }
    throw err;
  }
}

export function signOutUser() {
  return signOut(auth);
}

export function watchAssets(onData, onError) {
  const q = query(collection(db, COLLECTION), orderBy("mgmtNo", "asc"));
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    (err) => onError(err)
  );
}

/* Firestore는 undefined 값을 거부하므로 문자열·숫자를 기본값으로 정규화한다. */
export function cleanText(v, fallback) {
  if (v === undefined || v === null) return fallback === undefined ? "" : fallback;
  return String(v);
}

export function cleanNum(v, fallback) {
  if (typeof v === "number") return Number.isFinite(v) ? v : (fallback === undefined ? 0 : fallback);
  const n = Number(String(v == null ? "" : v).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
}

/* 최상위 키 중 undefined / null 을 제거한다(FieldValue·Timestamp 객체는 그대로 둔다). */
export function dropUndefined(obj) {
  const out = {};
  Object.keys(obj).forEach((k) => {
    if (obj[k] !== undefined && obj[k] !== null) out[k] = obj[k];
  });
  return out;
}

export function hasUndefinedDeep(obj) {
  if (obj === undefined) return true;
  if (Array.isArray(obj)) return obj.some(hasUndefinedDeep);
  if (obj && typeof obj === "object") {
    if (typeof obj.toDate === "function" || typeof obj.isEqual === "function") return false;
    return Object.keys(obj).some((k) => hasUndefinedDeep(obj[k]));
  }
  return false;
}

export function cleanHistory(hist, by) {
  const list = Array.isArray(hist) ? hist : [];
  return list
    .filter((h) => h && typeof h === "object")
    .slice(0, 200)
    .map((h) => dropUndefined({
      type: cleanText(h.type, "변동"),
      at: cleanText(h.at),
      from: cleanText(h.from),
      to: cleanText(h.to),
      memo: cleanText(h.memo),
      by: cleanText(h.by, cleanText(by, currentEmail))
    }));
}

/* 저장용 문서 본문: undefined 금지, amount는 항상 수량 × 단가 숫자값 */
export function buildAssetPayload(a, by) {
  const src = a || {};
  const qty = Math.max(1, Math.round(cleanNum(src.qty, 1)));
  const unitPrice = Math.max(0, Math.round(cleanNum(src.unitPrice, 0)));
  return dropUndefined({
    mgmtNo: cleanText(src.mgmtNo),
    acqDate: cleanText(src.acqDate),
    status: cleanText(src.status, "사용중"),
    name: cleanText(src.name),
    spec: cleanText(src.spec),
    category: cleanText(src.category, "기타"),
    location: cleanText(src.location, "기타"),
    qty: qty,
    unit: cleanText(src.unit, "EA"),
    unitPrice: unitPrice,
    amount: qty * unitPrice,
    note: cleanText(src.note),
    disposeDate: cleanText(src.disposeDate),
    disposeReason: cleanText(src.disposeReason),
    updatedAt: serverTimestamp(),
    updatedBy: cleanText(by, currentEmail)
  });
}

export async function saveAsset(a) {
  if (a.id) {
    await updateDoc(doc(db, COLLECTION, a.id), buildAssetPayload(a, a.by));
    return a.id;
  }
  const ev = dropUndefined({
    type: "취득",
    at: new Date().toISOString(),
    from: "",
    to: cleanText(a.status, "사용중"),
    memo: "최초 등록",
    by: cleanText(a.by, currentEmail)
  });
  const ref = await addDoc(collection(db, COLLECTION), {
    ...buildAssetPayload(a, a.by),
    createdAt: serverTimestamp(),
    history: [ev]
  });
  return ref.id;
}

export async function changeStatus(id, from, to, memo, extra, by) {
  const ev = dropUndefined({
    type: "변동",
    at: new Date().toISOString(),
    from: cleanText(from),
    to: cleanText(to),
    memo: cleanText(memo),
    by: cleanText(by, currentEmail)
  });
  await updateDoc(doc(db, COLLECTION, id), dropUndefined({
    status: cleanText(to, "사용중"),
    ...(extra || {}),
    updatedAt: serverTimestamp(),
    updatedBy: cleanText(by, currentEmail),
    history: arrayUnion(ev)
  }));
}

export async function deleteAssets(ids) {
  const refs = ids.map((id) => doc(db, COLLECTION, id));
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

export async function importAssets(rows, mode, by) {
  const col = collection(db, COLLECTION);
  if (mode === "replace") {
    const snap = await getDocs(col);
    const refs = snap.docs.map((d) => d.ref);
    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(db);
      refs.slice(i, i + 400).forEach((r) => batch.delete(r));
      await batch.commit();
    }
  }
  for (let i = 0; i < rows.length; i += 350) {
    const batch = writeBatch(db);
    rows.slice(i, i + 350).forEach((r) => {
      const ref = doc(col);
      const now = new Date().toISOString();
      const hist = cleanHistory(r.history, by);
      batch.set(ref, dropUndefined({
        ...buildAssetPayload({ ...r, id: null }, by),
        createdAt: serverTimestamp(),
        history: hist.length
          ? hist
          : [dropUndefined({ type: "취득", at: now, from: "", to: cleanText(r.status, "사용중"), memo: "JSON 복원", by: cleanText(by, currentEmail) })]
      }));
    });
    await batch.commit();
  }
}

export function errorText(err) {
  const code = (err && err.code) || "";
  const map = {
    "auth/popup-blocked": "로그인 팝업이 차단되었습니다. 팝업을 허용한 뒤 다시 시도하십시오.",
    "auth/popup-closed-by-user": "로그인 창이 닫혔습니다. 다시 시도하십시오.",
    "auth/cancelled-popup-request": "로그인 요청이 취소되었습니다.",
    "auth/unauthorized-domain": "현재 접속 주소가 Firebase 승인 도메인에 없습니다. (Authentication > 설정 > 승인된 도메인)",
    "auth/operation-not-allowed": "Google 로그인이 사용 중지되어 있습니다. (Authentication > 로그인 방법)",
    "auth/configuration-not-found": "Firebase 인증이 아직 설정되지 않았습니다. Firebase 콘솔 > Authentication > 시작하기 후 Google 로그인을 사용 설정하세요.",
    "auth/admin-restricted-operation": "해당 로그인 방식이 관리자에 의해 제한되었습니다.",
    "auth/too-many-requests": "로그인 시도가 너무 많습니다. 잠시 후 다시 시도하세요.",
    "auth/invalid-api-key": "Firebase API 키가 올바르지 않습니다.",
    "auth/network-request-failed": "네트워크 연결을 확인하십시오.",
    "permission-denied": "Firestore 접근 권한이 없습니다. 보안 규칙을 확인하십시오.",
    "not-found": "Firestore 데이터베이스가 없습니다. Firebase 콘솔 > Firestore Database에서 데이터베이스를 만드세요.",
    "unavailable": "Firestore 서버에 연결할 수 없습니다. 잠시 후 다시 시도하십시오.",
    "failed-precondition": "Firestore 색인 또는 설정을 확인하십시오."
  };
  if (map[code]) return map[code];
  if (code) return code + " : " + ((err && err.message) || "");
  return (err && err.message) || String(err);
}
