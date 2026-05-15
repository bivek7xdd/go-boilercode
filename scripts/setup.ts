import { spawnSync } from "child_process";
import { join } from "path";
import { readFileSync, writeFileSync, existsSync, copyFileSync, readdirSync, statSync } from "fs";
import { createInterface } from "readline";

const GREEN = "\x1b[32m";
const BLUE = "\x1b[34m";
const YELLOW = "\x1b[33m";
const NC = "\x1b[0m";

console.log(`${BLUE}================================================================${NC}`);
console.log(`${BLUE}         Go Boilerplate Interactive Setup                       ${NC}`);
console.log(`${BLUE}================================================================${NC}`);

const rl = createInterface({
  input: process.stdin,
  output: process.stdout,
});

function prompt(question: string, defaultValue: string): Promise<string> {
  return new Promise((resolve) => {
    rl.question(`${question} (default: ${defaultValue}): `, (answer) => {
      resolve(answer.trim() || defaultValue);
    });
  });
}

const projectName = await prompt("Enter your project name", "my-awesome-app");
const modulePath = await prompt("Enter your Go module path", `github.com/user/${projectName}`);
let envPrefix = await prompt("Enter your environment variable prefix", `${projectName.toUpperCase().replace(/-/g, "_")}_`);
if (!envPrefix.endsWith("_")) envPrefix += "_";

rl.close();

console.log(`\n${YELLOW}Setting up project with:${NC}`);
console.log(`  Project Name: ${projectName}`);
console.log(`  Go Module:    ${modulePath}`);
console.log(`  Env Prefix:   ${envPrefix}`);

// 1. Renaming occurrences
console.log(`\n${BLUE}[1/5] Renaming project references...${NC}`);

const filesToSkip = [".git", "node_modules", "scripts", "bun.lock", "go-boilerplate", "dist", ".bin", "package-lock.json", "yarn.lock"];

function walk(dir: string, callback: (path: string) => void) {
  const files = readdirSync(dir);
  for (const file of files) {
    if (filesToSkip.some(skip => file.includes(skip))) continue;

    const path = join(dir, file);
    const stats = statSync(path);
    if (stats.isDirectory()) {
      walk(path, callback);
    } else if (stats.isFile()) {
      callback(path);
    }
  }
}

walk(".", (path) => {
  try {
    // Basic text file check - try to read a small chunk
    const buffer = Buffer.alloc(1024);
    const fd = Bun.file(path);
    // Use Bun.file for better performance and checks
    const content = readFileSync(path, "utf8");

    // Check if it's likely a binary file by looking for null bytes in the first chunk
    if (content.includes('\0')) return;

    let newContent = content.replace(/github\.com\/sriniously\/go-boilerplate/g, modulePath);
    newContent = newContent.replace(/BOILERPLATE_/g, envPrefix);

    if (path === "package.json") {
      newContent = newContent.replace(/"name": "boilerplate"/, `"name": "${projectName}"`);
    }

    if (path === "docker-compose.yml") {
      newContent = newContent.replace(/POSTGRES_DB: boilerplate/, `POSTGRES_DB: ${projectName.replace(/-/g, "_")}`);
    }

    if (newContent !== content) {
      writeFileSync(path, newContent);
      console.log(`  Updated ${path}`);
    }
  } catch (e) {
    // Skip binary files or files that can't be read as utf8
  }
});

// 2. Environment Variables
console.log(`${BLUE}[2/5] Setting up environment variables...${NC}`);
const envPath = "apps/backend/.env";
if (!existsSync(envPath)) {
  copyFileSync("apps/backend/.env.sample", envPath);
  console.log(`  ${GREEN}Created ${envPath} from .env.sample${NC}`);
} else {
  console.log(`  ${YELLOW}${envPath} already exists, skipping creation.${NC}`);
}

// 3. Infrastructure
console.log(`${BLUE}[3/5] Starting Docker infrastructure...${NC}`);
const dockerResult = spawnSync("docker", ["compose", "up", "-d"], { stdio: "inherit" });
if (dockerResult.status !== 0) {
  console.log(`  ${YELLOW}Failed to start Docker Compose. Please start PostgreSQL and Redis manually.${NC}`);
}

// 4. Dependencies
console.log(`${BLUE}[4/5] Installing dependencies...${NC}`);
spawnSync("bun", ["install"], { stdio: "inherit" });

process.chdir("apps/backend");
spawnSync("go", ["mod", "tidy"], { stdio: "inherit" });
process.chdir("../..");

// 5. Database Initialization
console.log(`${BLUE}[5/5] Initializing database...${NC}`);
console.log("Waiting for PostgreSQL to be ready...");

// Better readiness check using docker compose
let ready = false;
for (let i = 0; i < 15; i++) {
  const check = spawnSync("docker", ["compose", "exec", "postgres", "pg_isready", "-U", "postgres"]);
  if (check.status === 0) {
    ready = true;
    break;
  }
  // Cross-platform sleep
  const Atomics = (globalThis as any).Atomics;
  const SharedArrayBuffer = (globalThis as any).SharedArrayBuffer;
  if (Atomics && SharedArrayBuffer) {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
  } else {
    // Fallback for environments without SharedArrayBuffer
    spawnSync("node", ["-e", "setTimeout(() => {}, 2000)"]);
  }
}

if (ready) {
  process.chdir("apps/backend");
  const taskResult = spawnSync("task", ["db:apply"], { stdio: "inherit" });
  if (taskResult.status !== 0) {
    console.log(`  ${YELLOW}Failed to apply DB schema. You might need to run it manually once Docker is fully ready.${NC}`);
  }
  process.chdir("../..");
} else {
  console.log(`  ${YELLOW}PostgreSQL didn't become ready in time. Please run 'task db:apply' in apps/backend manually.${NC}`);
}

console.log(`\n${GREEN}================================================================${NC}`);
console.log(`${GREEN}         Setup Complete! Happy coding!                          ${NC}`);
console.log(`${GREEN}================================================================${NC}`);
console.log("Next steps:");
console.log("  1. cd apps/backend");
console.log("  2. task run");
console.log("  3. In another terminal: bun dev");
