export const dataUrlToBlob = (dataUrl: string): Blob => {
  const parts = dataUrl.split(",");
  const mime = parts[0].match(/:(.*?);/)?.[1] || "image/png";
  const bstr = atob(parts[1]);
  let n = bstr.length;
  const u8arr = new Uint8Array(n);
  while (n--) {
    u8arr[n] = bstr.charCodeAt(n);
  }
  return new Blob([u8arr], { type: mime });
};

export const safeOpenInNewTab = (url: string) => {
  try {
    if (url.startsWith("data:")) {
      const blob = dataUrlToBlob(url);
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, "_blank");
      if (!win) {
        window.location.href = blobUrl;
      }
    } else {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  } catch (err) {
    console.error("Failed to open image in new tab:", err);
  }
};

export const safeDownloadAttachment = (url: string, filename = "attachment") => {
  try {
    if (url.startsWith("data:")) {
      const blob = dataUrlToBlob(url);
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
    } else {
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  } catch (err) {
    console.error("Failed to download attachment:", err);
  }
};

export interface ChatFileAttachmentDraft {
  type: "image" | "file" | "audio";
  url: string;
  name: string;
  size: number;
  mimeType: string;
}

const MAX_CHAT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB per file safety cap

export const readChatFilesAsAttachments = async (
  fileList: FileList | File[]
): Promise<{ attachments: ChatFileAttachmentDraft[]; rejectedNames: string[] }> => {
  const files = Array.from(fileList || []);
  const attachments: ChatFileAttachmentDraft[] = [];
  const rejectedNames: string[] = [];

  for (const file of files) {
    if (file.size > MAX_CHAT_FILE_BYTES) {
      rejectedNames.push(file.name);
      continue;
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("File read failed"));
      reader.readAsDataURL(file);
    }).catch(() => "");

    if (!dataUrl) {
      rejectedNames.push(file.name);
      continue;
    }

    let type: "image" | "file" | "audio" = "file";
    if (file.type.startsWith("image/")) {
      type = "image";
    } else if (file.type.startsWith("audio/")) {
      type = "audio";
    }

    attachments.push({
      type,
      url: dataUrl,
      name: file.name || `document-${Date.now()}`,
      size: file.size,
      mimeType: file.type || "application/octet-stream",
    });
  }

  return { attachments, rejectedNames };
};
