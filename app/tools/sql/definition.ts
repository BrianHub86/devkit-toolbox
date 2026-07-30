import type { SqlLanguage } from "sql-formatter";
import type { ToolDefinition } from "../types";

const languages = new Set<SqlLanguage>(["sql", "mysql", "postgresql", "sqlite", "transactsql"]);

export const sqlTool: ToolDefinition = {
  id: "sql",
  name: "SQL 格式化",
  description: "格式化常见数据库方言并统一关键字样式。",
  icon: "SQL",
  tint: "lavender",
  keywords: "sql mysql postgresql sqlite tsql format 数据库 格式化",
  example: "select u.id,u.name,count(o.id) as order_count from users u left join orders o on o.user_id=u.id where u.status='active' group by u.id,u.name order by order_count desc;",
  defaultOption: "sql",
  actionLabel: "格式化",
  options: { kind: "buttons", groups: [{ label: "SQL 方言", values: [["sql", "标准 SQL"], ["mysql", "MySQL"], ["postgresql", "PostgreSQL"], ["sqlite", "SQLite"], ["transactsql", "SQL Server"]] }] },
  process: async ({ input, option }) => {
    if (!input.trim()) throw new Error("请输入 SQL 语句");
    const { format } = await import("sql-formatter");
    const language = languages.has(option as SqlLanguage) ? option as SqlLanguage : "sql";
    return format(input, { language, keywordCase: "upper", tabWidth: 2, linesBetweenQueries: 2 });
  },
};
