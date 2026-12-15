import { cloudClient } from "./cloudWorkspace";
import type { ExecutiveWorkspace } from "../utils/executiveOffice";
import type { OfficeProjectStatus } from "../types";
export async function readExecutiveOffice(): Promise<{
  workspaces: ExecutiveWorkspace[];
  synced_at: string;
}> {
  if (!cloudClient) throw new Error("תצוגת המנכ״ל דורשת חיבור לשרת.");
  const { data, error } = await cloudClient.rpc("executive_office_read");
  if (error)
    throw new Error(
      error.code === "PGRST202"
        ? "יש להריץ את עדכון SQL לתצוגת המנכ״ל."
        : "לא ניתן לטעון את תמונת המצב המשרדית.",
    );
  return data;
}
export async function addExecutiveComment(
  projectId: string,
  id: string,
  text: string,
): Promise<{ status: OfficeProjectStatus; owner_id: string }> {
  if (!cloudClient) throw new Error("אין חיבור לשרת.");
  const { data, error } = await cloudClient.rpc("executive_comment_add", {
    target_project_id: projectId,
    comment_id: id,
    body: text,
  });
  if (error)
    throw new Error(
      error.code === "PGRST202"
        ? "יש להריץ את עדכון SQL לתצוגת המנכ״ל."
        : "ההתייחסות לא נשמרה. הטקסט נשמר כאן; אפשר לנסות שוב.",
    );
  return data;
}
