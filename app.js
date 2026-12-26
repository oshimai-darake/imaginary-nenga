"use strict";
/* イマジナリー年賀 フロントエンド
   - 一般機能は認証なし（登録・ログイン不要）。管理者だけ別クライアント＋sessionStorageでログイン。
   - ユーザー入力は textContent / DOM生成のみで描画する。
   - 内部IDやトークンを console に出さない。 */
const CFG = window.ZETAPPLE_CONFIG;
const appEl = document.getElementById("app");
const tabbarEl = document.getElementById("tabbar");
const toastRoot = document.getElementById("toast-root");
const BUCKET = "mabudachi-nengajo";

const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.publishableKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
let adminSb = null;
function getAdminSb() {
  if (!adminSb) {
    adminSb = window.supabase.createClient(CFG.supabaseUrl, CFG.publishableKey, {
      auth: { storageKey: "imaginary-nengajo-admin-auth", storage: window.sessionStorage, persistSession: true, autoRefreshToken: true },
    });
  }
  return adminSb;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}
function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
function toast(msg) {
  const t = el("div", "toast", msg);
  toastRoot.appendChild(t);
  setTimeout(() => t.remove(), 3600);
}
function loadingView(msg) {
  clear(appEl);
  const box = el("div", "state-box");
  box.appendChild(el("div", "spinner"));
  box.appendChild(el("p", null, msg || "読み込んでるよ…"));
  appEl.appendChild(box);
}
function errorView(msg) {
  clear(appEl);
  const box = el("div", "state-box");
  box.appendChild(el("p", null, msg));
  const a = el("a", "btn", "ポストへ戻る"); a.href = "#/";
  box.appendChild(a);
  appEl.appendChild(box);
}
async function rpc(name, args, client) {
  const { data, error } = await (client || sb).rpc(name, args || {});
  if (error) throw error;
  return data;
}
async function signedUrl(client, path, seconds) {
  const { data, error } = await client.storage.from(BUCKET).createSignedUrl(path, seconds || 3600);
  if (error) throw error;
  return data.signedUrl;
}

/* ---------------- Turnstile（ゼタップルの型） ---------------- */
function renderTurnstile(container, onToken) {
  let widgetId = null, token = "";
  const api = () => window.turnstile;
  function tryRender(tries) {
    if (api() && api().render) {
      try {
        widgetId = api().render(container, {
          sitekey: CFG.turnstileSiteKey,
          callback: (t) => { token = t; if (onToken) onToken(t); },
          "expired-callback": () => { token = ""; },
          "error-callback": () => { token = ""; },
        });
        return;
      } catch { /* fallthrough */ }
    }
    if (tries > 0) setTimeout(() => tryRender(tries - 1), 400);
  }
  tryRender(15);
  return {
    get token() { return token; },
    reset() { token = ""; if (api() && widgetId !== null) { try { api().reset(widgetId); } catch { /* ignore */ } } },
  };
}

function footerLinks(parent) {
  const links = el("div", "footer-links");
  const terms = el("a", null, "利用規約"); terms.href = "#/terms";
  const admin = el("a", null, "運営者ログイン"); admin.href = "#/admin";
  links.appendChild(terms); links.appendChild(admin);
  parent.appendChild(links);
}

/* ---------------- ホーム（ポスト） ---------------- */
function chips() {
  const c = el("div", "chips");
  ["投稿締切 12/30 23:59", "配達 1/1 朝9時", "三が日まで"].forEach((t) => c.appendChild(el("span", "chip", t)));
  return c;
}
async function homeView() {
  loadingView();
  let st = null;
  try { st = await rpc("mabudachi_state"); } catch { /* 状態不明でも静的表示は出す */ }
  clear(appEl);
  appEl.appendChild(chips());
  const pb = el("div", "postbox"); appEl.appendChild(pb);
  const center = el("div", "center");
  if (st && st.closed) {
    center.appendChild(el("h1", null, "ポストは閉じました"));
    center.appendChild(el("p", "lead", "イマジナリー年賀は三が日でおしまい。また来年、マブダチに書こう。"));
    appEl.appendChild(center);
  } else if (st && st.delivered) {
    center.appendChild(el("h1", null, "年賀状が届いてます"));
    center.appendChild(el("p", "lead", "束がポストに入ってるよ。一枚ずつめくってね。サイトで見られるのは三が日までだけど、保存・印刷した年賀状はその後も手元に残るよ。"));
    appEl.appendChild(center);
    const a = el("a", "btn primary", "ポストを開けて年賀状の束をめくる"); a.href = "#/bundle";
    appEl.appendChild(a);
  } else {
    center.appendChild(el("h1", null, "イマジナリー年賀"));
    center.appendChild(el("p", "lead", "みんながマブダチ宛に書いた年賀状が、元旦の朝9時に束でどっさり届くよ。年賀状を書かなくても受け取れるよ。登録もログインもいらないよ。"));
    appEl.appendChild(center);
    const schedule = el("div", "schedule-box");
    schedule.appendChild(el("div", null, "投稿締切：12月30日 23:59"));
    schedule.appendChild(el("div", null, "配達：1月1日 朝9時（全員分が束で届くよ）"));
    schedule.appendChild(el("div", null, "閲覧：三が日まで。保存・印刷した年賀状は、その後も手元に残るよ"));
    appEl.appendChild(schedule);
    if (!st || st.accepting) {
      const a = el("a", "btn primary", "年賀状をつくって投函する"); a.href = "#/make";
      appEl.appendChild(a);
      appEl.appendChild(el("p", "small center", "何枚でも投稿できるよ。もちろん、書かずに受け取るだけでも大丈夫。"));
    } else {
      appEl.appendChild(el("p", "lead center", "投稿の受付は終わりました。元旦の朝9時、ポストを開けてね。"));
    }
  }
  const r = el("a", "btn", "控えコードで確認・取り消し"); r.href = "#/receipt";
  appEl.appendChild(r);
  footerLinks(appEl);
}

/* ---------------- 利用規約 ---------------- */
function termsView() {
  clear(appEl);
  appEl.appendChild(el("h1", null, "利用規約"));
  const box = el("div", "terms");
  const items = [
    "イマジナリー年賀は、画像生成AI利用者限定の年賀状交換サイトです。運営は「おしまいだらけ」です。",
    "アップロードできるのは、自作のAI生成画像のみです。他の人の作品、写真、手描きの画像は投稿できません。",
    "個人情報（本名、住所、電話番号、メールアドレスなど）を年賀状やラジオネームに書かないでください。",
    "投稿した年賀状は、審査を通ったものだけが、2027年1月1日朝9時から1月3日23時59分まで、束として全員に配達されます。",
    "配達された年賀状は、受け取った人が画像を保存してネットプリントに使うことができます。投稿する際は、その利用に同意したものとします。",
    "サイトでの閲覧は三が日までですが、受け取った人が保存・印刷した年賀状は、その後も受信者の手元に残ります。",
    "投稿データと画像は三が日まで保存し、その後、運営者が削除します。",
    "不適切な内容、他者の権利を侵害する内容は、審査で却下したり、配達後に非表示にしたりすることがあります。",
    "控えコードをなくすと、審査状態の確認や取り消しができなくなります。コードはスクリーンショットなどで保存してください。",
  ];
  const ul = el("ul");
  items.forEach((t) => ul.appendChild(el("li", null, t)));
  box.appendChild(ul);
  appEl.appendChild(box);
  const back = el("a", "btn", "ポストへ戻る"); back.href = "#/";
  appEl.appendChild(back);
}

/* ---------------- 控え ---------------- */
const STATUS_LABEL = {
  uploading: "投函の途中", pending: "審査待ち", approved: "承認済み（元旦の束に入ります）",
  rejected: "却下", withdrawn: "取り下げ済み", hidden: "非表示",
};
function receiptView() {
  clear(appEl);
  appEl.appendChild(el("h1", null, "控えコード"));
  appEl.appendChild(el("p", "lead", "投函したときの控えコードで、審査状態の確認と取り消しができるよ。"));
  const f = el("div", "field");
  f.appendChild(el("label", null, "控えコード"));
  const input = el("input", "input");
  input.type = "text"; input.placeholder = "MBD-XXXX-XXXX"; input.autocomplete = "off";
  input.style.textTransform = "uppercase";
  f.appendChild(input);
  appEl.appendChild(f);
  const result = el("div");
  const checkBtn = el("button", "btn primary", "状態を確認する"); checkBtn.type = "button";
  checkBtn.addEventListener("click", async () => {
    const code = input.value.trim().toUpperCase();
    if (!code) { toast("控えコードを入れてね。"); return; }
    checkBtn.disabled = true;
    try {
      const r = await rpc("mabudachi_receipt_status", { p_code: code });
      clear(result);
      if (!r) {
        result.appendChild(el("div", "error-box", "そのコードの年賀状は見つからなかったよ。入力を確かめてね。"));
      } else {
        const box = el("div", "review");
        box.appendChild(el("p", null, "状態：" + (STATUS_LABEL[r.status] || r.status)));
        if (r.radio_name) box.appendChild(el("p", null, "ラジオネーム：" + r.radio_name));
        if (r.status === "rejected" && r.reason) box.appendChild(el("p", null, "理由：" + r.reason));
        result.appendChild(box);
        if (["uploading", "pending", "approved"].includes(r.status)) {
          const w = el("button", "btn", "この年賀状を取り消す"); w.type = "button";
          w.addEventListener("click", async () => {
            if (!window.confirm("本当に取り消す？束には入らなくなるよ。")) return;
            w.disabled = true;
            try {
              await rpc("mabudachi_withdraw", { p_code: code });
              toast("取り消したよ。");
              checkBtn.click();
            } catch { toast("取り消せなかったみたい。"); w.disabled = false; }
          });
          result.appendChild(w);
        }
      }
    } catch { toast("確認できなかったみたい。少し待って試してね。"); }
    checkBtn.disabled = false;
  });
  appEl.appendChild(checkBtn);
  appEl.appendChild(result);
}

/* ---------------- つくる（編集） ---------------- */
const SAFE = { x: 50, y: 50, w: 900, h: 1380 }; // 論理座標 1000x1480、四方約5mm
const LAYOUTS = [
  { name: "全面", r: [0, 0, 1, 1] },
  { name: "下余白", r: [0, 0, 1, 0.68] },
  { name: "上余白", r: [0, 0.32, 1, 0.68] },
  { name: "右余白", r: [0, 0, 0.66, 1] },
  { name: "左余白", r: [0.34, 0, 0.66, 1] },
  { name: "両側余白", r: [0.14, 0, 0.72, 1] },
  { name: "下に小さめ", r: [0.08, 0.51, 0.62, 0.42] },
  { name: "四方余白", r: [0.08, 0.06, 0.84, 0.88] },
];
// レイアウトごとのおすすめ文字配置（初期位置）。自分で動かした文字は上書きしない。
const LAYOUT_TEXT = [
  { to: [30, 40], greet: [30, 1050], epi: [30, 1160], from: [560, 1300] },   // 全面
  { to: [30, 980], greet: [30, 1020], epi: [30, 1130], from: [560, 1300] }, // 下余白
  { greet: [30, 40], to: [30, 180], epi: [30, 270], from: [560, 1300] },    // 上余白
  { to: [30, 40], greet: [30, 1050], epi: [30, 1160], from: [620, 1300] },  // 右余白
  { to: [30, 40], greet: [30, 1050], epi: [30, 1160], from: [560, 1300] },  // 左余白
  { to: [30, 40], greet: [30, 1050], epi: [30, 1160], from: [560, 1300] },  // 両側余白
  { greet: [30, 40], to: [30, 180], epi: [30, 270], from: [640, 1200] },    // 下に小さめ
  { to: [30, 15], greet: [30, 1050], epi: [30, 1160], from: [560, 1305] },  // 四方余白
];
const FONTS = {
  mincho: { name: "明朝", family: "Shippori Mincho", weight: 700, google: "Shippori+Mincho:wght@700" },
  maru: { name: "丸ゴシック", family: "Zen Maru Gothic", weight: 700, google: "Zen+Maru+Gothic:wght@700" },
  hand: { name: "手書き", family: "Klee One", weight: 600, google: "Klee+One:wght@600" },
  gothic: { name: "ゴシック", family: "Zen Kaku Gothic New", weight: 700, google: "Zen+Kaku+Gothic+New:wght@700" },
};
const COLORS = ["#3b2d28", "#8f2d26", "#b7372f", "#d97706", "#2e6b4f", "#2456a6", "#6d4c9f", "#c24b78", "#ffffff"];
const EL_NAMES = { art: "イラスト", to: "宛名", greet: "賀正のことば", epi: "マブダチメモリー", from: "ラジオネーム" };
const EL_BASE = { to: 34, greet: 74, epi: 38, from: 32 };
function defaultEditor() {
  return {
    layout: 1, sel: "greet", img: null, imgUrl: "", cropConfirmed: false, moved: {},
    art: { x: 0, y: 0, s: 1 },
    to: { x: 30, y: 980, s: 1, font: "gothic", color: "#8a6d4f", vertical: false },
    greet: { x: 30, y: 1020, s: 1, font: "mincho", color: "#8f2d26", vertical: false },
    epi: { x: 30, y: 1130, s: 1, font: "hand", color: "#3b2d28", vertical: false },
    from: { x: 560, y: 1300, s: 1, font: "gothic", color: "#8a6d4f", vertical: false },
    greetText: "謹賀新年", epiText: "", name: "", declared: false,
  };
}
let E = defaultEditor();
const loadedFonts = new Set();
function loadFont(key) {
  const f = FONTS[key];
  if (!loadedFonts.has(key)) {
    loadedFonts.add(key);
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=" + f.google + "&display=swap";
    document.head.appendChild(link);
  }
  return document.fonts.load(f.weight + ' 40px "' + f.family + '"', "謹賀新年マブダチへあいうえお");
}
function fontCss(key) { return '"' + FONTS[key].family + '",sans-serif'; }

function makeView() {
  clear(appEl);
  appEl.appendChild(el("h1", null, "年賀状をつくる"));
  appEl.appendChild(el("p", "lead", "相手はマブダチ。存在しない思い出も、今年の約束も、自由に書いてね。"));
  appEl.appendChild(el("div", "warn-box", "更新しないでね！下書きが消えちゃうよ！"));
  window.onbeforeunload = () => (E.img || E.name || E.epiText ? "" : undefined);

  const upField = el("div", "field");
  upField.appendChild(el("label", null, "イラスト"));
  const upload = el("label", "upload");
  upload.htmlFor = "illustration-file";
  upload.appendChild(el("b", null, E.img ? "イラストを選び直す" : "イラストをアップロード"));
  upload.appendChild(el("p", "note", "自作のAI生成画像のみアップロードしてください"));
  upload.appendChild(el("p", "small", "タップしてアルバムやファイルから画像を選ぶ"));
  const file = el("input", "file-input");
  file.type = "file"; file.id = "illustration-file";
  file.accept = "image/*,.heic,.heif";
  file.addEventListener("change", async () => {
    const f = file.files && file.files[0];
    if (!f) return;
    try {
      const bmp = await createImageBitmap(f);
      if (E.imgUrl) URL.revokeObjectURL(E.imgUrl);
      E.img = bmp; E.imgUrl = URL.createObjectURL(f);
      E.art = { x: 0, y: 0, s: 1 }; E.sel = "art"; E.cropConfirmed = false;
      makeView();
    } catch { toast("その画像は読み込めなかったみたい。PNGやJPEGで試してね。"); }
  });
  upField.appendChild(upload); upField.appendChild(file);
  appEl.appendChild(upField);

  // ハガキプレビュー
  const card = el("div", "card");
  const safe = el("div", "safe");
  const artwrap = el("div", "artwrap");
  const lr = LAYOUTS[E.layout].r;
  artwrap.style.left = lr[0] * 100 + "%"; artwrap.style.top = lr[1] * 100 + "%";
  artwrap.style.width = lr[2] * 100 + "%"; artwrap.style.height = lr[3] * 100 + "%";
  const editingCrop = !!E.img && !E.cropConfirmed;
  artwrap.classList.toggle("editing", editingCrop);
  safe.classList.toggle("editing", editingCrop);
  if (E.img) {
    const full = el("img", "art-full"); full.src = E.imgUrl; full.alt = "";
    artwrap.appendChild(full);
    const clip = el("div", "art-clip");
    const img = el("img", "art-img"); img.src = E.imgUrl; img.alt = "";
    clip.appendChild(img);
    artwrap.appendChild(clip);
  } else {
    artwrap.appendChild(el("div", "artplaceholder", "イラスト"));
  }
  safe.appendChild(artwrap);
  const texts = { to: "マブダチへ", greet: E.greetText, epi: E.epiText, from: "ラジオネーム：" + E.name };
  Object.keys(texts).forEach((k) => {
    const n = el("div", "el " + k, texts[k]);
    n.dataset.el = k;
    safe.appendChild(n);
  });
  card.appendChild(safe);
  appEl.appendChild(card);
  appEl.appendChild(el("p", "small center", "文字もイラストも指で動かして、2本指で拡大縮小。赤い破線はネプリで切れないための目安で、保存画像には入らないよ。"));
  if (E.img) {
    appEl.appendChild(el("p", "small center", E.cropConfirmed
      ? "切り抜きは確定済みだよ。やり直すと、イラスト全体がまた見えるようになるよ。"
      : "薄く見えている部分も含めて、イラスト全体を表示してるよ。枠の中に入れたい場所へ動かしてね。確定するまで切り抜かれないよ。"));
    const cropBtn = el("button", E.cropConfirmed ? "btn" : "btn primary",
      E.cropConfirmed ? "切り抜きをやり直す（全体を表示）" : "この位置で切り抜きを確定する");
    cropBtn.type = "button";
    cropBtn.addEventListener("click", () => { E.cropConfirmed = !E.cropConfirmed; E.sel = "art"; makeView(); });
    appEl.appendChild(cropBtn);
  }

  const warn = el("div");
  appEl.appendChild(warn);

  const tool = el("div", "tool");
  const selName = el("span");
  const smaller = el("button", null, "− 小さく"); smaller.type = "button";
  const bigger = el("button", null, "＋ 大きく"); bigger.type = "button";
  const reset = el("button", null, "位置リセット"); reset.type = "button";
  tool.appendChild(selName); tool.appendChild(smaller); tool.appendChild(bigger); tool.appendChild(reset);
  appEl.appendChild(tool);

  const layoutLabel = el("div", "field"); layoutLabel.appendChild(el("label", null, "画像切り抜き（8種）"));
  const layouts = el("div", "layouts");
  LAYOUTS.forEach((l, i) => {
    const b = el("button", E.layout === i ? "on" : null); b.type = "button";
    const mini = el("span", "mini");
    const inner = el("i");
    inner.style.left = l.r[0] * 100 + "%"; inner.style.top = l.r[1] * 100 + "%";
    inner.style.width = l.r[2] * 100 + "%"; inner.style.height = l.r[3] * 100 + "%";
    mini.appendChild(inner);
    b.appendChild(mini); b.appendChild(document.createTextNode(l.name));
    b.title = l.name;
    b.addEventListener("click", () => {
      E.layout = i; E.cropConfirmed = false;
      const rec = LAYOUT_TEXT[i];
      ["to", "greet", "epi", "from"].forEach((k) => {
        if (!E.moved[k] && rec[k]) { E[k].x = rec[k][0]; E[k].y = rec[k][1]; }
      });
      makeView();
    });
    layouts.appendChild(b);
  });
  layoutLabel.appendChild(layouts);
  appEl.appendChild(layoutLabel);

  // フォントと色（文字要素のみ）
  const dirField = el("div", "field"); dirField.appendChild(el("label", null, "文字の向き"));
  const dirBtn = el("button", "btn", "選択中の文字を縦書きにする"); dirBtn.type = "button"; dirBtn.id = "dir-btn";
  dirBtn.addEventListener("click", () => {
    if (E.sel === "art") { toast("先に文字を選んでね。"); return; }
    E[E.sel].vertical = !E[E.sel].vertical;
    E.moved[E.sel] = true;
    applyEditor();
  });
  dirField.appendChild(dirBtn);
  const dirAllBtn = el("button", "btn", "全部の文字をまとめて縦書き・横書き切替"); dirAllBtn.type = "button";
  dirAllBtn.addEventListener("click", () => {
    const toVertical = !["to", "greet", "epi", "from"].every((k) => E[k].vertical);
    ["to", "greet", "epi", "from"].forEach((k) => { E[k].vertical = toVertical; E.moved[k] = true; });
    toast(toVertical ? "全部の文字を縦書きにしたよ。" : "全部の文字を横書きにしたよ。");
    applyEditor();
  });
  dirField.appendChild(dirAllBtn);
  appEl.appendChild(dirField);

  const fontField = el("div", "field"); fontField.appendChild(el("label", null, "フォント"));
  const fonts = el("div", "fonts");
  Object.entries(FONTS).forEach(([k, f]) => {
    const b = el("button", null, f.name); b.type = "button"; b.dataset.font = k;
    b.style.fontFamily = fontCss(k);
    b.addEventListener("click", () => {
      if (E.sel === "art") { toast("先に文字を選んでね。"); return; }
      E[E.sel].font = k; loadFont(k).then(applyEditor); applyEditor();
    });
    fonts.appendChild(b);
  });
  fontField.appendChild(fonts);
  appEl.appendChild(fontField);

  const colorField = el("div", "field"); colorField.appendChild(el("label", null, "文字の色"));
  const colors = el("div", "colors");
  COLORS.forEach((c) => {
    const b = el("button"); b.type = "button"; b.dataset.color = c;
    b.style.background = c; b.setAttribute("aria-label", c);
    b.addEventListener("click", () => {
      if (E.sel === "art") { toast("先に文字を選んでね。"); return; }
      E[E.sel].color = c; applyEditor();
    });
    colors.appendChild(b);
  });
  const picker = el("label", "picker");
  const free = el("input"); free.type = "color"; free.id = "free-color"; free.value = "#8f2d26";
  picker.appendChild(free); picker.appendChild(document.createTextNode("自由な色"));
  free.addEventListener("input", () => {
    if (E.sel === "art") return;
    E[E.sel].color = free.value; applyEditor(false);
  });
  colors.appendChild(picker);
  colorField.appendChild(colors);
  appEl.appendChild(colorField);

  // 入力欄
  function textField(label, value, max, onInput, area) {
    const f = el("div", "field");
    f.appendChild(el("label", null, label));
    const input = el(area ? "textarea" : "input", "input");
    if (!area) input.type = "text";
    input.maxLength = max; input.value = value;
    const count = el("div", "count", value.length + "/" + max);
    input.addEventListener("input", () => { count.textContent = input.value.length + "/" + max; onInput(input.value); });
    f.appendChild(input); f.appendChild(count);
    appEl.appendChild(f);
    return input;
  }
  textField("賀正のことば", E.greetText, 20, (v) => { E.greetText = v; syncText("greet", v); });
  textField("マブダチメモリー（任意）", E.epiText, 200, (v) => { E.epiText = v; syncText("epi", v); }, true);
  textField("ラジオネーム", E.name, 20, (v) => { E.name = v; syncText("from", "ラジオネーム：" + v); });

  const check = el("label", "check");
  const cb = el("input"); cb.type = "checkbox"; cb.checked = E.declared;
  cb.addEventListener("change", () => { E.declared = cb.checked; });
  check.appendChild(cb);
  check.appendChild(document.createTextNode("アップロードする画像は、自作のAI生成画像です"));
  appEl.appendChild(check);

  const submit = el("button", "btn primary", "完成を確認する"); submit.type = "button";
  submit.addEventListener("click", () => {
    if (!validateEditor()) return;
    confirmView();
  });
  appEl.appendChild(submit);
  appEl.appendChild(el("p", "small center", "審査を通った年賀状が、元旦の束に入ります。"));

  function syncText(k, v) {
    const n = safe.querySelector('[data-el="' + k + '"]');
    if (n) n.textContent = v;
    checkWarnings();
  }
  function checkWarnings() {
    const msgs = editorWarnings(card, safe);
    clear(warn);
    if (msgs.length) {
      const box = el("div", "warn-box");
      msgs.forEach((m) => box.appendChild(el("div", null, m)));
      warn.appendChild(box);
    }
    return msgs;
  }
  window.__editorWarn = checkWarnings;

  smaller.addEventListener("click", () => { E[E.sel].s = Math.max(0.4, E[E.sel].s - 0.1); if (E.sel !== "art") E.moved[E.sel] = true; applyEditor(); });
  bigger.addEventListener("click", () => { E[E.sel].s = Math.min(2.4, E[E.sel].s + 0.1); if (E.sel !== "art") E.moved[E.sel] = true; applyEditor(); });
  reset.addEventListener("click", () => {
    const keep = { layout: E.layout, img: E.img, imgUrl: E.imgUrl, greetText: E.greetText, epiText: E.epiText, name: E.name, declared: E.declared };
    E = Object.assign(defaultEditor(), keep);
    makeView();
  });

  function applyEditor(syncPicker) {
    const w = card.clientWidth || 330;
    card.style.setProperty("--u", w / 1000 + "px");
    if (E.img) {
      const fw = artwrap.clientWidth || lr[2] * SAFE.w / 1000 * w;
      const fh = artwrap.clientHeight || lr[3] * SAFE.h / 1000 * w;
      const cover = Math.max(fw / E.img.width, fh / E.img.height) * E.art.s;
      const dw = E.img.width * cover, dh = E.img.height * cover;
      artwrap.querySelectorAll(".art-full,.art-img").forEach((img) => {
        img.style.width = dw + "px"; img.style.height = dh + "px";
        img.style.left = (fw - dw) / 2 + E.art.x * w / 1000 + "px";
        img.style.top = (fh - dh) / 2 + E.art.y * w / 1000 + "px";
      });
    }
    artwrap.style.outline = (E.sel === "art" || (E.img && !E.cropConfirmed)) ? "2px dashed #b7372f" : "none";
    ["to", "greet", "epi", "from"].forEach((k) => {
      const n = safe.querySelector('[data-el="' + k + '"]');
      if (!n) return;
      n.style.left = (SAFE.x + E[k].x) / 10 + "%";
      n.style.top = (SAFE.y + E[k].y) / 14.8 + "%";
      n.style.fontSize = "calc(" + EL_BASE[k] * E[k].s + " * var(--u))";
      n.style.fontFamily = fontCss(E[k].font);
      n.style.color = E[k].color;
      n.style.writingMode = E[k].vertical ? "vertical-rl" : "horizontal-tb";
      n.style.textOrientation = E[k].vertical ? "upright" : "mixed";
      n.style.whiteSpace = E[k].vertical ? "normal" : "nowrap";
      n.style.maxHeight = E[k].vertical ? "72%" : "none";
      n.classList.toggle("sel", E.sel === k);
    });
    selName.textContent = "選択中：" + EL_NAMES[E.sel];
    const db = document.getElementById("dir-btn");
    if (db) db.textContent = E.sel === "art" ? "文字を選ぶと縦書きにできるよ"
      : "「" + EL_NAMES[E.sel] + "」を" + (E[E.sel].vertical ? "横書き" : "縦書き") + "にする";
    document.querySelectorAll("[data-font]").forEach((b) => b.classList.toggle("on", E.sel !== "art" && E[E.sel].font === b.dataset.font));
    document.querySelectorAll("[data-color]").forEach((b) => b.classList.toggle("on", E.sel !== "art" && E[E.sel].color === b.dataset.color));
    if (syncPicker !== false && E.sel !== "art") free.value = E[E.sel].color;
    checkWarnings();
    if (window.__updateFloatingPreview) requestAnimationFrame(window.__updateFloatingPreview);
  }
  window.__applyEditor = applyEditor;

  function attach(node, key) {
    const pts = new Map(); let start = null;
    node.addEventListener("pointerdown", (e) => {
      E.sel = key; applyEditor();
      node.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      start = { x: E[key].x, y: E[key].y, s: E[key].s, px: e.clientX, py: e.clientY, d: pts.size === 2 ? dist(pts) : 0 };
      e.preventDefault();
    });
    node.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId) || !start) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const scale = 1000 / (card.clientWidth || 330);
      if (pts.size === 1) {
        E[key].x = start.x + (e.clientX - start.px) * scale;
        E[key].y = start.y + (e.clientY - start.py) * scale;
        if (key !== "art") E.moved[key] = true;
      } else if (pts.size === 2 && start.d) {
        E[key].s = Math.max(0.4, Math.min(2.4, start.s * dist(pts) / start.d));
      }
      applyEditor();
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (!pts.size) start = null;
      else { const p = [...pts.values()][0]; start = { x: E[key].x, y: E[key].y, s: E[key].s, px: p.x, py: p.y, d: 0 }; }
    };
    node.addEventListener("pointerup", end);
    node.addEventListener("pointercancel", end);
  }
  function dist(p) { const v = [...p.values()]; return Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); }
  attach(artwrap, "art");
  safe.querySelectorAll(".el").forEach((n) => attach(n, n.dataset.el));
  setupFloatingPreview(card);
  Object.values(E).forEach((v) => { if (v && v.font) loadFont(v.font); });
  requestAnimationFrame(() => applyEditor());
}

let floatingPreview = null;
function setupFloatingPreview(card) {
  if (floatingPreview) floatingPreview.remove();
  const box = el("div", "floating-preview");
  box.appendChild(el("div", "floating-label", "仕上がり"));
  const holder = el("div", "floating-holder");
  box.appendChild(holder);
  box.addEventListener("click", () => card.scrollIntoView({ behavior: "smooth", block: "center" }));
  document.body.appendChild(box);
  floatingPreview = box;
  const update = () => {
    const clone = card.cloneNode(true);
    clone.removeAttribute("id");
    clone.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
    clone.style.width = "104px"; clone.style.margin = "0";
    clone.style.setProperty("--u", 104 / 1000 + "px");
    clear(holder); holder.appendChild(clone);
  };
  window.__updateFloatingPreview = update;
  update();
  const io = new IntersectionObserver((entries) => {
    box.classList.toggle("show", !entries[0].isIntersecting && entries[0].boundingClientRect.top < 0);
  }, { threshold: 0.05 });
  io.observe(card);
  window.__floatingObserver = io;
}
function editorWarnings(card, safe) {
  const msgs = [];
  if (!card || !safe || !card.clientWidth) return msgs;
  const sr = safe.getBoundingClientRect();
  safe.querySelectorAll(".el").forEach((n) => {
    const r = n.getBoundingClientRect();
    if (r.left < sr.left - 1 || r.top < sr.top - 1 || r.right > sr.right + 1 || r.bottom > sr.bottom + 1) {
      msgs.push("「" + EL_NAMES[n.dataset.el] + "」が安全余白の外に出てるよ。ネプリで切れるかもしれないから、内側へ戻してね。");
    }
  });
  return msgs;
}

/* ---------------- 画像生成と投函 ---------------- */
function wrapText(ctx, text, maxWidth) {
  const lines = [];
  String(text || "").split("\n").forEach((para) => {
    if (!para) { lines.push(""); return; }
    let line = "";
    for (const ch of para) {
      if (ctx.measureText(line + ch).width > maxWidth && line) { lines.push(line); line = ch; }
      else line += ch;
    }
    lines.push(line);
  });
  return lines;
}
async function renderCard(outW) {
  const k = outW / 1000, outH = Math.round(1480 * k);
  const canvas = document.createElement("canvas");
  canvas.width = outW; canvas.height = outH;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(0, 0, outW, outH);
  ctx.save();
  ctx.beginPath();
  ctx.rect(SAFE.x * k, SAFE.y * k, SAFE.w * k, SAFE.h * k);
  ctx.clip();
  // イラスト（切り抜き範囲にcoverで配置）
  const lr = LAYOUTS[E.layout].r;
  const ax = (SAFE.x + lr[0] * SAFE.w) * k, ay = (SAFE.y + lr[1] * SAFE.h) * k;
  const aw = lr[2] * SAFE.w * k, ah = lr[3] * SAFE.h * k;
  if (E.img) {
    ctx.save();
    ctx.beginPath(); ctx.rect(ax, ay, aw, ah); ctx.clip();
    const cover = Math.max(aw / E.img.width, ah / E.img.height) * E.art.s;
    const dw = E.img.width * cover, dh = E.img.height * cover;
    ctx.drawImage(E.img, ax + (aw - dw) / 2 + E.art.x * k, ay + (ah - dh) / 2 + E.art.y * k, dw, dh);
    ctx.restore();
  }
  const texts = { to: "マブダチへ", greet: E.greetText, epi: E.epiText, from: "ラジオネーム：" + E.name };
  for (const key of ["to", "greet", "epi", "from"]) {
    const t = texts[key];
    if (!t) continue;
    const st = E[key], f = FONTS[st.font];
    const size = EL_BASE[key] * st.s * k;
    ctx.font = f.weight + " " + size + 'px "' + f.family + '",sans-serif';
    ctx.fillStyle = st.color;
    ctx.textBaseline = "top";
    const x = (SAFE.x + st.x) * k, y = (SAFE.y + st.y) * k;
    if (st.vertical) {
      // 縦書き：上から下へ、改行・折り返しは左の列へ
      const maxChars = key === "epi" ? Math.max(4, Math.floor(900 * st.s / EL_BASE[key])) : Infinity;
      let col = 0;
      String(t).split("\n").forEach((para) => {
        const chars = Array.from(para);
        for (let i = 0; i < chars.length; i += maxChars) {
          chars.slice(i, i + maxChars).forEach((ch, j) => {
            ctx.fillText(ch, x - col * size * 1.5, y + j * size * 1.15);
          });
          col++;
        }
        if (!chars.length) col++;
      });
    } else if (key === "epi") {
      wrapText(ctx, t, 760 * st.s * k).forEach((line, i) => ctx.fillText(line, x, y + i * size * 1.5));
    } else {
      ctx.fillText(t, x, y);
    }
  }
  ctx.restore();
  return canvas;
}
function canvasBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}
function validateEditor() {
  if (!E.img) { toast("先にイラストを選んでね。"); return false; }
  if (!E.cropConfirmed) { toast("先に「この位置で切り抜きを確定する」を押してね。"); return false; }
  if (!E.name.trim()) { toast("ラジオネームを入れてね。"); return false; }
  if (!E.declared) { toast("自作のAI生成画像のチェックを入れてね。"); return false; }
  const msgs = window.__editorWarn ? window.__editorWarn() : [];
  if (msgs.length) { toast("安全余白の外に出てる文字があるよ。直してから投函してね。"); return false; }
  return true;
}
/* ---------------- 完成確認（投稿前） ---------------- */
async function confirmView() {
  window.onbeforeunload = null;
  if (floatingPreview) { floatingPreview.remove(); floatingPreview = null; }
  loadingView("完成イメージを作ってるよ…");
  try {
    await Promise.all(["to", "greet", "epi", "from"].map((k) => loadFont(E[k].font)));
    await document.fonts.ready;
    const canvas = await renderCard(600);
    const url = canvas.toDataURL("image/jpeg", 0.9);
    clear(appEl);
    appEl.appendChild(el("h1", null, "完成確認"));
    appEl.appendChild(el("p", "lead", "この年賀状が、審査を通ったら元旦の束に入るよ。保存・印刷される大きさでも、文字が切れていないか確かめてね。"));
    const img = el("img", "confirm-img"); img.src = url; img.alt = "完成した年賀状のプレビュー";
    appEl.appendChild(img);
    const summary = el("div", "schedule-box");
    summary.appendChild(el("div", null, "ラジオネーム：" + E.name.trim()));
    summary.appendChild(el("div", null, "賀正のことば：" + (E.greetText || "（なし）")));
    if (E.epiText) summary.appendChild(el("div", null, "マブダチメモリー：" + E.epiText));
    appEl.appendChild(summary);
    const warn = el("div"); appEl.appendChild(warn);
    const go = el("button", "btn primary", "この内容でポストに投函する"); go.type = "button";
    go.addEventListener("click", () => submitCard(go, warn));
    appEl.appendChild(go);
    const back = el("button", "btn", "戻って直す"); back.type = "button";
    back.addEventListener("click", () => makeView());
    appEl.appendChild(back);
    window.scrollTo(0, 0);
  } catch {
    errorView("完成イメージを作れなかったみたい。戻って、もう一度試してね。");
  }
}
async function submitCard(btn, warn) {
  if (!validateEditor()) return;
  btn.disabled = true; btn.textContent = "投函してるよ…";
  let receipt = null;
  try {
    await Promise.all(["to", "greet", "epi", "from"].map((k2) => loadFont(E[k2].font)));
    await document.fonts.ready;
    const displayCanvas = await renderCard(600);
    const printCanvas = await renderCard(1181);
    let displayBlob = await canvasBlob(displayCanvas, "image/webp", 0.82);
    if (!displayBlob || displayBlob.type !== "image/webp") {
      // SafariなどWebPで書き出せない環境ではJPEGで代用する
      displayBlob = await canvasBlob(displayCanvas, "image/jpeg", 0.85);
    }
    if (!displayBlob || displayBlob.size > 2097152) throw new Error("display image failed");
    let printBlob = await canvasBlob(printCanvas, "image/jpeg", 0.9);
    if (printBlob && printBlob.size > 1900000) printBlob = await canvasBlob(printCanvas, "image/jpeg", 0.78);
    if (!printBlob || printBlob.size > 2097152) throw new Error("print too large");

    receipt = await rpc("mabudachi_reserve");
    const id = receipt.id;
    const up1 = await sb.storage.from(BUCKET).upload(id + "/display.webp", displayBlob, { contentType: displayBlob.type, upsert: false });
    if (up1.error) throw up1.error;
    const up2 = await sb.storage.from(BUCKET).upload(id + "/print.jpg", printBlob, { contentType: "image/jpeg", upsert: false });
    if (up2.error) throw up2.error;
    await rpc("mabudachi_submit", {
      p_id: id,
      p_radio_name: E.name.trim(),
      p_greeting: E.greetText,
      p_memory: E.epiText,
      p_layout: {
        layout: E.layout, art: E.art,
        to: E.to, greet: E.greet, epi: E.epi, from: E.from,
      },
      p_declared_ai: true,
    });
    doneView(receipt.receipt_code);
  } catch (e) {
    btn.disabled = false; btn.textContent = "この内容でポストに投函する";
    if (receipt && receipt.receipt_code) {
      clear(warn);
      const box = el("div", "error-box",
        "投函の途中で止まってしまったみたい。控えコードは「" + receipt.receipt_code + "」。スクショして、少し待ってからもう一度試してね。");
      warn.appendChild(box);
    } else {
      toast("投函できなかったみたい。受付中か、通信を確かめてね。");
    }
  }
}
function doneView(code) {
  clear(appEl);
  appEl.appendChild(el("div", "postbox"));
  const center = el("div", "center");
  center.appendChild(el("h1", null, "投函しました"));
  center.appendChild(el("p", "lead", "審査が終わったら、元旦の朝9時にみんなの束へ配達されます。"));
  appEl.appendChild(center);
  appEl.appendChild(el("p", "lead center", "控えコード（この画面で1回だけ表示）"));
  appEl.appendChild(el("div", "receipt-code", code));
  const copyBtn = el("button", "btn primary", "ワンタップで控えコードをコピー"); copyBtn.type = "button";
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = el("textarea"); ta.value = code; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch { /* コピーできない環境ではスクショ案内に任せる */ }
      ta.remove();
    }
    copyBtn.textContent = "コピーしたよ";
    toast("控えコードをコピーしたよ。メモなどに貼って保存してね。");
  });
  appEl.appendChild(copyBtn);
  appEl.appendChild(el("p", "lead center", "コピーかスクリーンショットで保存してね。審査状態の確認と取り消しに使うよ。"));
  const again = el("button", "btn primary", "もう一枚つくる"); again.type = "button";
  again.addEventListener("click", () => {
    const keepImg = null;
    E = defaultEditor();
    location.hash = "#/make";
    makeView();
  });
  appEl.appendChild(again);
  const home = el("a", "btn", "ポストへ戻る"); home.href = "#/";
  appEl.appendChild(home);
}

/* ---------------- 束をめくる ---------------- */
const BUNDLE_KEY = "imaginary-nengajo-bundle";
function shuffled(ids) {
  const a = ids.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
async function bundleView() {
  loadingView("ポストを開けてるよ…");
  let cards;
  try {
    cards = (await rpc("mabudachi_bundle")) || [];
  } catch {
    errorView("まだ配達されてないみたい。元旦の朝9時にポストを開けてね。");
    return;
  }
  if (!cards.length) {
    errorView("束はまだ空っぽみたい。");
    return;
  }
  const byId = new Map(cards.map((c) => [c.id, c]));
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(BUNDLE_KEY) || "null"); } catch { saved = null; }
  let order, idx;
  if (saved && Array.isArray(saved.ids) && saved.ids.length === cards.length && saved.ids.every((id) => byId.has(id))) {
    order = saved.ids; idx = Math.min(Math.max(saved.idx || 0, 0), order.length - 1);
  } else {
    order = shuffled(cards.map((c) => c.id)); idx = 0;
  }
  const savePos = () => { try { localStorage.setItem(BUNDLE_KEY, JSON.stringify({ ids: order, idx })); } catch { /* ignore */ } };
  savePos();

  clear(appEl);
  appEl.appendChild(el("h1", null, "束が届きました"));
  appEl.appendChild(el("p", "lead", "一枚ずつめくってね。順番は人ごとにシャッフルされてるよ。三が日まで見られるよ。"));
  const stack = el("div", "stack");
  const img = el("img", "bundle-card"); img.alt = "届いた年賀状";
  stack.appendChild(img);
  appEl.appendChild(stack);
  const meta = el("p", "small center");
  appEl.appendChild(meta);
  const next = el("button", "btn primary", "次の年賀状をめくる"); next.type = "button";
  const prev = el("button", "btn", "前の年賀状へ戻る"); prev.type = "button";
  const saveBtn = el("button", "btn", "この年賀状を保存してネプリする"); saveBtn.type = "button";
  const reportBtn = el("button", "btn", "この年賀状を通報する"); reportBtn.type = "button";
  appEl.appendChild(next); appEl.appendChild(prev); appEl.appendChild(saveBtn); appEl.appendChild(reportBtn);
  appEl.appendChild(el("p", "small center", "保存した画像は、自分でネットプリントに登録して印刷できるよ。このサイトがネットプリントへ登録するわけではないよ。"));
  const reportBox = el("div");
  appEl.appendChild(reportBox);

  async function show() {
    const card = byId.get(order[idx]);
    meta.textContent = (idx + 1) + "枚目 / 全" + order.length + "枚　ラジオネーム：" + (card.radio_name || "");
    prev.disabled = idx === 0;
    next.textContent = idx === order.length - 1 ? "最初からめくり直す" : "次の年賀状をめくる";
    clear(reportBox);
    img.removeAttribute("src");
    try {
      img.src = await signedUrl(sb, card.display_path, 3600);
    } catch { toast("画像を読み込めなかったみたい。"); }
    savePos();
  }
  next.addEventListener("click", () => { idx = idx === order.length - 1 ? 0 : idx + 1; show(); });
  prev.addEventListener("click", () => { if (idx > 0) { idx--; show(); } });
  saveBtn.addEventListener("click", async () => {
    const card = byId.get(order[idx]);
    saveBtn.disabled = true;
    try {
      const path = await rpc("mabudachi_print_path", { p_id: card.id });
      const url = await signedUrl(sb, path, 600);
      const res = await fetch(url);
      if (!res.ok) throw new Error("fetch failed");
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "imaginary-nengajo-" + (idx + 1) + ".jpg";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast("保存したよ。ネットプリントに登録して印刷してね。");
    } catch { toast("保存できなかったみたい。少し待って試してね。"); }
    saveBtn.disabled = false;
  });
  reportBtn.addEventListener("click", () => {
    clear(reportBox);
    const card = byId.get(order[idx]);
    const f = el("div", "field");
    f.appendChild(el("label", null, "通報の理由"));
    const sel = el("select", "input");
    ["不適切な内容", "自作のAI生成画像ではない", "個人情報が含まれている", "その他"].forEach((r) => {
      const o = el("option", null, r); o.value = r; sel.appendChild(o);
    });
    f.appendChild(sel);
    const detail = el("textarea", "input"); detail.maxLength = 500; detail.placeholder = "詳しく書く（任意）";
    f.appendChild(detail);
    const send = el("button", "btn primary", "通報する"); send.type = "button";
    send.addEventListener("click", async () => {
      send.disabled = true;
      try {
        await rpc("mabudachi_report", { p_id: card.id, p_reason: sel.value, p_detail: detail.value });
        clear(reportBox);
        toast("通報を受け付けたよ。ありがとう。");
      } catch { toast("通報できなかったみたい。"); send.disabled = false; }
    });
    reportBox.appendChild(f); reportBox.appendChild(send);
  });
  show();
}

/* ---------------- 審査（運営者専用） ---------------- */
async function adminView() {
  const client = getAdminSb();
  const { data } = await client.auth.getSession();
  const user = data && data.session ? data.session.user : null;
  if (!user || user.is_anonymous) { adminLoginView(client); return; }
  let stats;
  try {
    stats = await rpc("mabudachi_admin_stats", {}, client);
  } catch {
    await client.auth.signOut();
    adminLoginView(client, "管理者アカウントではないみたい。");
    return;
  }
  adminPanelView(client, stats);
}
function adminLoginView(client, message) {
  clear(appEl);
  appEl.appendChild(el("h1", null, "運営者ログイン"));
  appEl.appendChild(el("p", "lead", "審査画面は運営者だけが使えるよ。セッションはこのタブを閉じると消えるよ。"));
  if (message) appEl.appendChild(el("div", "error-box", message));
  const form = el("form");
  const ef = el("div", "field"); ef.appendChild(el("label", null, "メールアドレス"));
  const email = el("input", "input"); email.type = "email"; email.autocomplete = "username"; email.required = true;
  ef.appendChild(email); form.appendChild(ef);
  const pf = el("div", "field"); pf.appendChild(el("label", null, "パスワード"));
  const pass = el("input", "input"); pass.type = "password"; pass.autocomplete = "current-password"; pass.required = true;
  pf.appendChild(pass); form.appendChild(pf);
  const tsBox = el("div", "turnstile-box"); form.appendChild(tsBox);
  const ts = renderTurnstile(tsBox);
  const submit = el("button", "btn primary", "ログイン"); submit.type = "submit";
  form.appendChild(submit);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    submit.disabled = true;
    try {
      const options = ts.token ? { captchaToken: ts.token } : {};
      const { error } = await client.auth.signInWithPassword({ email: email.value.trim(), password: pass.value, options });
      if (error) throw error;
      adminView();
    } catch {
      ts.reset();
      toast("ログインできなかったみたい。");
      submit.disabled = false;
    }
  });
  appEl.appendChild(form);
  const back = el("a", "btn", "ポストへ戻る"); back.href = "#/";
  appEl.appendChild(back);
}
function adminPanelView(client, stats) {
  clear(appEl);
  appEl.appendChild(el("h1", null, "審査画面"));
  const summary = el("p", "lead",
    "審査待ち " + stats.pending + "件 / 承認済み " + stats.approved + "件 / 却下 " + stats.rejected +
    "件 / 通報 " + stats.reports + "件 / 受付" + (stats.accepting ? "中" : "停止中"));
  appEl.appendChild(summary);
  const tabs = el("div", "admin-tabs");
  const content = el("div");
  const defs = [["pending", "審査待ち"], ["approved", "承認済み"], ["rejected", "却下"], ["hidden", "非表示"], ["reports", "通報"], ["settings", "受付設定"]];
  const buttons = {};
  defs.forEach(([key, label]) => {
    const b = el("button", null, label); b.type = "button";
    buttons[key] = b;
    b.addEventListener("click", () => selectTab(key));
    tabs.appendChild(b);
  });
  appEl.appendChild(tabs);
  appEl.appendChild(content);
  async function selectTab(key) {
    Object.entries(buttons).forEach(([k, b]) => b.classList.toggle("on", k === key));
    clear(content);
    content.appendChild(el("p", "muted", "読み込んでるよ…"));
    try {
      if (key === "reports") await adminReports(client, content);
      else if (key === "settings") await adminSettings(client, content, () => adminView());
      else await adminCardList(client, content, key, () => selectTab(key));
    } catch {
      clear(content);
      content.appendChild(el("div", "error-box", "読み込めなかったみたい。"));
    }
  }
  selectTab("pending");
}
async function adminCardList(client, content, status, refresh) {
  const list = (await rpc("mabudachi_admin_list", { p_status: status, p_offset: 0 }, client)) || [];
  clear(content);
  if (!list.length) { content.appendChild(el("p", "muted", "この状態の年賀状はないよ。")); return; }
  const reasonField = el("div", "field");
  reasonField.appendChild(el("label", null, "却下・非表示の理由（任意）"));
  const reason = el("input", "input"); reason.type = "text"; reason.maxLength = 200;
  reasonField.appendChild(reason);
  content.appendChild(reasonField);
  const bulk = el("button", "btn green", "チェックしたものを一括承認"); bulk.type = "button";
  content.appendChild(bulk);
  const checks = [];
  bulk.addEventListener("click", async () => {
    const ids = checks.filter((c) => c.box.checked).map((c) => c.id);
    if (!ids.length) { toast("承認するものにチェックを入れてね。"); return; }
    bulk.disabled = true;
    try {
      await rpc("mabudachi_admin_moderate", { p_ids: ids, p_status: "approved", p_reason: "" }, client);
      toast(ids.length + "件を承認したよ。");
      refresh();
    } catch { toast("承認できなかったみたい。"); bulk.disabled = false; }
  });
  for (const card of list) {
    const box = el("div", "review");
    const row = el("div", "row");
    const img = el("img"); img.alt = "審査中の年賀状";
    signedUrl(client, card.display_path, 3600).then((u) => { img.src = u; }).catch(() => {});
    row.appendChild(img);
    const info = el("div");
    const checkLabel = el("label", "check");
    const boxInput = el("input"); boxInput.type = "checkbox";
    checkLabel.appendChild(boxInput);
    checkLabel.appendChild(document.createTextNode("一括承認の対象"));
    info.appendChild(checkLabel);
    checks.push({ id: card.id, box: boxInput });
    info.appendChild(el("p", null, "賀正のことば：" + (card.greeting || "（なし）")));
    info.appendChild(el("p", null, "マブダチメモリー：" + (card.memory || "（なし）")));
    info.appendChild(el("p", "muted", "ラジオネーム：" + (card.radio_name || "")));
    if (card.reason) info.appendChild(el("p", "muted", "理由：" + card.reason));
    row.appendChild(info);
    box.appendChild(row);
    const acts = el("div", "acts");
    [["approved", "承認", "ok"], ["rejected", "却下", ""], ["hidden", "非表示", ""]].forEach(([st, label, cls]) => {
      const b = el("button", cls || null, label); b.type = "button";
      b.addEventListener("click", async () => {
        b.disabled = true;
        try {
          await rpc("mabudachi_admin_moderate", { p_ids: [card.id], p_status: st, p_reason: st === "approved" ? "" : reason.value }, client);
          toast(label + "したよ。");
          refresh();
        } catch { toast("できなかったみたい。"); b.disabled = false; }
      });
      acts.appendChild(b);
    });
    box.appendChild(acts);
    content.appendChild(box);
  }
}
async function adminReports(client, content) {
  const list = (await rpc("mabudachi_admin_reports", { p_offset: 0 }, client)) || [];
  clear(content);
  if (!list.length) { content.appendChild(el("p", "muted", "未処理の通報はないよ。")); return; }
  list.forEach((rep) => {
    const box = el("div", "review");
    box.appendChild(el("p", null, "理由：" + rep.reason));
    if (rep.detail) box.appendChild(el("p", null, rep.detail));
    box.appendChild(el("p", "muted", "ラジオネーム：" + (rep.radio_name || "") + " / 状態：" + (STATUS_LABEL[rep.card_status] || rep.card_status)));
    const acts = el("div", "acts");
    const hide = el("button", null, "年賀状を非表示"); hide.type = "button";
    hide.addEventListener("click", async () => {
      hide.disabled = true;
      try {
        await rpc("mabudachi_admin_moderate", { p_ids: [rep.card], p_status: "hidden", p_reason: "通報対応" }, client);
        await rpc("mabudachi_admin_resolve_report", { p_id: rep.id }, client);
        toast("非表示にして、通報を処理済みにしたよ。");
        adminReports(client, content);
      } catch { toast("できなかったみたい。"); hide.disabled = false; }
    });
    const resolve = el("button", "ok", "問題なしで処理済み"); resolve.type = "button";
    resolve.addEventListener("click", async () => {
      resolve.disabled = true;
      try {
        await rpc("mabudachi_admin_resolve_report", { p_id: rep.id }, client);
        toast("処理済みにしたよ。");
        adminReports(client, content);
      } catch { toast("できなかったみたい。"); resolve.disabled = false; }
    });
    acts.appendChild(hide); acts.appendChild(resolve);
    box.appendChild(acts);
    content.appendChild(box);
  });
}
async function adminSettings(client, content, refreshAll) {
  const stats = await rpc("mabudachi_admin_stats", {}, client);
  clear(content);
  content.appendChild(el("p", "lead", "投稿の受付は今、" + (stats.accepting ? "受付中" : "停止中") + "だよ。締切（12/30 23:59）を過ぎると、受付中にしていても投稿はできないよ。"));
  const btn = el("button", "btn primary", stats.accepting ? "受付を停止する" : "受付を開始する"); btn.type = "button";
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      await rpc("mabudachi_admin_pause", { p_accepting: !stats.accepting }, client);
      toast(!stats.accepting ? "受付を開始したよ。" : "受付を停止したよ。");
      refreshAll();
    } catch { toast("切り替えられなかったみたい。"); btn.disabled = false; }
  });
  content.appendChild(btn);
}

/* ---------------- ルーティング ---------------- */
async function route() {
  if (floatingPreview) { floatingPreview.remove(); floatingPreview = null; }
  if (window.__floatingObserver) { window.__floatingObserver.disconnect(); window.__floatingObserver = null; }
  const hash = location.hash || "#/";
  const name = hash.replace("#/", "").split("?")[0] || "home";
  tabbarEl.querySelectorAll("a").forEach((a) => a.classList.toggle("on", a.dataset.route === name));
  if (name === "admin") { adminView(); return; }
  if (name === "terms") { termsView(); return; }
  if (name === "make") makeView();
  else if (name === "bundle") bundleView();
  else if (name === "receipt") receiptView();
  else homeView();
}
window.addEventListener("hashchange", route);
route();
