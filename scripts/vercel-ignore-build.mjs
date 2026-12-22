import { execFileSync } from "node:child_process";
// Vercel Git builds exit 0 to skip, 1 to proceed.
// Ordinary main pushes remain deployable; the local scheduled publisher owns marked commits.
const message = process.env.VERCEL_GIT_COMMIT_MESSAGE ?? execFileSync('git', ['log', '-1', '--format=%B'], { encoding: 'utf8' });
const skip = process.env.VERCEL_ENV === 'preview' || message.includes('[allranks-prebuilt]');
process.exit(skip ? 0 : 1);
