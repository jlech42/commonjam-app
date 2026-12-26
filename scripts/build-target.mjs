// Use one cross-platform entry point for the isolated Worker builds.
import { fileURLToPath } from 'node:url'

const target = process.argv[2]
if (!['live', 'beta', 'trial'].includes(target)) throw new Error('Unknown build target')
process.env.COMMONJAM_TARGET = target
const cli = new URL('../node_modules/vinext/dist/cli.js', import.meta.url)
process.argv = [process.execPath, fileURLToPath(cli), 'build']
await import(cli.href)
