"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import AiOwl, { type OwlState } from "./AiOwl";
import "./ai-assistant.css";

/* ====================================================================== */
/*  Kiểu dữ liệu                                                          */
/* ====================================================================== */
type Row = { label: string; before?: string; after?: string; uncertain?: boolean };
type Action = { id: string; tool: string; title: string; summary: string; rows: Row[]; risk: "write" | "danger"; undoable: boolean; status: "draft" | "applied" | "rejected" | "undone" | "failed"; result?: Record<string, unknown>; error?: string };
type Msg = { id: string; role: "user" | "assistant"; text: string; files?: string[]; actions?: Action[]; isError?: boolean };
type Pending = { localId: string; id?: string; name: string; kind: string; size: number; state: "uploading" | "ready" | "error"; pct: number; error?: string; thumb?: string };
type Hist = { id: string; title: string; updatedAt: string };

const ACCEPT = "image/*,video/*,.pdf,.xlsx,.txt,.csv";

/* Con cú nổi: kéo thả để dời chỗ (khỏi che nút bấm), ẩn đi khi không cần; nhớ lại ở lần sau. */
const OWL_KEY = "tand_ai_owl";
const OWL_W = 84;
const OWL_H = 92;
type OwlPos = { r: number; b: number }; // khoảng cách từ mép phải / mép dưới màn hình
const clampPos = (r: number, b: number): OwlPos => ({
  r: Math.min(Math.max(0, r), Math.max(0, window.innerWidth - OWL_W)),
  b: Math.min(Math.max(0, b), Math.max(0, window.innerHeight - OWL_H)),
});
const saveOwl = (pos: OwlPos | null, hidden: boolean) => {
  try {
    localStorage.setItem(OWL_KEY, JSON.stringify({ ...(pos || {}), hidden }));
  } catch {}
};
const EXT_OK = /\.(jpe?g|png|webp|gif|pdf|mp4|m4v|mov|webm|xlsx|txt|csv|md)$/i;
const uid = () => Math.random().toString(36).slice(2, 10);
const ST: Record<string, string> = { draft: "Chờ duyệt", applied: "Đã áp dụng", rejected: "Đã bỏ qua", undone: "Đã hoàn tác", failed: "Bị lỗi" };
const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const extTag = (name: string) => (name.split(".").pop() || "").slice(0, 4).toUpperCase();
const kindTag = (a: Action) => (a.tool.startsWith("delete_") ? "Xóa" : a.tool.startsWith("create_") ? "Thêm mới" : a.tool.startsWith("import_") ? "Nhập lịch xét xử" : "Sửa");

const QUICK: { t: string; s: string; text: string; send?: boolean; attach?: boolean }[] = [
  { t: "Nhập lịch xét xử", s: "từ ảnh / PDF / Excel", text: "Đọc lịch xét xử trong tệp tôi vừa gửi và đề xuất nhập vào hệ thống.", attach: true },
  { t: "Đăng thông báo", s: "từ ảnh / PDF văn bản", text: "Đăng thông báo này vào đúng chuyên mục niêm yết.", attach: true },
  { t: "Thêm tin vào bản tin", s: "từ ảnh / video hoạt động", text: "Tạo card bản tin hoạt động từ các tệp này, tự đặt tiêu đề và mô tả.", attach: true },
  { t: "Tổng quan hôm nay", s: "lịch xử, đơn mới, bài đang hiện", text: "Cho tôi tổng quan tình hình hôm nay.", send: true },
  { t: "Thêm dòng băng chữ chạy", s: "gõ nội dung, AI lo phần còn lại", text: "Thêm vào băng chữ chạy: " },
    { t: "Cập nhật bảng thông tin", s: "hòa giải viên, tòa án, biểu mẫu", text: "Cập nhật bảng thông tin: " },
];

/* ====================================================================== */
/*  Hiển thị chữ đơn giản (đậm, code, gạch đầu dòng), KHÔNG dùng innerHTML  */
/* ====================================================================== */
function inline(t: string, k: string) {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") && p.length > 4 ? <strong key={`${k}${i}`}>{p.slice(2, -2)}</strong> : p.startsWith("`") && p.endsWith("`") && p.length > 2 ? <code key={`${k}${i}`}>{p.slice(1, -1)}</code> : p,
  );
}
const Rich = memo(function Rich({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let list: string[] = [];
  let ordered = false;
  const flush = (k: number) => {
    if (!list.length) return;
    const items = list.map((l, i) => <li key={i}>{inline(l, `l${k}-${i}`)}</li>);
    out.push(ordered ? <ol key={`o${k}`}>{items}</ol> : <ul key={`u${k}`}>{items}</ul>);
    list = [];
  };
  text.split("\n").forEach((line, i) => {
    const m = line.match(/^\s*(?:[-•*]|(\d+)[.)])\s+(.*)$/);
    if (m) {
      const isOrd = !!m[1];
      if (list.length && isOrd !== ordered) flush(i);
      ordered = isOrd;
      list.push(m[2]);
      return;
    }
    flush(i);
    if (line.trim()) out.push(<p key={`p${i}`}>{inline(line, `p${i}`)}</p>);
  });
  flush(9999);
  return <>{out}</>;
});

/* ====================================================================== */
/*  Thẻ đề xuất hành động                                                  */
/* ====================================================================== */
const ActionCard = memo(function ActionCard({ a, busy, onApply, onReject, onUndo }: { a: Action; busy: boolean; onApply: (id: string, danger: boolean) => void; onReject: (id: string) => void; onUndo: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const [ok, setOk] = useState(false);
  const rows = all ? a.rows : a.rows.slice(0, 8);
  const uncCount = a.rows.filter((r) => r.uncertain).length;
  const res = a.result as Record<string, unknown> | undefined;
  const resLine =
    a.status === "applied" && res
      ? res.inserted != null || res.updated != null
        ? `Đã thêm ${res.inserted ?? 0} · cập nhật ${res.updated ?? 0}${res.deleted ? ` · xóa ${res.deleted}` : ""}`
        : "Đã áp dụng vào hệ thống."
      : "";
  return (
    <div className="ai-card" data-status={a.status} data-risk={a.risk}>
      <div className="ai-card-top">
        <span>{kindTag(a)}{a.risk === "danger" ? " · nhạy cảm" : ""}</span>
        <span className="ai-chip-st">{ST[a.status]}</span>
      </div>
      <h4>{a.title}</h4>
      {a.summary && <p className="ai-sum">{a.summary}</p>}
      {uncCount > 0 && a.status === "draft" && <p className="ai-sum" style={{ color: "var(--accent)", fontWeight: 600 }}>⚠ {uncCount} mục AI chưa chắc chắn (nền vàng). Hãy kiểm tra trước khi áp dụng.</p>}
      {rows.length > 0 && (
        <dl className="ai-rows">
          {rows.map((r, i) => (
            <div key={i} className="ai-row" data-unc={r.uncertain ? "1" : undefined}>
              <dt>{r.label}</dt>
              <dd>
                {r.before && r.after ? (
                  <>
                    <del>{r.before}</del>
                    <span className="ai-arrow">→</span>
                    {r.after}
                  </>
                ) : (
                  r.after || r.before || "—"
                )}
                {r.uncertain && <span className="ai-unc" title="AI không chắc chắn">?</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {a.rows.length > 8 && (
        <button type="button" className="ai-more" onClick={() => setAll((v) => !v)}>
          {all ? "Thu gọn" : `Xem tất cả ${a.rows.length} mục`}
        </button>
      )}
      {a.status === "draft" && a.risk === "danger" && (
        <label className="ai-confirm">
          <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
          <span>Tôi đã kiểm tra kỹ và đồng ý thực hiện. {a.undoable ? "" : "Việc này không hoàn tác tự động được."}</span>
        </label>
      )}
      {a.status === "draft" && (
        <div className="ai-btns">
          <button type="button" className="ai-btn" disabled={busy || (a.risk === "danger" && !ok)} onClick={() => onApply(a.id, ok)}>
            Áp dụng
          </button>
          <button type="button" className="ai-btn ai-btn--ghost" disabled={busy} onClick={() => onReject(a.id)}>
            Bỏ qua
          </button>
        </div>
      )}
      {resLine && <p className="ai-note" style={{ paddingTop: 8 }}>{resLine}</p>}
      {a.status === "applied" && a.undoable && (
        <div className="ai-btns" style={{ paddingTop: 0 }}>
          <button type="button" className="ai-btn ai-btn--ghost" disabled={busy} onClick={() => onUndo(a.id)}>
            Hoàn tác
          </button>
        </div>
      )}
      {a.error && <p className="ai-note ai-note--err" style={{ paddingTop: 6 }}>{a.error}</p>}
    </div>
  );
});

/* ====================================================================== */
/*  Thành phần chính                                                      */
/* ====================================================================== */
export default function AiAssistant({ adminKey, onAuthExpired }: { adminKey: string; onAuthExpired: () => void }) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [files, setFiles] = useState<Pending[]>([]);
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(false); // đang áp dụng/hoàn tác
  const [status, setStatus] = useState("");
  const [convId, setConvId] = useState("");
  const [owl, setOwl] = useState<OwlState>("idle");
  const [drag, setDrag] = useState(false);
  const [hist, setHist] = useState<Hist[] | null>(null);
  const [greet, setGreet] = useState(false);
  const [owlPos, setOwlPos] = useState<OwlPos | null>(null); // null = vị trí mặc định (góc phải dưới)
  const [owlHidden, setOwlHidden] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; sx: number; sy: number; r0: number; b0: number; moved: boolean } | null>(null);
  const dragEndAt = useRef(0);

  const bodyRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const stick = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const dragDepth = useRef(0);

  const headers = useCallback((extra?: Record<string, string>) => ({ "x-admin-key": adminKey, ...extra }), [adminKey]);
  const flashOwl = useCallback((s: OwlState, ms = 1600) => {
    setOwl(s);
    window.setTimeout(() => setOwl((cur) => (cur === s ? "idle" : cur)), ms);
  }, []);

  /* bóng thoại chào, chỉ một lần mỗi phiên */
  useEffect(() => {
    let seen = false;
    try {
      seen = sessionStorage.getItem("tand_ai_greeted") === "1";
    } catch {}
    if (seen) return;
    const t1 = window.setTimeout(() => setGreet(true), 1500);
    const t2 = window.setTimeout(() => setGreet(false), 9000);
    try {
      sessionStorage.setItem("tand_ai_greeted", "1");
    } catch {}
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  /* nạp vị trí / trạng thái ẩn đã lưu (đọc sau khi mount để không lệch với bản render ở máy chủ) */
  useEffect(() => {
    try {
      const j = JSON.parse(localStorage.getItem(OWL_KEY) || "null");
      if (j && typeof j === "object") {
        if (typeof j.r === "number" && typeof j.b === "number") setOwlPos(clampPos(j.r, j.b));
        if (j.hidden) setOwlHidden(true);
      }
    } catch {}
  }, []);
  const hasPos = owlPos !== null;
  useEffect(() => {
    if (!hasPos) return;
    const fit = () => setOwlPos((p) => (p ? clampPos(p.r, p.b) : p));
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [hasPos]);

  /* tự cuộn xuống khi có nội dung mới (trừ khi người dùng đang cuộn lên đọc) */
  useEffect(() => {
    const el = bodyRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs, status, open]);
  const onScroll = () => {
    const el = bodyRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    taRef.current?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy]);

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = `${Math.min(140, ta.scrollHeight)}px`;
  }, [input, open]);

  const pendingCount = msgs.reduce((n, m) => n + (m.actions?.filter((a) => a.status === "draft").length || 0), 0);

  /* ---------------- tải tệp lên ---------------- */
  const addFiles = useCallback(
    (list: FileList | File[]) => {
      const arr = Array.from(list);
      for (const f of arr) {
        const localId = uid();
        if (!EXT_OK.test(f.name)) {
          setFiles((p) => [...p, { localId, name: f.name, kind: "", size: f.size, state: "error", pct: 0, error: "Loại tệp không được hỗ trợ" }]);
          continue;
        }
        const thumb = f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined;
        setFiles((p) => [...p, { localId, name: f.name, kind: f.type.startsWith("video/") ? "video" : f.type.startsWith("image/") ? "image" : "", size: f.size, state: "uploading", pct: 0, thumb }]);
        const xhr = new XMLHttpRequest();
        xhr.open("POST", "/api/admin/ai/upload");
        xhr.setRequestHeader("x-admin-key", adminKey);
        xhr.setRequestHeader("X-File-Name", encodeURIComponent(f.name));
        xhr.setRequestHeader("Content-Type", "application/octet-stream");
        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) setFiles((p) => p.map((x) => (x.localId === localId ? { ...x, pct: Math.round((e.loaded / e.total) * 100) } : x)));
        };
        xhr.onload = () => {
          let data: { id?: string; error?: string } = {};
          try {
            data = JSON.parse(xhr.responseText);
          } catch {}
          if (xhr.status === 401) onAuthExpired();
          if (xhr.status >= 200 && xhr.status < 300 && data.id) setFiles((p) => p.map((x) => (x.localId === localId ? { ...x, id: data.id, state: "ready", pct: 100 } : x)));
          else setFiles((p) => p.map((x) => (x.localId === localId ? { ...x, state: "error", error: data.error || `Lỗi ${xhr.status}` } : x)));
        };
        xhr.onerror = () => setFiles((p) => p.map((x) => (x.localId === localId ? { ...x, state: "error", error: "Mất kết nối khi tải lên" } : x)));
        xhr.send(f);
      }
    },
    [adminKey, onAuthExpired],
  );
  const removeFile = (localId: string) =>
    setFiles((p) => {
      const f = p.find((x) => x.localId === localId);
      if (f?.thumb) URL.revokeObjectURL(f.thumb);
      return p.filter((x) => x.localId !== localId);
    });

  /* ---------------- gửi tin & đọc luồng trả lời ---------------- */
  const send = useCallback(
    async (override?: string) => {
      const text = (override ?? input).trim();
      const ready = files.filter((f) => f.state === "ready");
      if (busy || (!text && !ready.length)) return;
      if (files.some((f) => f.state === "uploading")) return;
      stick.current = true;
      const botId = uid();
      setMsgs((m) => [...m, { id: uid(), role: "user", text, files: ready.map((f) => f.name) }, { id: botId, role: "assistant", text: "", actions: [] }]);
      setInput("");
      files.forEach((f) => f.thumb && URL.revokeObjectURL(f.thumb));
      setFiles([]);
      setBusy(true);
      setStatus("Đang gửi…");
      setOwl("thinking");
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const patchBot = (fn: (m: Msg) => Msg) => setMsgs((all) => all.map((m) => (m.id === botId ? fn(m) : m)));
      let failed = false;
      try {
        const r = await fetch("/api/admin/ai/chat", { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ conversationId: convId || undefined, message: text, attachmentIds: ready.map((f) => f.id) }), signal: ctrl.signal });
        if (!r.ok || !r.body) {
          const j = await r.json().catch(() => ({}));
          if (r.status === 401) onAuthExpired();
          throw new Error(j?.error || `Lỗi ${r.status}`);
        }
        const reader = r.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!line) continue;
            let ev: { type: string; text?: string; message?: string; action?: Action; conversationId?: string };
            try {
              ev = JSON.parse(line);
            } catch {
              continue;
            }
            if (ev.type === "status") {
              setStatus(ev.text || "");
              setOwl(/đề xuất|nhập|kiểm tra/i.test(ev.text || "") ? "working" : "thinking");
            } else if (ev.type === "text") patchBot((m) => ({ ...m, text: m.text ? `${m.text}\n\n${ev.text}` : ev.text || "" }));
            else if (ev.type === "action" && ev.action) patchBot((m) => ({ ...m, actions: [...(m.actions || []), ev.action as Action] }));
            else if (ev.type === "done" && ev.conversationId) setConvId(ev.conversationId);
            else if (ev.type === "error") {
              failed = true;
              patchBot((m) => ({ ...m, text: ev.message || "Có lỗi xảy ra.", isError: true }));
            }
          }
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          failed = true;
          patchBot((m) => ({ ...m, text: (e as Error).message || "Không kết nối được máy chủ.", isError: true }));
        } else patchBot((m) => ({ ...m, text: m.text || "(Đã dừng)" }));
      } finally {
        setBusy(false);
        setStatus("");
        abortRef.current = null;
        if (failed) flashOwl("error");
        else flashOwl("success", 1400);
        setTimeout(() => taRef.current?.focus(), 50);
      }
    },
    [input, files, busy, convId, headers, onAuthExpired, flashOwl],
  );

  /* ---------------- áp dụng / bỏ qua / hoàn tác ---------------- */
  const act = useCallback(
    async (id: string, op: "apply" | "reject" | "undo", confirmDanger = false) => {
      setWorking(true);
      if (op !== "reject") setOwl("working");
      try {
        const r = await fetch("/api/admin/ai/apply", { method: "POST", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ id, op, confirmDanger }) });
        if (r.status === 401) onAuthExpired();
        const j = await r.json().catch(() => ({}));
        const upd = (a: Action) => setMsgs((all) => all.map((m) => (m.actions?.some((x) => x.id === id) ? { ...m, actions: m.actions.map((x) => (x.id === id ? a : x)) } : m)));
        if (j.action) upd({ ...j.action, error: j.ok ? undefined : j.error || j.action.error });
        else if (!j.ok) setMsgs((all) => all.map((m) => (m.actions?.some((x) => x.id === id) ? { ...m, actions: m.actions.map((x) => (x.id === id ? { ...x, error: j.error || "Không thực hiện được." } : x)) } : m)));
        flashOwl(j.ok ? "success" : "error", 1400);
      } catch {
        flashOwl("error");
      } finally {
        setWorking(false);
      }
    },
    [headers, onAuthExpired, flashOwl],
  );
  const applyAll = async (m: Msg) => {
    for (const a of m.actions || []) if (a.status === "draft" && a.risk === "write") await act(a.id, "apply");
  };

  /* ---------------- lịch sử ---------------- */
  const openHistory = async () => {
    setHist([]);
    try {
      const r = await fetch("/api/admin/ai/conversations", { headers: headers() });
      const j = await r.json();
      setHist(j.items || []);
    } catch {
      setHist([]);
    }
  };
  const loadConv = async (id: string) => {
    try {
      const r = await fetch(`/api/admin/ai/conversations?id=${id}`, { headers: headers() });
      const j = await r.json();
      if (!r.ok) return;
      stick.current = true;
      setConvId(j.id);
      setMsgs((j.messages as { role: "user" | "assistant"; text: string; files: string[]; actions: Action[] }[]).map((m) => ({ id: uid(), role: m.role, text: m.text, files: m.files, actions: m.actions })));
      setHist(null);
    } catch {}
  };
  const delConv = async (id: string) => {
    await fetch("/api/admin/ai/conversations", { method: "DELETE", headers: headers({ "Content-Type": "application/json" }), body: JSON.stringify({ id }) }).catch(() => {});
    setHist((h) => (h ? h.filter((x) => x.id !== id) : h));
    if (id === convId) newChat();
  };
  const newChat = () => {
    abortRef.current?.abort();
    setMsgs([]);
    setConvId("");
    setInput("");
    setFiles([]);
    setHist(null);
    setStatus("");
    setBusy(false);
  };

  /* ---------------- kéo thả & dán ảnh ---------------- */
  const onDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes("Files")) return;
    dragDepth.current += 1;
    setDrag(true);
  };
  const onDragLeave = () => {
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (!dragDepth.current) setDrag(false);
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepth.current = 0;
    setDrag(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };
  const onPaste = (e: React.ClipboardEvent) => {
    const fs = Array.from(e.clipboardData.files || []);
    if (fs.length) {
      e.preventDefault();
      addFiles(fs.map((f, i) => (f.name && f.name !== "image.png" ? f : new File([f], `anh-dan-${Date.now()}-${i}.${(f.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: f.type }))));
    }
  };

  const quick = (q: (typeof QUICK)[number]) => {
    if (q.send) {
      void send(q.text);
      return;
    }
    setInput(q.text);
    if (q.attach) fileRef.current?.click();
    else taRef.current?.focus();
  };

  const uploading = files.some((f) => f.state === "uploading");
  const canSend = !busy && !uploading && (input.trim().length > 0 || files.some((f) => f.state === "ready"));

  /* ----- kéo thả / ẩn con cú ----- */
  const onOwlDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragRef.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, r0: window.innerWidth - rect.right, b0: window.innerHeight - rect.bottom, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onOwlMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 6) return; // dưới 6px vẫn tính là bấm
    d.moved = true;
    const p = clampPos(d.r0 - dx, d.b0 - dy);
    const el = rootRef.current;
    if (el) {
      el.style.right = `${p.r}px`;
      el.style.bottom = `${p.b}px`;
    }
  };
  const onOwlUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    if (!d.moved) return;
    dragEndAt.current = Date.now(); // chặn cú click sinh ra ngay sau khi thả
    const p = clampPos(d.r0 - (e.clientX - d.sx), d.b0 - (e.clientY - d.sy));
    setOwlPos(p);
    saveOwl(p, false);
  };
  const onOwlKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const dirs: Record<string, [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const dir = dirs[e.key];
    const rect = rootRef.current?.getBoundingClientRect();
    if (!dir || !rect) return;
    e.preventDefault();
    const step = e.shiftKey ? 96 : 24;
    const p = clampPos(window.innerWidth - rect.right + dir[0] * step, window.innerHeight - rect.bottom + dir[1] * step);
    setOwlPos(p);
    saveOwl(p, false);
  };
  const hideOwl = () => {
    setOwlHidden(true);
    setGreet(false);
    saveOwl(owlPos, true);
  };
  const showOwl = () => {
    setOwlHidden(false);
    saveOwl(owlPos, false);
  };

  /* ====================================================================== */
  if (!open && owlHidden) {
    return (
      <button type="button" className="ai-restore" onClick={showOwl} aria-label="Hiện lại Cú Công Lý" title="Hiện lại Cú Công Lý">
        <span aria-hidden>‹</span> Cú AI
        {pendingCount > 0 && <span className="ai-restore-badge">{pendingCount}</span>}
      </button>
    );
  }

  if (!open) {
    return (
      <div className="ai-root" ref={rootRef} style={owlPos ? { right: owlPos.r, bottom: owlPos.b } : undefined}>
        {greet && (
          <div className="ai-bubble" role="status">
            <button type="button" aria-label="Đóng lời chào" onClick={() => setGreet(false)}>×</button>
            Chào bạn! Mình là <b>Cú Công Lý</b>. Gửi ảnh/video/PDF cho mình, mình soạn giúp bạn nhé.
          </div>
        )}
        <button
          type="button"
          className="ai-launcher"
          onPointerDown={onOwlDown}
          onPointerMove={onOwlMove}
          onPointerUp={onOwlUp}
          onPointerCancel={onOwlUp}
          onKeyDown={onOwlKey}
          onClick={() => {
            if (Date.now() - dragEndAt.current < 350) return;
            setOpen(true);
            setGreet(false);
          }}
          aria-label="Mở Trợ lý AI Cú Công Lý. Dùng phím mũi tên để dời chỗ."
          title="Bấm để giao việc · Kéo để dời chỗ"
        >
          <AiOwl state={owl} />
          {pendingCount > 0 && <span className="ai-badge" aria-label={`${pendingCount} đề xuất chờ duyệt`}>{pendingCount}</span>}
        </button>
        <button type="button" className="ai-hide" onClick={hideOwl} aria-label="Ẩn Cú Công Lý" title="Ẩn Cú Công Lý (hiện lại bằng nút nhỏ ở mép phải)">×</button>
      </div>
    );
  }

  return (
    <section className="ai-panel" role="dialog" aria-label="Trợ lý AI Cú Công Lý" onDragEnter={onDragEnter} onDragOver={(e) => e.preventDefault()} onDragLeave={onDragLeave} onDrop={onDrop}>
      <header className="ai-head">
        <div className="ai-head-owl"><AiOwl state={busy ? owl : working ? "working" : owl} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2>Cú Công Lý</h2>
          <p>Trợ lý AI · TAND Khu vực 1</p>
        </div>
        <button type="button" className="ai-icon-btn" onClick={() => (hist ? setHist(null) : void openHistory())} aria-label="Lịch sử trò chuyện" title="Lịch sử">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
        </button>
        <button type="button" className="ai-icon-btn" onClick={newChat} aria-label="Cuộc trò chuyện mới" title="Cuộc trò chuyện mới">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <button type="button" className="ai-icon-btn" onClick={() => setOpen(false)} aria-label="Thu nhỏ" title="Thu nhỏ (Esc)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>

      <div className="ai-body" ref={bodyRef} onScroll={onScroll} aria-live="polite">
        {drag && <div className="ai-drop">Thả tệp vào đây</div>}
        {hist && (
          <div className="ai-hist">
            <h3>Các cuộc trò chuyện gần đây</h3>
            {hist.length === 0 && <p style={{ fontSize: 13, color: "var(--muted)" }}>Chưa có cuộc trò chuyện nào.</p>}
            {hist.map((h) => (
              <div className="ai-hist-item" key={h.id}>
                <button type="button" className="o" onClick={() => loadConv(h.id)}>
                  {h.title}
                  <small>{new Date(h.updatedAt).toLocaleString("vi-VN")}</small>
                </button>
                <button type="button" className="d" aria-label="Xóa cuộc trò chuyện" onClick={() => delConv(h.id)}>×</button>
              </div>
            ))}
          </div>
        )}

        {msgs.length === 0 && (
          <div className="ai-hello">
            <div className="ai-hello-owl"><AiOwl state={owl} /></div>
            <h3>Xin chào, mình là Cú Công Lý</h3>
            <p>Bạn chỉ cần gửi dữ liệu: ảnh, video, PDF, Excel hoặc nhắn bằng chữ. Mình đọc, điền form và soạn sẵn thao tác cho bạn.</p>
            <div className="ai-chips">
              {QUICK.map((q, i) => (
                <button key={q.t} type="button" className="ai-chip" style={{ animationDelay: `${i * 70}ms` }} onClick={() => quick(q)}>
                  {q.t}
                  <small>{q.s}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m) => (
          <div key={m.id} className={`ai-msg ${m.role === "user" ? "ai-msg--user" : "ai-msg--bot"}`}>
            <span className="ai-who">{m.role === "user" ? "Bạn" : "Cú Công Lý"}</span>
            {m.files && m.files.length > 0 && (
              <div className="ai-files">{m.files.map((f, i) => <span className="ai-file-tag" key={i} title={f}>📎 {f}</span>)}</div>
            )}
            {(m.text || m.role === "user") && m.text !== "" && (
              <div className={`ai-bub ${m.isError ? "ai-bub--err" : ""}`}><Rich text={m.text} /></div>
            )}
            {m.actions && m.actions.length > 1 && m.actions.some((a) => a.status === "draft" && a.risk === "write") && (
              <button type="button" className="ai-btn ai-batch" disabled={working || busy} onClick={() => applyAll(m)}>
                Áp dụng tất cả việc thường ({m.actions.filter((a) => a.status === "draft" && a.risk === "write").length})
              </button>
            )}
            {m.actions?.map((a) => (
              <ActionCard key={a.id} a={a} busy={working || busy} onApply={(id, d) => act(id, "apply", d)} onReject={(id) => act(id, "reject")} onUndo={(id) => act(id, "undo")} />
            ))}
          </div>
        ))}

        {busy && (
          <div className="ai-status" role="status">
            <span className="ai-spin" />
            {status || "Đang xử lý…"}
            <button type="button" className="ai-btn ai-btn--ghost" style={{ minHeight: 26, padding: "0 8px", marginLeft: "auto" }} onClick={() => abortRef.current?.abort()}>
              Dừng
            </button>
          </div>
        )}
      </div>

      <footer className="ai-foot">
        {files.length > 0 && (
          <div className="ai-att">
            {files.map((f) => (
              <div className="ai-att-item" key={f.localId} data-st={f.state} title={f.error || f.name}>
                {f.thumb ? <img src={f.thumb} alt="" /> : <span className="ai-att-ico">{extTag(f.name)}</span>}
                <span className="n">
                  {f.name}
                  <small>{f.state === "error" ? f.error : f.state === "uploading" ? `Đang tải ${f.pct}%` : fmtSize(f.size)}</small>
                </span>
                <button type="button" className="x" aria-label={`Bỏ tệp ${f.name}`} onClick={() => removeFile(f.localId)}>×</button>
                {f.state === "uploading" && <span className="bar" style={{ width: `${f.pct}%` }} />}
              </div>
            ))}
          </div>
        )}
        <div className="ai-compose">
          <input ref={fileRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
          <button type="button" className="ai-square ai-square--ghost" onClick={() => fileRef.current?.click()} aria-label="Đính kèm tệp" title="Đính kèm ảnh, video, PDF, Excel">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.5l-8.6 8.6a5.5 5.5 0 01-7.8-7.8l9-9a3.7 3.7 0 015.2 5.2l-9 9a1.8 1.8 0 01-2.6-2.6l8.3-8.3" /></svg>
          </button>
          <textarea
            ref={taRef}
            rows={1}
            value={input}
            placeholder="Giao việc cho Cú Công Lý…"
            aria-label="Nội dung giao việc"
            onChange={(e) => setInput(e.target.value)}
            onPaste={onPaste}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (canSend) void send();
              }
            }}
          />
          <button type="button" className="ai-square" disabled={!canSend} onClick={() => void send()} aria-label="Gửi" title="Gửi (Enter)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </button>
        </div>
        <p className="ai-hint">Enter gửi · Shift+Enter xuống dòng · kéo thả hoặc dán ảnh (Ctrl+V)</p>
      </footer>
    </section>
  );
}