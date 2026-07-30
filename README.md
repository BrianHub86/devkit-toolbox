# DevKit 开发者工具箱

DevKit 是一个面向日常开发工作的在线工具箱，集中提供 JSON、编码转换、
文本处理、格式化、哈希、正则、时间戳、Android 资源等常用能力。

所有工具默认在浏览器本地运行，输入内容不会上传到服务器。界面支持多实例标签页，
可以同时打开多个工具，并为每个标签独立保留输入、选项和输出。

## 主要功能

- JSON 格式化、修复、比较、查询和类型转换
- YAML、TOML、XML、CSV 与 SQL 处理
- Base64、URL、JWT、哈希与密码生成
- 时间戳、Cron、UUID、进制与正则工具
- 文本比较、大小写转换、清理与 Markdown 预览
- 颜色、二维码和 Android 资源辅助工具
- 工具搜索、分类浏览、多实例标签和分类内自定义排序
- 浏览器本地处理，保护输入数据隐私

## 技术栈

- Node.js 22.13 或更高版本
- Next.js 16 与 React 19
- TypeScript
- vinext、Vite 与 Cloudflare Workers
- Tailwind CSS 4
- 可选的 Cloudflare D1、R2 与 Drizzle ORM 支持

## 本地运行

```bash
npm install
npm run dev
```

开发服务器启动后，根据终端提示在浏览器中访问本地地址。

## 构建与测试

```bash
npm run build
npm test
npm run lint
```

常用命令：

- `npm run dev`：启动本地开发环境
- `npm run build`：生成生产构建
- `npm run start`：启动生产构建
- `npm test`：执行构建并运行页面渲染测试
- `npm run lint`：检查代码规范
- `npm run db:generate`：在数据库结构变化后生成 Drizzle 迁移

## 项目结构

```text
app/
├── page.tsx          # 首页、标签页和主要工具工作区
├── globals.css       # 全局界面样式
└── tools/            # 工具定义、处理逻辑和专用工作台
build/                # Sites 与 Vite 构建插件
db/                   # 可选的 D1 数据库入口和结构
public/               # 静态资源
tests/                # 自动化测试
worker/               # Cloudflare Worker 入口
.openai/hosting.json  # OpenAI Sites 项目配置
```

新增通用工具时，可以在 `app/tools/` 下添加定义，并在
`app/tools/registry.ts` 中完成注册。

## 数据与隐私

JSON、文本、编码、哈希等常用处理均在当前浏览器中完成。项目当前没有启用
D1 数据库或 R2 对象存储，也不会主动将工具输入发送到服务器。

工具排序保存在浏览器的 `localStorage` 中，只影响当前浏览器。

## 部署

项目使用 `.openai/hosting.json` 关联 OpenAI Sites，并通过 vinext 构建为
Cloudflare 兼容产物。部署前请先确认：

```bash
npm install
npm test
```

如需启用 D1 或 R2，请同步更新 `.openai/hosting.json`、本地 Vite 模拟绑定
以及相应的数据库或存储代码。
