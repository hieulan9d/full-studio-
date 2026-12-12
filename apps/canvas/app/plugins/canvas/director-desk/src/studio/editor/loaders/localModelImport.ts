import { keepFile } from "../io/session";
import { generateUuid } from "../utils/uuid";
const LOCAL_MODEL_EXTENSION_RE = /\.(fbx|obj)$/i;

export async function readLocalModelFile(file: File) {
  if (!LOCAL_MODEL_EXTENSION_RE.test(file.name)) {
    throw new Error("Hiện chỉ hỗ trợ tệp mô hình FBX / OBJ");
  }

  return {
    id: generateUuid(),
    fileName: file.name,
    name: file.name.replace(LOCAL_MODEL_EXTENSION_RE, ""),
    url: await keepFile(file),
  };
}
