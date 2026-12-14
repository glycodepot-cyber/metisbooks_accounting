import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export interface LocalFileInput {
  originalname?: string;
  buffer: Buffer;
}

const getFileExtension = (filename: string): string => {
  return path.extname(filename);
};

export const saveLocally = async (file: LocalFileInput): Promise<string> => {
  const dirPath = path.resolve(process.cwd(), "views/assets");
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }

  const randomId = randomUUID();
  const fileExtension = getFileExtension(file?.originalname || "file.pdf");
  const imagePath = path.join(dirPath, `${randomId}${fileExtension}`);

  fs.writeFileSync(imagePath, file.buffer);

  return `/assets/${randomId}${fileExtension}`;
};
