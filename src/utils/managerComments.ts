import type { OfficeProjectStatus } from "../types";
export const managerComments = (
  status?: OfficeProjectStatus,
): NonNullable<OfficeProjectStatus["manager_comments"]> =>
  status?.manager_comments ??
  (status?.manager_notes.trim()
    ? [
        {
          id: "legacy-" + status.project_id,
          text: status.manager_notes,
          created_at: status.updated_at,
        },
      ]
    : []);
export const managerCommentCount = (status?: OfficeProjectStatus) =>
  managerComments(status).filter((comment) => comment.text.trim()).length;
export const managerCommentLabel = (count: number) =>
  count === 1 ? "יש לך הערת מנהל אחת" : "יש לך " + count + " הערות מנהל";
