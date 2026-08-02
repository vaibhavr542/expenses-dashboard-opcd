import { Readable } from "node:stream";
import { google, drive_v3 } from "googleapis";
import { getDriveFolderId, getGoogleAuth } from "./google-auth";

let driveClient: drive_v3.Drive | null = null;

function getDrive(): drive_v3.Drive {
  if (!driveClient) {
    driveClient = google.drive({ version: "v3", auth: getGoogleAuth() });
  }
  return driveClient;
}

export interface UploadBillResult {
  fileId: string;
  webViewLink: string;
  webContentLink?: string | null;
  name: string;
}

/**
 * Upload a bill file to the shared OPCD Bills Drive folder.
 * Returns a Drive view link to store in the Expenses sheet.
 */
export async function uploadBillFile(
  file: Buffer | Uint8Array,
  options: {
    fileName: string;
    mimeType: string;
  }
): Promise<UploadBillResult> {
  const drive = getDrive();
  const folderId = getDriveFolderId();

  const buffer = Buffer.isBuffer(file) ? file : Buffer.from(file);
  const stream = Readable.from(buffer);

  const created = await drive.files.create({
    requestBody: {
      name: options.fileName,
      parents: [folderId],
    },
    media: {
      mimeType: options.mimeType || "application/octet-stream",
      body: stream,
    },
    fields: "id, name, webViewLink, webContentLink",
    supportsAllDrives: true,
  });

  const fileId = created.data.id;
  if (!fileId) {
    throw new Error("Drive upload succeeded but no file ID was returned.");
  }

  // Anyone with the link can view — fine for an internal small-team tool.
  try {
    await drive.permissions.create({
      fileId,
      requestBody: {
        role: "reader",
        type: "anyone",
      },
      supportsAllDrives: true,
    });
  } catch {
    // Folder may already grant access to the team; link still usable.
  }

  const meta = await drive.files.get({
    fileId,
    fields: "id, name, webViewLink, webContentLink",
    supportsAllDrives: true,
  });

  const webViewLink =
    meta.data.webViewLink ||
    `https://drive.google.com/file/d/${fileId}/view`;

  return {
    fileId,
    webViewLink,
    webContentLink: meta.data.webContentLink,
    name: meta.data.name || options.fileName,
  };
}
