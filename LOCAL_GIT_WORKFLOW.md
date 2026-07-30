# DevKit 本地 Git 工作流

## 目录

- 本地中央仓库：`/Users/kye/repo/devkit-toolbox`
- 日常开发目录：`/Users/kye/Documents/Codex/2026-07-15/worktrees/devkit-toolbox-temp`

中央仓库是 bare repository，只保存 Git 数据和完整历史，不直接编辑文件。所有后续修改都在日常开发目录完成。

## 日常操作

```bash
cd /Users/kye/Documents/Codex/2026-07-15/worktrees/devkit-toolbox-temp
git pull --ff-only origin main

# 修改并验证后
git add -A
git commit -m "描述本次修改"
git push origin main
```

## 迁移到其他位置

复制整个 `devkit-toolbox` 目录后，从新位置重新克隆即可：

```bash
git clone /新位置/devkit-toolbox devkit-toolbox
```

## 仓库身份

本工作副本使用仓库级 Git 配置：

- `user.name`: `huangbiao`
- `user.email`: `blessinghuang@163.com`

该配置只保存在本工作副本的 `.git/config` 中，不修改电脑的全局 Git 配置。
