/**
 * 질문 창의 조회 도구 5개를 그대로 MCP 서버로 내보내요.
 * 도구는 가공된 통계(VaultStats)만 읽어서, 노트 본문·파일 이름·경로는 MCP 클라이언트로도 나갈 수 없어요.
 * Next 앱은 이 파일을 쓰지 않아요. 실행은 mcp/vault-mcp.ts 에서 해요.
 */
import { McpServer, fromJsonSchema } from "@modelcontextprotocol/server";

import { ASK_TOOLS, runAskTool } from "./ask-tools.ts";
import type { VaultStats, WeeklyReport } from "./stats.ts";

export const MCP_SERVER_NAME = "vault-stats";

export function createVaultMcpServer(stats: VaultStats, weekly: WeeklyReport | null = null, version = "0.1.0"): McpServer {
  const server = new McpServer(
    { name: MCP_SERVER_NAME, version },
    {
      capabilities: { tools: {} },
      instructions:
        "Obsidian 보관함의 가공된 통계만 돌려주는 읽기 전용 도구예요. 노트 본문, 제목, 파일 경로는 없고 물어도 알 수 없어요.",
    },
  );
  for (const tool of ASK_TOOLS) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: fromJsonSchema(tool.input_schema),
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async (args: unknown) => {
        const out = runAskTool(stats, tool.name, args, weekly);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(out) }],
          ...("error" in out ? { isError: true } : {}),
        };
      },
    );
  }
  return server;
}
