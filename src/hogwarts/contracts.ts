import { z } from 'zod';

export const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0,10) === value;
},'Invalid calendar date');
const text = z.string().min(1).max(4000);
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable();
export const Snapshot = z.object({
  version:z.literal(1),secretaryInstanceId:text,snapshotVersion:text,observedAt:z.iso.datetime({offset:true}),
  remindersReconciledThrough:z.iso.datetime({offset:true}).optional(),
  timezone:z.literal('Asia/Manila'),date:isoDay,sourceFreshness:z.literal('saved-plan-not-rescanned'),vaultMatchesConfiguredOffice:z.boolean(),
  plan:z.object({id:text,capacity:z.number().int().min(15).max(960).nullable().optional(),tasks:z.array(z.object({id:text,sourceIdentity:text,title:text,category:z.enum(['work','personal']),minutes:z.number().int().min(5).max(480).nullable(),start:clock,end:clock,placement:z.enum(['scheduled','unscheduled']),sourceFingerprint:text.nullable(),dueDate:isoDay.nullable().optional(),priority:z.enum(['urgent','high','normal','low']).optional(),locked:z.boolean().optional()}).strict()).max(2000),reminders:z.array(z.object({taskId:text,channel:z.enum(['desktop','discord']),state:z.string().max(50),originPlanId:text.nullable().optional(),start:clock.optional(),end:clock.optional()}).strict()).max(5000)}).strict().nullable()
}).strict();
export type SecretarySnapshot = z.infer<typeof Snapshot>;
export function manilaDay(now = new Date()) { return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(now); }
