import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

/**
 * ===================================================================
 * 0. TEMA (Light/Dark com alto contraste)
 * ===================================================================
 */
function ThemeStyles() {
  return (
    <style>{`
:root{
  --bg: #f6f7f9;
  --text: #0f172a;
  --muted: #64748b;

  --surface: rgba(255,255,255,.98);
  --surface-ghost: rgba(255,255,255,.75);
  --surface-translucent: rgba(255,255,255,.9);

  --border: rgba(17,24,39,.12);
  --border-soft: rgba(17,24,39,.08);

  --disabled-bg: #f1f5f9;
  --disabled-text: #94a3b8;

  --primary-1: #111827;
  --primary-2: #0b1220;

  --danger-1: #ef4444;
  --danger-2: #b91c1c;

  --shadow-strong: rgba(2,6,23,.15);
  --shadow: rgba(2,6,23,.12);
  --shadow-soft: rgba(2,6,23,.06);
}

@media (prefers-color-scheme: dark){
  :root{
    --bg: #0b1020;
    --text: #e5e7eb;
    --muted: #94a3b8;

    --surface: rgba(17,24,39,.92);
    --surface-ghost: rgba(17,24,39,.75);
    --surface-translucent: rgba(17,24,39,.85);

    --border: rgba(148,163,184,.28);
    --border-soft: rgba(148,163,184,.18);

    --disabled-bg: rgba(30,41,59,.6);
    --disabled-text: #9ca3af;

    /* gradiente mais visível no escuro */
    --primary-1: #2563eb;
    --primary-2: #0ea5e9;

    --danger-1: #ef4444;
    --danger-2: #b91c1c;

    --shadow-strong: rgba(0,0,0,.28);
    --shadow: rgba(0,0,0,.22);
    --shadow-soft: rgba(0,0,0,.14);
  }
}
  `}</style>
  );
}

/**
 * ===================================================================
 * 1. TIPOS E GLOBAIS
 * ===================================================================
 */

/** Tipos globais (Web Speech API) */
declare global {
  interface Window {
    webkitSpeechRecognition?: any;
    SpeechRecognition?: any;
  }
}

/** Tipos da Aplicação */
type Entry = {
  id: string;
  unidade: string;
  atividade: string;
  manifestacao: string;
  manifestacaoNumero?: number;
  comQuem: string[];
  duracao: string;
  dificuldade: "Baixa" | "Média" | "Alta" | "Altíssima" | "";
  urgente: boolean;
  data: string;
  hora: string;
  observacoes?: string;
  observacoesAudio?: string;
};

type ManifestNumberMap = Record<string, number>;
type AppOptions = typeof DEFAULT_OPTIONS;
type FC<P = {}> = React.FC<P & { children?: React.ReactNode }>;

/**
 * ===================================================================
 * 2. UTILITÁRIOS PUROS
 * ===================================================================
 */
function pad2(n: number) { return n.toString().padStart(2, "0"); }
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function timeOptions(start = 7, end = 21, stepMin = 5) {
  const out: string[] = [];
  for (let h = start; h <= end; h++) {
    for (let m = 0; m < 60; m += stepMin) {
      if (h === end && m > 0) break;
      out.push(`${pad2(h)}:${pad2(m)}`);
    }
  }
  return out;
}
function nowRoundedHHMM(step = 5) {
  const d = new Date();
  const h = d.getHours();
  const m = d.getMinutes();
  const rounded = Math.round(m / step) * step;
  let rh = h; let rm = rounded;
  if (rounded === 60) { rh = (h + 1) % 24; rm = 0; }
  return `${pad2(rh)}:${pad2(rm)}`;
}

/**
 * ===================================================================
 * 3. CONSTANTES E OPÇÕES PADRÃO
 * ===================================================================
 */
const STORAGE_KEY = "racEntries_v13";
const OPTIONS_KEY = "racOptions_v7";
const MANIF_NUM_KEY = "racManifestNumbers_v1";

const DEFAULT_OPTIONS = {
  DURATIONS: [
    "Até 5 min","5 a 15 min","15 a 30 min","30 a 45 min",
    "45 a 60 min","60 a 90 min","Mais de 90 min",
    "Mais de 120 min","Mais de 180 min","Outro (especificar)",
  ],
  UNIDADES: ["CJ", "NLC"],
  ATIVIDADES: [
    "Interação Whatsapp","Interação Email","Interação Telefone",
    "Reunião interna do órgão","Reunião externa","Estudos temáticos",
    "Participação em Comitê ou Comissão","CIACON","CEAI","CGGDIESP",
    "CONEXÕES - GERAL","CONEXÕES - COORD",
  ],
  MANIFESTACOES: [
    "Parecer","Cota","Despacho","Nota Técnica",
    "Informações em MS","Outras minutas",
  ],
  COM_QUEM: [
    "Colegas CJ","Expediente CJ","Sub Consultoria","SubConsultoria_grupo_NLC",
    "Julio","UGP_SP_Mais_Digital","Fenili","Andrea","Equipes_Fenili&Andrea",
    "Gabinete SGGD","Outros","ColegasOutrasUnidades","Joao - Sub Gov Digital",
    "Equipe do Joao - Sub Gov Digital","Eva - Sub Gestão de Pessoas",
    "Equipe da Eva - Sub Gestão de Pessoas","AJG","Elaine - Ouvidora PGE",
    "Paulo - Sub Patrimônio","Equipe do Paulo - Sub Patrimônio",
  ],
} as const;

const HORAS = timeOptions(7, 21, 5);

/**
 * ===================================================================
 * 4. ESTILOS (usando CSS Variables para alto contraste)
 * ===================================================================
 */
const baseInput: React.CSSProperties = {
  width: "100%",
  padding: 14,
  borderRadius: 16,
  border: "1px solid var(--border)",
  background: "var(--surface)",
  backdropFilter: "saturate(120%) blur(6px)",
  color: "var(--text)",
  outline: "none",
  fontSize: 16,
  WebkitAppearance: "none" as any,
  appearance: "none" as any,
  boxShadow: "0 1px 2px var(--shadow-soft)",
};

const baseBtn: React.CSSProperties = {
  padding: "12px 16px",
  borderRadius: 16,
  cursor: "pointer",
  border: "1px solid transparent",
  fontSize: 16,
  lineHeight: 1.1,
  transition: "transform .06s ease, box-shadow .2s ease, filter .2s ease",
};

const STYLES: Record<string, any> = {
  input: baseInput,
  select: { ...baseInput, cursor: "pointer" },
  selectDisabled: {
    ...baseInput,
    background: "var(--disabled-bg)",
    color: "var(--disabled-text)",
    cursor: "not-allowed",
    opacity: 0.9,
  },
  textArea: { ...baseInput, minHeight: 118, lineHeight: 1.4 },
  card: {
    border: "1px solid var(--border-soft)",
    borderRadius: 20,
    padding: 16,
    background: "linear-gradient(180deg, var(--surface-translucent), var(--surface))",
    boxShadow: "0 8px 24px var(--shadow-soft)",
  },
  btn: {
    primary: {
      ...baseBtn,
      background: "linear-gradient(180deg,var(--primary-1),var(--primary-2))",
      color: "#fff",
      boxShadow: "0 6px 16px var(--shadow-strong)",
    },
    outline: {
      ...baseBtn,
      background: "var(--surface)",
      color: "var(--text)",
      border: "1px solid var(--border)",
      boxShadow: "0 4px 12px var(--shadow)",
    },
    ghost: {
      ...baseBtn,
      background: "var(--surface-ghost)",
      color: "var(--text)",
      border: "1px dashed var(--border)",
      boxShadow: "none",
    },
    danger: {
      ...baseBtn,
      background: "linear-gradient(180deg,var(--danger-1),var(--danger-2))",
      color: "#fff",
      boxShadow: "0 6px 16px var(--shadow-strong)",
    },
  },
  getSelectStyle: (disabled = false) => (disabled ? STYLES.selectDisabled : STYLES.select),
};

/**
 * ===================================================================
 * 5. PERSISTÊNCIA
 * ===================================================================
 */
function migrateEntriesIfNeeded(list: any[]): Entry[] {
  return (list || []).map((e: any) => {
    const mergedObs =
      (e.observacoes && String(e.observacoes).trim().length > 0)
        ? e.observacoes
        : (e.observacoesTexto || "");
    const { observacoesTexto, ...rest } = e;
    return { ...rest, observacoes: mergedObs } as Entry;
  });
}
function loadEntries(): Entry[] {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return migrateEntriesIfNeeded(Array.isArray(arr) ? arr : []);
  } catch { return []; }
}
function saveEntries(entries: Entry[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
}
function loadOptions(): AppOptions {
  const raw = localStorage.getItem(OPTIONS_KEY);
  if (!raw) return { ...DEFAULT_OPTIONS };
  try {
    const obj = JSON.parse(raw);
    return { ...DEFAULT_OPTIONS, ...obj };
  } catch { return { ...DEFAULT_OPTIONS }; }
}
function saveOptions(opts: AppOptions) {
  localStorage.setItem(OPTIONS_KEY, JSON.stringify(opts));
}
function loadManifestNumbers(): ManifestNumberMap {
  const raw = localStorage.getItem(MANIF_NUM_KEY);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    return typeof obj === "object" && obj ? obj : {};
  } catch { return {}; }
}
function saveManifestNumbers(map: ManifestNumberMap) {
  localStorage.setItem(MANIF_NUM_KEY, JSON.stringify(map));
}

/**
 * ===================================================================
 * 6. EXPORTAÇÃO
 * ===================================================================
 */
function csvCell(v: any) {
  const s = String(v ?? "");
  const needs = /[",\n]/.test(s);
  return needs ? `"${s.replace(/"/g, '""')}"` : s;
}
function toCSV(entries: Entry[]) {
  const headers = [
    "id","data","hora","unidade","atividade","manifestacao",
    "manifestacao_numero","comQuem_1","comQuem_2","comQuem_3",
    "duracao","dificuldade","urgente","observacoes",
  ];
  const lines = [headers.join(",")];
  for (const e of entries) {
    const [c1, c2, c3] = [e.comQuem?.[0] || "", e.comQuem?.[1] || "", e.comQuem?.[2] || ""];
    const row = [
      e.id, e.data, e.hora, e.unidade, e.atividade, e.manifestacao,
      e.manifestacaoNumero ?? "", c1, c2, c3,
      e.duracao, e.dificuldade || "", e.urgente ? "Sim" : "Não",
      (e.observacoes || "").replace(/\r?\n/g, " ").trim(),
    ].map(csvCell);
    lines.push(row.join(","));
  }
  return lines.join("\n");
}
function downloadFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
function exportEntriesCSV(entries: Entry[]) {
  const csv = toCSV(entries);
  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  downloadFile(blob, `rac_export_${todayISO()}.csv`);
}
function exportEntriesJSON(entries: Entry[]) {
  const json = JSON.stringify(entries, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  downloadFile(blob, `rac_backup_${todayISO()}.json`);
}
function exportOptionsJSON(options: any) {
  const json = JSON.stringify(options, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  downloadFile(blob, `rac_options_${todayISO()}.json`);
}

/**
 * ===================================================================
 * 7. HOOKS
 * ===================================================================
 */
function usePersistentState<T>(loadFn: () => T, saveFn: (state: T) => void, initialState: T) {
  const [state, setState] = useState<T>(() => loadFn() ?? initialState);
  useEffect(() => { saveFn(state); }, [state, saveFn]);
  return [state, setState] as const;
}
function useEntries() {
  const [entries, setEntries] = usePersistentState(loadEntries, saveEntries, []);
  const upsertEntry = useCallback((entry: Entry) => {
    setEntries((prev) => {
      const idx = prev.findIndex((p) => p.id === entry.id);
      if (idx === -1) return [entry, ...prev];
      const copy = [...prev]; copy[idx] = entry; return copy;
    });
  }, [setEntries]);
  const removeEntry = useCallback((id: string) => {
    setEntries((prev) => prev.filter((p) => p.id !== id));
  }, [setEntries]);
  return { entries, setEntries, upsertEntry, removeEntry };
}
function useOptions() {
  const [opts, setOpts] = usePersistentState(loadOptions, saveOptions, DEFAULT_OPTIONS);
  const addOption = useCallback((listKey: keyof AppOptions, value: string) => {
    if (!value.trim()) return;
    setOpts((prev) => ({
      ...prev,
      [listKey]: Array.from(new Set([...(prev[listKey] || []), value.trim()])),
    }));
  }, [setOpts]);
  const removeOption = useCallback((listKey: keyof AppOptions, value: string) => {
    setOpts((prev) => ({
      ...prev,
      [listKey]: (prev[listKey] || []).filter((x: string) => x !== value),
    }));
  }, [setOpts]);
  return { opts, setOpts, addOption, removeOption };
}
function useManifestNumbers() {
  const [manifestNumbers, setManifestNumbers] = usePersistentState(loadManifestNumbers, saveManifestNumbers, {});
  const saveManifestNumber = useCallback((type: string, num: number) => {
    if (!type || !num) return;
    setManifestNumbers(prev => {
      const prevNum = prev[type] || 0;
      if (num > prevNum) return { ...prev, [type]: num };
      return prev;
    });
  }, [setManifestNumbers]);
  return { manifestNumbers, saveManifestNumber };
}
function useIsNarrow(breakpoint = 440) {
  const [narrow, setNarrow] = useState(
    typeof window !== "undefined" ? window.innerWidth <= breakpoint : true
  );
  useEffect(() => {
    function onResize() { setNarrow(window.innerWidth <= breakpoint); }
    window.addEventListener("resize", onResize, { passive: true });
    return () => window.removeEventListener("resize", onResize);
  }, [breakpoint]);
  return narrow;
}
function useSpeechCapture(initialTranscript: string) {
  const [isCapturing, setIsCapturing] = useState(false);
  const [audioData, setAudioData] = useState<string | undefined>(undefined);
  const [transcript, setTranscript] = useState(initialTranscript);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<any>(null);
  const finalTextRef = useRef<string>("");
  useEffect(() => { setTranscript(initialTranscript); }, [initialTranscript]);
  const startCapture = useCallback(async () => {
    if (isCapturing) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      chunksRef.current = [];
      mr.ondataavailable = (ev) => { if (ev.data.size > 0) chunksRef.current.push(ev.data); };
      mr.onstop = () => {
        const mime = mr.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        const reader = new FileReader();
        reader.onload = () => setAudioData(String(reader.result));
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
      };
      mr.start();
    } catch { alert("Permissão de microfone negada."); return; }
    const SR = window.webkitSpeechRecognition || window.SpeechRecognition;
    if (SR) {
      const rec = new SR();
      recognitionRef.current = rec;
      rec.lang = "pt-BR";
      rec.interimResults = true;
      rec.continuous = true;
      finalTextRef.current = (transcript || "").trim();
      rec.onresult = (ev: any) => {
        let final = finalTextRef.current; let interim = "";
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          const txt = (res[0]?.transcript || "").trim();
          if (!txt) continue;
          if (res.isFinal) {
            if (!final.endsWith(txt)) final = (final + " " + txt).replace(/\s+/g, " ").trim();
          } else {
            interim = (interim + " " + txt).replace(/\s+/g, " ").trim();
          }
        }
        finalTextRef.current = final;
        setTranscript([final, interim].filter(Boolean).join(" ").trim());
      };
      rec.onend = () => { setTranscript(finalTextRef.current); };
      rec.onerror = () => {};
      rec.start();
    }
    setIsCapturing(true);
  }, [isCapturing, transcript]);
  const stopCapture = useCallback(() => {
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== "inactive") mr.stop();
    const rec = recognitionRef.current; if (rec) rec.stop();
    setTranscript(finalTextRef.current);
    setIsCapturing(false);
  }, []);
  const clearAudio = useCallback(() => { setAudioData(undefined); }, []);
  return { isCapturing, audioData, transcript, setTranscript, startCapture, stopCapture, clearAudio };
}

/**
 * ===================================================================
 * 8. COMPONENTES DE UI
 * ===================================================================
 */
function BackgroundBlobs() {
  return (
    <div aria-hidden style={{ position: "fixed", inset: 0, zIndex: -1, overflow: "hidden" }}>
      <div style={{
        position: "absolute", width: 420, height: 420, borderRadius: "50%",
        filter: "blur(60px)",
        background: "radial-gradient(circle at 30% 30%, rgba(56,189,248,.35), transparent 60%)",
        top: -120, left: -80,
      }}/>
      <div style={{
        position: "absolute", width: 520, height: 520, borderRadius: "50%",
        filter: "blur(70px)",
        background: "radial-gradient(circle at 70% 30%, rgba(167,139,250,.28), transparent 60%)",
        top: -100, right: -120,
      }}/>
      <div style={{
        position: "absolute", width: 480, height: 480, borderRadius: "50%",
        filter: "blur(70px)",
        background: "radial-gradient(circle at 50% 70%, rgba(134,239,172,.28), transparent 60%)",
        bottom: -160, left: "30%",
      }}/>
    </div>
  );
}
const Section: FC<{ title: string }> = ({ title, children }) => (
  <section style={STYLES.card}>
    <h3 style={{ margin: 0, fontSize: 13, color: "var(--muted)", letterSpacing: .2, textTransform: "uppercase" }}>
      {title}
    </h3>
    <div style={{ marginTop: 12 }}>{children}</div>
  </section>
);
const Row: FC<{ label: string }> = ({ label, children }) => {
  const narrow = useIsNarrow();
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: narrow ? "1fr" : "180px 1fr",
        gap: 12,
        alignItems: "center",
        marginBottom: 12,
      }}
    >
      <label style={{ color: "var(--text)", fontSize: 14, fontWeight: 700 }}>{label}</label>
      <div>{children}</div>
    </div>
  );
};
const LockableSelect: FC<{ disabled?: boolean; title?: string; }> = ({ disabled, title, children }) => (
  <div style={{ position: "relative" }} title={title}>
    {disabled && (
      <div
        aria-hidden="true"
        style={{
          position: "absolute", inset: 0, borderRadius: 16,
          background: "var(--surface-ghost)",
          border: "1px dashed var(--border)",
          pointerEvents: "auto", zIndex: 2,
        }}
      />
    )}
    {children}
  </div>
);
function MicButton({ capturing, onStart, onStop }: { capturing: boolean; onStart: () => void; onStop: () => void; }) {
  const pulse = capturing ? { boxShadow: "0 0 0 0 rgba(239,68,68,.6)", animation: "pulse 1.6s infinite" } : {};
  return (
    <>
      <style>{`
        @keyframes pulse {
          0% { box-shadow: 0 0 0 0 rgba(239,68,68,.6); }
          70% { box-shadow: 0 0 0 18px rgba(239,68,68,0); }
          100% { box-shadow: 0 0 0 0 rgba(239,68,68,0); }
        }
      `}</style>
      {!capturing ? (
        <button
          onClick={onStart}
          title="Iniciar gravação + transcrição"
          style={{
            width: 54, height: 54, borderRadius: 999,
            border: "1px solid var(--border)",
            background: "linear-gradient(180deg, var(--surface), var(--surface-translucent))",
            display: "inline-grid", placeItems: "center",
            boxShadow: "0 8px 20px var(--shadow)",
            transition: "transform .06s ease",
            color: "var(--text)",
          }}
        >
          <span style={{ fontSize: 20 }}>🎙️</span>
        </button>
      ) : (
        <button
          onClick={onStop}
          title="Parar gravação"
          style={{
            width: 54, height: 54, borderRadius: 999,
            border: "none",
            background: "linear-gradient(180deg,var(--danger-1),var(--danger-2))",
            color: "#fff",
            display: "inline-grid", placeItems: "center",
            transform: "translateZ(0)",
            ...pulse,
          }}
        >
          ■
        </button>
      )}
    </>
  );
}
function ComQuemTriple({ value, onChange, options }: { value: string[]; onChange: (v: string[]) => void; options: string[]; }) {
  const [local, setLocal] = useState<string[]>([value[0] || "", value[1] || "", value[2] || ""]);
  useEffect(() => setLocal([value[0] || "", value[1] || "", value[2] || ""]), [value]);
  function setIdx(idx: number, v: string) {
    const next = [...local]; next[idx] = v; setLocal(next);
    const cleaned = next.filter(Boolean);
    const dedup = Array.from(new Set(cleaned)).slice(0, 3);
    onChange(dedup);
  }
  function availableFor(idx: number) {
    const others = local.filter((_, i) => i !== idx && local[i]);
    return options.filter((opt) => !others.includes(opt));
  }
  const slotStyle: React.CSSProperties = { display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" };
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={slotStyle}>
          <select value={local[i]} onChange={(e) => setIdx(i, e.target.value)} style={STYLES.getSelectStyle()}>
            <option value="">— Selecione —</option>
            {availableFor(i).map((p) => (
              <option key={p} value={p} style={{ color: "var(--text)", background: "var(--surface)" }}>
                {p}
              </option>
            ))}
          </select>
          {local[i] && (
            <button onClick={() => setIdx(i, "")} title="Limpar" style={{ ...STYLES.btn.ghost, padding: "8px 10px" }}>
              ×
            </button>
          )}
        </div>
      ))}
      <div style={{ fontSize: 12, color: "var(--muted)" }}>Adicione até 3 atores.</div>
    </div>
  );
}
function Summary({ entries }: { entries: Entry[] }) {
  const timeline = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) { map.set(e.data, (map.get(e.data) || 0) + 1); }
    return Array.from(map.entries()).map(([date, count]) => ({ date, count }))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }, [entries]);
  return (
    <Section title="Resumo — Linha do tempo (registros por dia)">
      <div style={{ height: 260 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={timeline}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" interval={0} angle={-15} textAnchor="end" height={60} />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Line type="monotone" dataKey="count" name="Registros" dot />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Section>
  );
}
function ListRow({ e, onEdit, onDelete }: { e: Entry; onEdit: (e: Entry) => void; onDelete: (id: string) => void; }) {
  return (
    <div style={{ ...STYLES.card, display: "grid", gridTemplateColumns: "1fr auto", gap: 10 }}>
      <div>
        <div style={{ fontWeight: 800, fontSize: 15, color: "var(--text)" }}>
          {e.atividade || e.manifestacao}
          {e.manifestacao && e.manifestacaoNumero ? (
            <span style={{ marginLeft: 6, color: "var(--text)" }}>#{e.manifestacaoNumero}</span>
          ) : null}
          <span style={{ fontSize: 12, color: "var(--muted)" }}> • {e.unidade}</span>
          {e.urgente && (
            <span style={{
              marginLeft: 8, fontSize: 11, color: "#fff",
              border: "1px solid var(--danger-1)",
              background: "linear-gradient(180deg,var(--danger-1),var(--danger-2))",
              padding: "1px 6px", borderRadius: 10,
            }}>
              URGENTE
            </span>
          )}
        </div>
        <div style={{ fontSize: 12, color: "var(--muted)" }}>
          {e.data} às {e.hora} • Duração: {e.duracao} • Dificuldade: {e.dificuldade || "—"}
        </div>
        {e.comQuem?.length > 0 && (
          <div style={{ marginTop: 6, fontSize: 12, color: "var(--text)" }}>
            <strong>Com quem:</strong> {e.comQuem.join(", ")}
          </div>
        )}
        {e.observacoes && (
          <div style={{ fontSize: 13, marginTop: 6, color: "var(--text)" }}>{e.observacoes}</div>
        )}
        {e.observacoesAudio && (
          <div style={{ marginTop: 6 }}>
            <audio src={e.observacoesAudio} controls style={{ width: "100%" }} />
          </div>
        )}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "start" }}>
        <button onClick={() => onEdit(e)} style={STYLES.btn.ghost}>Editar</button>
        <button onClick={() => onDelete(e.id)} style={STYLES.btn.danger}>Excluir</button>
      </div>
    </div>
  );
}

/**
 * ===================================================================
 * 9. FORM
 * ===================================================================
 */
function EntryForm({
  onSubmit, initial, options, onCancel,
  manifestNumbers, onSaveManifestNumber,
}: {
  onSubmit: (e: Entry) => void;
  initial?: Partial<Entry>;
  options: AppOptions;
  onCancel?: () => void;
  manifestNumbers: ManifestNumberMap;
  onSaveManifestNumber: (type: string, num: number) => void;
}) {
  const narrow = useIsNarrow();
  const editingId = initial?.id;
  const [unidade, setUnidade] = useState<string>(initial?.unidade ?? options.UNIDADES[0] ?? "");
  const [atividade, setAtividade] = useState<string>(initial?.atividade ?? "");
  const [manifestacao, setManifestacao] = useState<string>(initial?.manifestacao ?? "");
  const [manifestacaoNumero, setManifestacaoNumero] = useState<number | undefined>(initial?.manifestacaoNumero);
  const [comQuem, setComQuem] = useState<string[]>(initial?.comQuem ?? []);
  const [duracao, setDuracao] = useState<string>(initial?.duracao ?? options.DURATIONS[0] ?? "");
  const [dificuldade, setDificuldade] = useState<Entry["dificuldade"]>(initial?.dificuldade ?? "");
  const [urgente, setUrgente] = useState<boolean>(!!initial?.urgente);
  const [data, setData] = useState<string>(initial?.data ?? todayISO());
  const [hora, setHora] = useState<string>(initial?.hora ?? nowRoundedHHMM(5));
  const { isCapturing, audioData, transcript, setTranscript, startCapture, stopCapture, clearAudio } =
    useSpeechCapture(initial?.observacoes ?? "");
  const [initialAudio] = useState(initial?.observacoesAudio);

  function handleAtividade(v: string) {
    setAtividade(v);
    if (v) { setManifestacao(""); setManifestacaoNumero(undefined); }
  }
  function handleManifestacao(v: string) {
    setManifestacao(v);
    if (v) {
      setAtividade(""); setComQuem([]);
      const last = manifestNumbers[v] ?? 0;
      setManifestacaoNumero((last || 0) + 1);
    } else { setManifestacaoNumero(undefined); }
  }
  function numberOptionsFor(manif: string) {
    const last = manifestNumbers[manif] ?? 0;
    const start = Math.max(1, (last || 1) - 20);
    const end = (last || 0) + 200;
    const arr: number[] = []; for (let n = start; n <= end; n++) arr.push(n);
    return arr;
  }
  function submit() {
    if (!atividade && !manifestacao) { alert("Preencha Atividade OU Manifestação."); return; }
    if (atividade && (comQuem.filter(Boolean).length === 0)) { alert('Informe pelo menos 1 ator em "Com quem".'); return; }
    if (manifestacao && !manifestacaoNumero) { alert("Informe o número da Manifestação."); return; }
    const e: Entry = {
      id: editingId ?? crypto.randomUUID(),
      unidade, atividade, manifestacao, manifestacaoNumero,
      comQuem: comQuem.filter(Boolean).slice(0, 3),
      duracao, dificuldade, urgente, data, hora,
      observacoes: transcript,
      observacoesAudio: audioData ?? initialAudio,
    };
    if (manifestacao && manifestacaoNumero) onSaveManifestNumber(manifestacao, manifestacaoNumero);
    onSubmit(e);
  }
  const row2cols = { display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: 12 } as React.CSSProperties;
  const atividadeLocked = !!manifestacao;
  const manifestacaoLocked = !!atividade;
  const currentAudioData = audioData ?? initialAudio;

  return (
    <Section title={editingId ? "Editar registro" : "Novo registro"}>
      <Row label="Unidade">
        <select value={unidade} onChange={(e) => setUnidade(e.target.value)} style={STYLES.getSelectStyle()}>
          {options.UNIDADES.map((u) => (<option key={u} value={u}>{u}</option>))}
        </select>
      </Row>

      <Row label="Atividade">
        <LockableSelect disabled={atividadeLocked} title={atividadeLocked ? "Bloqueado: há uma Manifestação selecionada" : ""}>
          <select
            value={atividade} onChange={(e) => handleAtividade(e.target.value)}
            disabled={atividadeLocked} style={STYLES.getSelectStyle(atividadeLocked)}
          >
            <option value="">— Selecione —</option>
            {options.ATIVIDADES.map((a) => (<option key={a} value={a}>{a}</option>))}
          </select>
        </LockableSelect>
      </Row>

      <Row label="Manifestação">
        <LockableSelect disabled={manifestacaoLocked} title={manifestacaoLocked ? "Bloqueado: há uma Atividade selecionada" : ""}>
          <select
            value={manifestacao} onChange={(e) => handleManifestacao(e.target.value)}
            disabled={manifestacaoLocked} style={STYLES.getSelectStyle(manifestacaoLocked)}
          >
            <option value="">— Selecione —</option>
            {options.MANIFESTACOES.map((m) => (<option key={m} value={m}>{m}</option>))}
          </select>
        </LockableSelect>
      </Row>

      {manifestacao && (
        <Row label={`Nº ${manifestacao}`}>
          <select
            value={manifestacaoNumero ?? ""} onChange={(e) => setManifestacaoNumero(Number(e.target.value) || undefined)}
            style={STYLES.getSelectStyle()}
          >
            <option value="">{`— Selecione o nº da ${manifestacao} —`}</option>
            {numberOptionsFor(manifestacao).map((n) => (<option key={n} value={n}>{n}</option>))}
          </select>
          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 6 }}>
            Sugerido: {(manifestNumbers[manifestacao] ?? 0) + 1 || 1}.
          </div>
        </Row>
      )}

      {atividade && (
        <Row label="Com quem (até 3)">
          <ComQuemTriple value={comQuem} onChange={setComQuem} options={options.COM_QUEM} />
        </Row>
      )}

      <Row label="Duração">
        <select value={duracao} onChange={(e) => setDuracao(e.target.value)} style={STYLES.getSelectStyle()}>
          {options.DURATIONS.map((d) => (<option key={d} value={d}>{d}</option>))}
        </select>
      </Row>

      <Row label="Dificuldade">
        <select
          value={dificuldade} onChange={(e) => setDificuldade(e.target.value as Entry["dificuldade"])}
          style={STYLES.getSelectStyle()}
        >
          <option value="">— Selecione —</option>
          <option value="Baixa">Baixa</option>
          <option value="Média">Média</option>
          <option value="Alta">Alta</option>
          <option value="Altíssima">Altíssima</option>
        </select>
      </Row>

      <Row label="Urgente">
        <label style={{ display: "inline-flex", alignItems: "center", gap: 10, color: "var(--text)" }}>
          <input type="checkbox" checked={urgente} onChange={(e) => setUrgente(e.target.checked)} />
          <span>Marcar como urgente</span>
        </label>
      </Row>

      <div style={row2cols}>
        <Row label="Data">
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} style={STYLES.input} />
        </Row>
        <Row label="Hora">
          <select value={hora} onChange={(e) => setHora(e.target.value)} style={STYLES.getSelectStyle()}>
            {HORAS.map((h) => (<option key={h} value={h}>{h}</option>))}
          </select>
        </Row>
      </div>

      <Row label="Observações (texto/voz)">
        <div style={{ display: "grid", gap: 10 }}>
          <div style={{ position: "relative" }}>
            <textarea
              placeholder="Digite ou toque no microfone; a transcrição entra aqui"
              value={transcript} onChange={(e) => setTranscript(e.target.value)}
              style={STYLES.textArea}
            />
            <div style={{ position: "absolute", right: 10, bottom: 10 }}>
              <MicButton capturing={isCapturing} onStart={startCapture} onStop={stopCapture} />
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", color: "var(--muted)" }}>
            {isCapturing ? (
              <span style={{ fontSize: 12, color: "var(--danger-1)" }}>Gravando…</span>
            ) : (
              <span style={{ fontSize: 12 }}>Toque no microfone para ditar.</span>
            )}
            {(currentAudioData) && (
              <>
                <audio src={currentAudioData} controls style={{ height: 36 }} />
                <button onClick={clearAudio} style={STYLES.btn.ghost}>Remover áudio</button>
              </>
            )}
          </div>
        </div>
      </Row>

      <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap", justifyContent: "flex-end" }}>
        {onCancel && <button onClick={onCancel} style={STYLES.btn.ghost}>Cancelar</button>}
        <button onClick={submit} style={STYLES.btn.primary}>{editingId ? "Salvar" : "Registrar"}</button>
      </div>
    </Section>
  );
}

/**
 * ===================================================================
 * 10. APP
 * ===================================================================
 */
export default function App() {
  const { entries, upsertEntry, removeEntry } = useEntries();
  const { opts, setOpts, addOption, removeOption } = useOptions();
  const { manifestNumbers, saveManifestNumber } = useManifestNumbers();
  const narrow = useIsNarrow();
  const [editing, setEditing] = useState<Entry | null>(null);
  const [query, setQuery] = useState("");

  function handleUpsert(entry: Entry) { upsertEntry(entry); setEditing(null); }
  function handleRemove(id: string) { if (window.confirm("Tem certeza que deseja excluir este registro?")) removeEntry(id); }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) =>
      [e.atividade, e.manifestacao, (e.manifestacaoNumero ?? "").toString(),
        e.comQuem.join(", "), e.observacoes || "", e.unidade, e.data, e.hora,
      ].join(" ").toLowerCase().includes(q)
    );
  }, [entries, query]);

  function handleImportOptions(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        const merged = { ...DEFAULT_OPTIONS, ...data };
        setOpts(merged as AppOptions);
        alert("Opções atualizadas.");
      } catch (e: any) {
        alert(`Falha ao importar opções: ${e?.message || e}`);
      }
    };
    reader.readAsText(file); ev.target.value = "";
  }

  return (
    <div style={{ minHeight: "100dvh", position: "relative", background: "var(--bg)" }}>
      <ThemeStyles />
      <BackgroundBlobs />

      <div style={{
        maxWidth: 980, margin: "0 auto",
        padding: narrow ? 12 : 20, paddingBottom: 90,
        display: "grid", gap: 16,
      }}>
        <header
          style={{
            display: "flex", alignItems: narrow ? "flex-start" : "center",
            flexDirection: narrow ? "column" : "row",
            justifyContent: "space-between", gap: 12,
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: 28, fontWeight: 900, letterSpacing: 0.2, color: "var(--text)" }}>
              RAC Mobile
            </h1>
            <div style={{ fontSize: 12, color: "var(--muted)" }}>
              Coleta diária simples • 100% local (offline)
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, width: narrow ? "100%" : "auto", flexWrap: "wrap" }}>
            <button onClick={() => exportEntriesCSV(filtered)} style={{ ...STYLES.btn.outline, flex: narrow ? 1 : "initial" }}>
              Exportar CSV
            </button>
            <button onClick={() => exportEntriesJSON(entries)} style={{ ...STYLES.btn.outline, flex: narrow ? 1 : "initial" }}>
              Backup
            </button>
            <label style={STYLES.btn.ghost}>
              <input type="file" accept="application/json" style={{ display: "none" }} onChange={handleImportOptions} />
              Importar opções
            </label>
          </div>
        </header>

        {!editing ? (
          <EntryForm
            onSubmit={handleUpsert}
            options={opts}
            manifestNumbers={manifestNumbers}
            onSaveManifestNumber={saveManifestNumber}
          />
        ) : (
          <EntryForm
            onSubmit={handleUpsert}
            options={opts}
            initial={editing}
            onCancel={() => setEditing(null)}
            manifestNumbers={manifestNumbers}
            onSaveManifestNumber={saveManifestNumber}
          />
        )}

        <Section title="Lista">
          <div style={{ display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr auto", gap: 8, marginBottom: 10 }}>
            <input
              value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por atividade, manifestação, nº, com quem, unidade, data/hora ou observação"
              style={STYLES.input}
            />
            <button onClick={() => setQuery("")} style={STYLES.btn.ghost} title="Limpar busca">Limpar</button>
          </div>
          <div style={{ display: "grid", gap: 10 }}>
            {filtered.map((e) => (
              <ListRow key={e.id} e={e} onEdit={setEditing} onDelete={handleRemove} />
            ))}
            {filtered.length === 0 && (
              <div style={{ textAlign: "center", color: "var(--muted)", fontSize: 13, padding: 24 }}>
                Nenhum registro encontrado.
              </div>
            )}
          </div>
        </Section>

        <Summary entries={filtered} />

        <Section title="Configurar listas">
          {(
            [
              ["UNIDADES", "Unidades"], ["ATIVIDADES", "Atividades"],
              ["MANIFESTACOES", "Manifestações"], ["COM_QUEM", "Com quem"],
              ["DURATIONS", "Durações"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} style={{ marginBottom: 16 }}>
              <div style={{ marginBottom: 6, fontSize: 14, fontWeight: 800, color: "var(--text)" }}>{label}</div>
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input
                  id={`add-opt-${key}`} placeholder={`Adicionar em ${label}`}
                  style={{ ...STYLES.input, flex: 1 }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && e.currentTarget.value.trim()) {
                      addOption(key as keyof AppOptions, e.currentTarget.value);
                      e.currentTarget.value = "";
                    }
                  }}
                />
                <button
                  onClick={() => {
                    const input = document.getElementById(`add-opt-${key}`) as HTMLInputElement;
                    if (input && input.value.trim()) {
                      addOption(key as keyof AppOptions, input.value);
                      input.value = "";
                    }
                  }}
                  style={STYLES.btn.primary}
                >
                  Adicionar
                </button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {opts[key].map((v: string) => (
                  <span key={v} style={{
                    fontSize: 13, background: "var(--surface)",
                    padding: "6px 10px", borderRadius: 999,
                    display: "inline-flex", alignItems: "center", gap: 8,
                    border: "1px solid var(--border)",
                    color: "var(--text)",
                  }}>
                    {v}
                    <button
                      onClick={() => removeOption(key as keyof AppOptions, v)}
                      style={{ border: "none", background: "transparent", color: "var(--muted)", cursor: "pointer" }}
                      title="Remover"
                    > × </button>
                  </span>
                ))}
              </div>
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
            <button onClick={() => exportOptionsJSON(opts)} style={STYLES.btn.outline}>
              Exportar opções
            </button>
          </div>
        </Section>

        <footer style={{ textAlign: "center", fontSize: 12, color: "var(--muted)" }}>
          Versão local • Adicione à tela inicial do celular
        </footer>
      </div>
    </div>
  );
}
