import { z } from 'zod';
import { isoDay } from './contracts.ts';
const common={date:isoDay,planId:z.string().min(1).max(64),snapshotVersion:z.string().min(1).max(256)};
export const SecretaryCommand=z.discriminatedUnion('action',[
  z.object({...common,action:z.literal('rebuild_plan'),targetDate:isoDay,capacity:z.number().int().min(15).max(960)}).strict(),
  z.object({...common,action:z.literal('arm_reminders'),channel:z.enum(['desktop','discord']),discordOptIn:z.literal(true).optional(),
    urgentTaskIds:z.array(z.string().min(1).max(128)).min(1).max(200)
      .refine(ids=>new Set(ids).size===ids.length).optional()}).strict(),
  z.object({...common,action:z.literal('disarm_reminders'),channel:z.enum(['desktop','discord'])}).strict(),
]);
const receipt={version:z.literal(1),planId:z.string().min(1).max(64),date:isoDay,replayed:z.boolean()};
export const CommandReceipt=z.discriminatedUnion('action',[
  z.object({...receipt,action:z.literal('rebuild_plan'),scheduledMinutes:z.number().int().nonnegative(),unscheduledCount:z.number().int().nonnegative()}).strict(),
  z.object({...receipt,action:z.literal('arm_reminders'),channel:z.enum(['desktop','discord']),armed:z.number().int().nonnegative()}).strict(),
  z.object({...receipt,action:z.literal('disarm_reminders'),channel:z.enum(['desktop','discord']),canceled:z.number().int().nonnegative()}).strict(),
]);
export const RequestKey=z.string().regex(/^[A-Za-z0-9_-]{16,128}$/);
export type SecretaryCommandPayload=z.infer<typeof SecretaryCommand>;
export type SecretaryReceipt=z.infer<typeof CommandReceipt>;
export class SecretaryCommandFailure extends Error {
  constructor(message:string,public status=503,public code='COMMAND_UNCERTAIN'){super(message);}
}
