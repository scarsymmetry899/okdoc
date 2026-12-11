import crypto from "node:crypto";
import dns from "node:dns";
import { promises as fs } from "fs";
import path from "path";
import { MongoClient } from "mongodb";
import { createSeedCases, DEFAULT_CLINIC_NAME, DEFAULT_DOCTOR_NAME, DEFAULT_TIMINGS } from "./seed-data";
import { freshShareExpiry } from "./share-link";
import { Language, PatientCase } from "./types";

const DATA_FILE = path.join(process.cwd(), "data", "okdoc-store.json");

// Global in-memory fallback cache (also keeps dev HMR warm)
const globalForStore = globalThis as typeof globalThis & {
  __okdocMemoryCases?: PatientCase[];
  __okdocMongoClient?: MongoClient;
  __okdocMongoRetryAfter?: number;
};

function normalizeMongoUri(raw?: string): string | null {
  const trimmed = raw?.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) return null;
  if (trimmed.startsWith("mongodb://") || trimmed.startsWith("mongodb+srv://")) {
    return trimmed;
  }
  // If user accidentally pasted a mongosh command containing mongodb+srv://... inside quotes
  const match = trimmed.match(/mongodb(?:\+srv)?:\/\/[^\s"']+/);
  if (match && !match[0].includes("<") && match[0].includes("@")) {
    return match[0];
  }
  return null;
}

async function resolveSrvUriViaGoogleDns(srvUri: string): Promise<string | null> {
  try {
    const parsed = new URL(srvUri);
    const host = parsed.hostname;
    const resolver = new dns.promises.Resolver();
    resolver.setServers(["8.8.8.8", "1.1.1.1"]);

    const [srvRecords, txtRecords] = await Promise.all([
      resolver.resolveSrv(`_mongodb._tcp.${host}`),
      resolver.resolveTxt(host).catch(() => [] as string[][]),
    ]);
    if (!srvRecords.length) return null;

    const hosts = srvRecords.map((r) => `${r.name}:${r.port}`).join(",");
    const params = new URLSearchParams(parsed.searchParams);
    for (const chunks of txtRecords) {
      const txtParams = new URLSearchParams(chunks.join(""));
      txtParams.forEach((v, k) => {
        if (!params.has(k)) params.set(k, v);
      });
    }
    if (!params.has("tls") && !params.has("ssl")) {
      params.set("tls", "true");
    }
    const auth = parsed.username
      ? `${parsed.username}:${parsed.password}@`
      : "";
    const dbPath = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname : "/";
    return `mongodb://${auth}${hosts}${dbPath}?${params.toString()}`;
  } catch {
    return null;
  }
}

export function isDemoSeedCaseId(id?: string | null): boolean {
  return (
    id === "case-ramesh-kumar" ||
    id === "case-lakshmi-devi" ||
    id === "case-ananya-sharma" ||
    Boolean(id && id.startsWith("case-demo-"))
  );
}

export async function getMongoDatabase() {
  if (
    globalForStore.__okdocMongoRetryAfter &&
    Date.now() < globalForStore.__okdocMongoRetryAfter
  ) {
    return null;
  }

  const uri = normalizeMongoUri(process.env.MONGODB_URI);
  if (!uri) {
    if (process.env.MONGODB_URI?.trim()) {
      console.warn(
        "MONGODB_URI is not a valid mongodb:// or mongodb+srv:// connection string. Using local/in-memory fallback."
      );
    }
    globalForStore.__okdocMongoRetryAfter = Date.now() + 120_000;
    return null;
  }

  const connectWithUri = async (targetUri: string) => {
    const client = new MongoClient(targetUri, {
      serverSelectionTimeoutMS: 5000,
    });
    await client.connect();
    return client;
  };

  try {
    if (!globalForStore.__okdocMongoClient) {
      try {
        globalForStore.__okdocMongoClient = await connectWithUri(uri);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (uri.startsWith("mongodb+srv://") && msg.includes("querySrv")) {
          const standardUri = await resolveSrvUriViaGoogleDns(uri);
          if (!standardUri) throw err;
          globalForStore.__okdocMongoClient = await connectWithUri(standardUri);
        } else {
          throw err;
        }
      }
    }
    const dbName = process.env.MONGODB_DB?.trim() || "okdoc";
    return globalForStore.__okdocMongoClient.db(dbName);
  } catch (err) {
    console.warn("MongoDB connection failed, using local store for 2m:", err);
    globalForStore.__okdocMongoClient = undefined;
    globalForStore.__okdocMongoRetryAfter = Date.now() + 120_000;
    return null;
  }
}

async function getMongoCollection() {
  const db = await getMongoDatabase();
  return db ? db.collection<PatientCase>("cases") : null;
}

async function readLocalCases(): Promise<PatientCase[]> {
  // Prefer the JSON file. Next.js can serve the page and the API from
  // different workers, and a worker-local memory cache would hide a save
  // that another worker already wrote to disk.
  try {
    const raw = await fs.readFile(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as PatientCase[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      globalForStore.__okdocMemoryCases = parsed;
      return parsed;
    }
  } catch {
    // File does not exist yet or the filesystem is read-only.
  }

  if (globalForStore.__okdocMemoryCases?.length) {
    return globalForStore.__okdocMemoryCases;
  }

  const seeded = createSeedCases();
  globalForStore.__okdocMemoryCases = seeded;
  await writeLocalCases(seeded);
  return seeded;
}

async function writeLocalCases(cases: PatientCase[]): Promise<void> {
  globalForStore.__okdocMemoryCases = cases;
  try {
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(cases, null, 2), "utf-8");
  } catch {
    // Ignore on read-only serverless filesystems (in-memory store still holds state)
  }
}

export async function listCases(): Promise<PatientCase[]> {
  const col = await getMongoCollection();
  if (col) {
    const docs = await col.find({}, { projection: { _id: 0 } }).toArray();
    if (docs.length === 0) {
      const seeded = createSeedCases();
      await col.insertMany(seeded.map((s) => ({ ...s })));
      return seeded;
    }
    return docs.sort(
      (a, b) =>
        new Date(b.lastActivityAt).getTime() -
        new Date(a.lastActivityAt).getTime()
    );
  }

  const local = await readLocalCases();
  return [...local].sort(
    (a, b) =>
      new Date(b.lastActivityAt).getTime() -
      new Date(a.lastActivityAt).getTime()
  );
}

async function seedMongoIfEmpty(
  col: NonNullable<Awaited<ReturnType<typeof getMongoCollection>>>
): Promise<void> {
  const count = await col.estimatedDocumentCount();
  if (count > 0) return;
  const seeded = createSeedCases();
  await col.insertMany(seeded.map((item) => ({ ...item })));
}

export async function getCaseById(id: string): Promise<PatientCase | null> {
  const col = await getMongoCollection();
  if (col) {
    await seedMongoIfEmpty(col);
    return col.findOne({ id }, { projection: { _id: 0 } });
  }
  const local = await readLocalCases();
  return local.find((item) => item.id === id) ?? null;
}

export async function getCaseByShareToken(
  token: string
): Promise<PatientCase | null> {
  const col = await getMongoCollection();
  if (col) {
    await seedMongoIfEmpty(col);
    return col.findOne({ shareToken: token }, { projection: { _id: 0 } });
  }
  const local = await readLocalCases();
  return local.find((item) => item.shareToken === token) ?? null;
}

export async function saveCase(updated: PatientCase): Promise<PatientCase> {
  const col = await getMongoCollection();
  if (col) {
    await col.updateOne(
      { id: updated.id },
      { $set: updated },
      { upsert: true }
    );
    return updated;
  }

  const cases = await readLocalCases();
  const idx = cases.findIndex((c) => c.id === updated.id);
  const next = [...cases];
  if (idx >= 0) {
    next[idx] = updated;
  } else {
    next.unshift(updated);
  }
  await writeLocalCases(next);
  return updated;
}

export interface CreateCaseInput {
  name: string;
  age: number;
  gender: "M" | "F" | "Other";
  preferredLanguage: Language;
  phone: string;
  email?: string;
  telegramChatId?: string;
  visitType: "teleconsult" | "opd";
  availableTimings?: string;
  initialComplaint?: string;
}

export async function createNewCase(
  input: CreateCaseInput
): Promise<PatientCase> {
  const now = new Date().toISOString();
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  const suffix = crypto.randomBytes(3).toString("hex");
  const tokenSecret = crypto.randomBytes(12).toString("base64url");

  const newCase: PatientCase = {
    id: `case-${slug || "patient"}-${suffix}`,
    shareToken: `${slug ? `${slug.slice(0, 12)}-` : ""}${tokenSecret}`,
    name: input.name.trim(),
    age: Number(input.age) || 35,
    gender: input.gender || "M",
    preferredLanguage: input.preferredLanguage || "en",
    phone: input.phone.trim() || "+91 98000 00000",
    email: input.email?.trim() || "",
    telegramChatId: input.telegramChatId?.trim() || "",
    visitType: input.visitType || "opd",
    doctorName: DEFAULT_DOCTOR_NAME,
    clinicName: DEFAULT_CLINIC_NAME,
    availableTimings: input.availableTimings?.trim() || DEFAULT_TIMINGS,
    status: "needs_reply",
    lastActivityAt: now,
    lastPreview:
      input.initialComplaint?.trim() ||
      `New ${input.visitType === "teleconsult" ? "tele-consult" : "OPD"} case opened`,
    sampleDictations: [
      {
        label: "Sample OPD Dictation",
        text: `${input.name} presented for ${input.visitType === "teleconsult" ? "tele-consult" : "OPD"} review. Mild viral fever and throat irritation for 2 days, vitals stable. Tab. Dolo 650 mg SOS after food for fever, Tab. Montair LC 0-0-1 at night for 5 days, warm saline gargles twice daily. Follow up in 3 days during OPD 10 AM to 1:30 PM if symptoms persist. Red flags: high fever above 102F, breathing difficulty, severe weakness.`,
      },
    ],
    attachments: [],
    messages: input.initialComplaint?.trim()
      ? [
          {
            id: `msg-${Date.now()}`,
            sender: "patient",
            text: input.initialComplaint.trim(),
            sentAt: now,
            channel: "portal",
          },
        ]
      : [],
    visits: [],
    shareExpiresAt: freshShareExpiry(),
  };

  return saveCase(newCase);
}

export async function deleteCaseById(id: string): Promise<boolean> {
  const col = await getMongoCollection();
  if (col) {
    const res = await col.deleteOne({ id });
    return res.deletedCount > 0;
  }

  const cases = await readLocalCases();
  const next = cases.filter((c) => c.id !== id);
  if (next.length === cases.length) return false;
  await writeLocalCases(next);
  return true;
}

export async function resetSeedStore(): Promise<PatientCase[]> {
  const seeded = createSeedCases();
  const db = await getMongoDatabase();
  if (db) {
    const col = db.collection<PatientCase>("cases");
    await col.deleteMany({});
    await col.insertMany(seeded.map((s) => ({ ...s })));
    await db
      .collection("rate_limits")
      .deleteMany({ key: /^patient-(?:upload|msg|analyze|transcribe)/ });
    return seeded;
  }
  await writeLocalCases(seeded);
  return seeded;
}
