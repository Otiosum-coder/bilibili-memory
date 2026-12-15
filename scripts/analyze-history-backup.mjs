import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const formatSize = (bytes) =>
  `${(bytes / 1024 / 1024).toFixed(2)} MiB (${bytes.toLocaleString()} bytes)`;

export const analyzeBackupText = (text) => {
  const data = JSON.parse(text);
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("备份顶层必须是 JSON 对象");
  }

  const sourceBytes = Buffer.byteLength(text, "utf8");
  const compactJson = JSON.stringify(data);
  const compactBytes = Buffer.byteLength(compactJson, "utf8");
  const fields = Object.entries(data)
    .map(([key, value]) => ({
      key,
      bytes: Buffer.byteLength(`${JSON.stringify(key)}:${JSON.stringify(value)}`, "utf8"),
      arrayCount: Array.isArray(value) ? value.length : null,
    }))
    .sort((left, right) => right.bytes - left.bytes);

  return {
    sourceBytes,
    compactBytes,
    fields,
  };
};

const printAnalysis = (filePath, analysis) => {
  const { sourceBytes, compactBytes, fields } = analysis;
  const difference = sourceBytes - compactBytes;
  const differencePercent = sourceBytes
    ? `${((difference / sourceBytes) * 100).toFixed(1)}%`
    : "0.0%";

  console.log(`备份文件：${basename(filePath)}`);
  console.log(`原文件：${formatSize(sourceBytes)}`);
  console.log(`紧凑 JSON：${formatSize(compactBytes)}`);
  console.log(
    difference >= 0
      ? `格式化差额：${formatSize(difference)}（约 ${differencePercent}）`
      : `重序列化后增加：${formatSize(-difference)}（约 ${Math.abs(Number.parseFloat(differencePercent))}%）`,
  );
  console.log("字段体积（按紧凑 JSON 字节估算）：");

  for (const field of fields) {
    const percent = compactBytes ? ((field.bytes / compactBytes) * 100).toFixed(1) : "0.0";
    const count = field.arrayCount === null ? "" : `，${field.arrayCount.toLocaleString()} 条`;
    console.log(`- ${field.key}: ${formatSize(field.bytes)}（${percent}%）${count}`);
  }
};

const run = async () => {
  const [inputPath, ...extraArgs] = process.argv.slice(2);
  if (!inputPath || extraArgs.length > 0) {
    throw new Error("用法：node scripts/analyze-history-backup.mjs <备份.json>");
  }

  const filePath = resolve(inputPath);
  const text = await readFile(filePath, "utf8");
  printAnalysis(filePath, analyzeBackupText(text));
};

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? "")).href) {
  run().catch((error) => {
    console.error(`分析失败：${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
