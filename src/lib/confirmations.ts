import "server-only";
import { expire, update } from "./airtable";
import { getConfirmations, type Fellow } from "./data";
import { F, T } from "./schema";

// A fellow's confirmation form. One sent before they had an account, under
// an email that didn't match them then, is linked to them now if it was
// sent from their account email or any email on their record.
export async function confirmationFor(fellow: Fellow, accountEmail: string) {
  const all = await getConfirmations();
  const mine = all.findLast((c) => c.fellowIds.includes(fellow.id));
  if (mine) return mine;
  const emails = new Set([...fellow.emails, accountEmail.trim().toLowerCase()]);
  const found = all.findLast((c) => !c.fellowIds.length && emails.has(c.answers.email));
  if (!found) return null;
  await update(T.confirmations, [{ id: found.id, fields: { [F.confirmations.fellow]: [fellow.id] } }]);
  if (found.answers.discord && found.answers.discord !== fellow.discord)
    await update(T.fellows, [{ id: fellow.id, fields: { [F.fellows.discord]: found.answers.discord } }]);
  await expire("roster");
  return { ...found, fellowIds: [fellow.id] };
}
