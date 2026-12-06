import {z} from 'zod';
const hash=z.string().regex(/^[a-f0-9]{64}$/),entity=z.string().regex(/^[a-f0-9]{24}$/);
const SealedSource=z.object({workspaceRef:z.string().regex(/^workspace:[a-f0-9]{64}$/),inputManifestDigest:hash,reviewDigest:hash,
 editablePaths:z.array(z.string().min(1).max(512)).min(1).max(64).refine(paths=>new Set(paths).size===paths.length)}).strict();
const QaSource=z.object({developmentRunId:z.string().regex(/^development-[a-f0-9]{32}$/),changeDigest:hash,
 candidateRef:z.string().regex(/^change-workspace:[a-f0-9]{64}$/),reviewDigest:hash}).strict();
export const ExecutionInputManifestSchema=z.object({version:z.literal(1),projectId:entity,taskId:entity,taskRevision:hash,policyDigest:hash,vaultBoundaryDigest:hash,repositoryIdentity:hash,files:z.array(z.object({path:z.string().min(1).max(512),digest:hash,identity:hash,bytes:z.number().int().min(0).max(2097152)}).strict()).min(1).max(64),sealedSource:SealedSource.optional(),qaSource:QaSource.optional(),digest:hash}).strict().refine(m=>!m.sealedSource||!m.qaSource);
export type ExecutionInputManifest=Readonly<Omit<z.infer<typeof ExecutionInputManifestSchema>,'files'>&{files:readonly Readonly<z.infer<typeof ExecutionInputManifestSchema>['files'][number]>[]}>;
export const reviewedExecutionSource=(manifest:ExecutionInputManifest)=>manifest.sealedSource?.reviewDigest??manifest.qaSource?.reviewDigest;
