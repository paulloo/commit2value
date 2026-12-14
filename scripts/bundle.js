#!/usr/bin/env node
/**
 * 打包发布产物：把 next build 的 standalone 结果整理到 deploy-bundle/，
 * 供部署时免构建直接启动（沙箱启动窗口有限，现场构建可能超时）。
 *
 * 用法：npm run build && npm run bundle
 */
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const root = path.resolve(__dirname, "..");
const standalone = path.join(root, ".next", "standalone");
const bundle = path.join(root, "deploy-bundle");

if (!fs.existsSync(path.join(standalone, "server.js"))) {
  console.error("未找到 .next/standalone/server.js，请先运行 `npm run build`");
  process.exit(1);
}

// 清理旧产物：优先 rename 移走（避免部分环境的批量删除限制）。
// 若被占用无法移动，则退化为「直接覆盖」模式，不阻断打包。
if (fs.existsSync(bundle)) {
  const trash = path.join(root, ".deploy-bundle-old");
  let moved = false;
  try {
    fs.rmSync(trash, { recursive: true, force: true });
  } catch {
    /* 忽略 */
  }
  try {
    fs.renameSync(bundle, trash);
    moved = true;
  } catch {
    // 被占用 → 保留原目录，后续 copyDir 会覆盖同名文件
  }
  if (moved) console.log("[bundle] 已清理旧产物");
  else console.log("[bundle] 旧产物被占用，采用覆盖模式");
}
fs.mkdirSync(bundle, { recursive: true });

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

// 复制 standalone 主体
copyDir(standalone, bundle);
// standalone 不自带静态资源，需手动补齐
copyDir(path.join(root, ".next", "static"), path.join(bundle, ".next", "static"));
copyDir(path.join(root, "public"), path.join(bundle, "public"));

const size = spawnSync(
  process.execPath,
  ["-e", `const {execSync}=require('child_process');try{process.stdout.write(execSync('du -sh "${bundle}"',{shell:true}).toString())}catch(e){}`],
  { encoding: "utf8" }
).stdout;

console.log(`[bundle] 打包完成: ${bundle} ${size.trim()}`);
