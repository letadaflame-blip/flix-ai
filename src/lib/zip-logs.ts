import "server-only";

import { inflateRawSync } from "node:zlib";

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;
const MAX_ARCHIVE_BYTES = 20 * 1024 * 1024;
const MAX_LOG_BYTES = 3 * 1024 * 1024;

export function extractTextLogs(archive: Buffer) {
  if (archive.length > MAX_ARCHIVE_BYTES) throw new Error("Log archive exceeds the download limit.");
  let endOffset = -1;
  for (let offset = archive.length - 22; offset >= Math.max(0, archive.length - 65_557); offset -= 1) {
    if (archive.readUInt32LE(offset) === END_OF_CENTRAL_DIRECTORY) {
      endOffset = offset;
      break;
    }
  }
  if (endOffset < 0) throw new Error("GitHub returned an invalid log archive.");

  const entries = archive.readUInt16LE(endOffset + 10);
  let offset = archive.readUInt32LE(endOffset + 16);
  const logs: string[] = [];
  let totalBytes = 0;
  for (let index = 0; index < entries; index += 1) {
    if (archive.readUInt32LE(offset) !== CENTRAL_DIRECTORY_ENTRY) {
      throw new Error("GitHub returned a malformed log archive.");
    }
    const method = archive.readUInt16LE(offset + 10);
    const compressedSize = archive.readUInt32LE(offset + 20);
    const uncompressedSize = archive.readUInt32LE(offset + 24);
    const nameLength = archive.readUInt16LE(offset + 28);
    const extraLength = archive.readUInt16LE(offset + 30);
    const commentLength = archive.readUInt16LE(offset + 32);
    const localOffset = archive.readUInt32LE(offset + 42);
    const name = archive.toString("utf8", offset + 46, offset + 46 + nameLength);
    offset += 46 + nameLength + extraLength + commentLength;

    if (!name.endsWith(".txt") || uncompressedSize === 0) continue;
    if (uncompressedSize > MAX_LOG_BYTES || totalBytes + uncompressedSize > MAX_LOG_BYTES) {
      throw new Error("Workflow logs exceed the display limit.");
    }
    if (archive.readUInt32LE(localOffset) !== LOCAL_FILE_HEADER) {
      throw new Error("GitHub returned a malformed log entry.");
    }
    const localNameLength = archive.readUInt16LE(localOffset + 26);
    const localExtraLength = archive.readUInt16LE(localOffset + 28);
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = archive.subarray(dataOffset, dataOffset + compressedSize);
    let content: Buffer;
    if (method === 0) content = compressed;
    else if (method === 8) content = inflateRawSync(compressed, { maxOutputLength: MAX_LOG_BYTES });
    else continue;
    if (content.length > MAX_LOG_BYTES || totalBytes + content.length > MAX_LOG_BYTES) {
      throw new Error("Workflow logs exceed the display limit.");
    }
    totalBytes += content.length;
    logs.push(`===== ${name} =====\n${content.toString("utf8")}`);
  }
  if (logs.length === 0) throw new Error("No text logs are available for this workflow job.");
  return logs.join("\n\n")
    .replace(/\r\n/g, "\n")
    .replace(/((?:password|token|secret|authkey)\s*[:=]\s*)[^\s"'|]+/gi, "$1[REDACTED]")
    .replace(/\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g, "[REDACTED_GITHUB_TOKEN]")
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "[REDACTED_AWS_KEY]");
}
