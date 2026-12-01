import { execFileSync, execSync } from "node:child_process"
import { existsSync } from "node:fs"
import { join } from "node:path"

const root = process.cwd()
const hooksDir = join(root, ".githooks")
if (!existsSync(join(hooksDir, "pre-push"))) {
	process.exit(0)
}

try {
	execSync("git rev-parse --git-dir", { cwd: root, stdio: "ignore" })
} catch {
	process.exit(0)
}

execSync("git config core.hooksPath .githooks", { cwd: root, stdio: "ignore" })

if (process.platform !== "win32") {
	try {
		execFileSync("chmod", ["+x", join(hooksDir, "pre-push")], { cwd: root })
	} catch {
		// Non-fatal on exotic environments
	}
}