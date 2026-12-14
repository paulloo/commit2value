#!/usr/bin/env node
/**
 * 生产启动脚本（单端口托管环境适配）。
 *
 * 优先使用当前源码树中的 .next/standalone；若部署平台未上传构建产物，
 * 则在沙箱内现场构建；只有构建失败时才回退到随源码附带的预构建产物。
 *
 * 无论走哪条路径，都会：
 *   - 监听 $PORT（缺省 3000）
 *   - 绑定 0.0.0.0，便于反向代理访问
 *   - 将子进程工作目录切到 standalone 目录，确保 Next 能找到 .next
 */
const fs = require("fs");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

// 脚本位于 scripts/ 下，项目根目录需上溯一级
const root = path.resolve(__dirname, "..");

const prebuiltCandidates = [
  path.join(root, "public", "_app"),
  path.join(root, "deploy-bundle"),
];
const localStandalone = path.join(root, ".next", "standalone");

const port = process.env.PORT || "3000";
const host = process.env.HOST || "0.0.0.0";

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  if (path.resolve(src) === path.resolve(dest)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

function isCompleteStandalone(dir) {
  return (
    fs.existsSync(path.join(dir, "server.js")) &&
    fs.existsSync(path.join(dir, ".next", "BUILD_ID"))
  );
}

function launch(serverFile, baseDir) {
  // standalone 产物不会自动携带 public/ 与 .next/static，这里补齐
  const staticSrc = path.join(baseDir, ".next", "static");
  const publicSrc = path.join(baseDir, "public");
  copyDir(staticSrc, path.join(path.dirname(serverFile), ".next", "static"));
  copyDir(publicSrc, path.join(path.dirname(serverFile), "public"));

  const child = spawn(process.execPath, [serverFile], {
    cwd: path.dirname(serverFile),
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: port,
      HOSTNAME: host,
      NODE_ENV: "production",
    },
  });
  child.on("exit", (code) => process.exit(code ?? 0));
}

function launchPrebuilt() {
  for (const candidate of prebuiltCandidates) {
    if (isCompleteStandalone(candidate)) {
      console.log(`[start] 使用随源码附带的预构建产物: ${candidate}`);
      launch(path.join(candidate, "server.js"), candidate);
      return true;
    }
  }
  return false;
}

// ---- 路径 1：当前源码树已有 standalone（本地或沙箱构建后）----
if (isCompleteStandalone(localStandalone)) {
  console.log(`[start] 使用本地构建产物: ${localStandalone}`);
  launch(path.join(localStandalone, "server.js"), localStandalone);
  return;
}

// ---- 路径 2：部署平台未上传 .next，现场构建 ----
console.log("[start] 未找到可用的本地构建产物，开始构建…");
const build = spawnSync("npm", ["run", "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "production" },
});

if (build.status === 0 && isCompleteStandalone(localStandalone)) {
  console.log(`[start] 构建完成，启动: ${localStandalone}`);
  launch(path.join(localStandalone, "server.js"), localStandalone);
  return;
}

// ---- 路径 3：构建失败，最后尝试完整预构建产物 ----
console.error("[start] 现场构建失败，尝试随源码附带的预构建产物…");
if (launchPrebuilt()) return;

console.error("[start] 启动失败：未找到完整的 standalone 产物");
process.exit(1);
