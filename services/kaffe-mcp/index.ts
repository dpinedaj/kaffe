import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createKaffeServer } from "./server";

// stdout carries the MCP protocol; log only to stderr.
const server = createKaffeServer();
await server.connect(new StdioServerTransport());
console.error("kaffe-mcp ready (read-only; files limited to KAFFE_MCP_ROOT or the working directory)");
