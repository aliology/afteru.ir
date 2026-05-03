import type { FastifyRequest } from "fastify";
import type { Readable } from "node:stream";

export interface ParsedMultipartFile {
  content: Buffer;
  contentType: string;
  fieldName: string;
  filename: string;
}

export interface ParsedMultipartFormData {
  fields: Record<string, string>;
  files: Record<string, ParsedMultipartFile>;
}

function isReadableStream(value: unknown): value is Readable {
  return !!value && typeof value === "object" && typeof (value as Readable).on === "function";
}

function parseBoundary(contentType: string) {
  const match = /(?:^|;)\s*boundary=(?:"([^"]+)"|([^;]+))/iu.exec(contentType);
  return String(match?.[1] || match?.[2] || "").trim();
}

function parseHeaderValueParameter(value: string, parameterName: string) {
  const expression = new RegExp(`${parameterName}=(?:"([^"]*)"|([^;]*))`, "iu");
  const match = expression.exec(value);
  return String(match?.[1] || match?.[2] || "").trim();
}

function readStreamToBuffer(stream: Readable) {
  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    stream.on("error", reject);
    stream.on("end", () => {
      resolve(Buffer.concat(chunks));
    });
  });
}

function trimPartBodySuffix(partBody: Buffer) {
  if (partBody.length >= 2 && partBody[partBody.length - 2] === 13 && partBody[partBody.length - 1] === 10) {
    return partBody.subarray(0, partBody.length - 2);
  }

  return partBody;
}

export function parseMultipartFormDataBuffer(contentType: string, body: Buffer): ParsedMultipartFormData {
  const boundary = parseBoundary(contentType);
  if (boundary === "") {
    throw new Error("REQUEST");
  }

  const delimiter = Buffer.from(`--${boundary}`, "utf8");
  const fields: Record<string, string> = {};
  const files: Record<string, ParsedMultipartFile> = {};
  let cursor = body.indexOf(delimiter);

  while (cursor >= 0) {
    cursor += delimiter.length;
    if (body[cursor] === 45 && body[cursor + 1] === 45) {
      break;
    }
    if (body[cursor] === 13 && body[cursor + 1] === 10) {
      cursor += 2;
    }

    const nextDelimiter = body.indexOf(delimiter, cursor);
    if (nextDelimiter < 0) {
      break;
    }

    const part = body.subarray(cursor, nextDelimiter);
    cursor = nextDelimiter;

    const headerEnd = part.indexOf(Buffer.from("\r\n\r\n", "utf8"));
    if (headerEnd < 0) {
      continue;
    }

    const headers = part.subarray(0, headerEnd).toString("latin1").split(/\r\n/u);
    const headerMap = new Map<string, string>();
    headers.forEach((headerLine) => {
      const separator = headerLine.indexOf(":");
      if (separator <= 0) {
        return;
      }
      headerMap.set(headerLine.slice(0, separator).trim().toLowerCase(), headerLine.slice(separator + 1).trim());
    });

    const disposition = headerMap.get("content-disposition") || "";
    const fieldName = parseHeaderValueParameter(disposition, "name");
    if (fieldName === "") {
      continue;
    }

    const content = trimPartBodySuffix(part.subarray(headerEnd + 4));
    const filename = parseHeaderValueParameter(disposition, "filename");
    if (filename !== "") {
      files[fieldName] = {
        content,
        contentType: (headerMap.get("content-type") || "").trim().toLowerCase(),
        fieldName,
        filename
      };
    } else {
      fields[fieldName] = content.toString("utf8");
    }
  }

  return {
    fields,
    files
  };
}

export async function parseMultipartFormDataRequest(request: FastifyRequest): Promise<ParsedMultipartFormData> {
  const contentType = String(request.headers["content-type"] || "");
  const requestBody = isReadableStream(request.body) ? request.body : request.raw;
  return parseMultipartFormDataBuffer(contentType, await readStreamToBuffer(requestBody));
}
