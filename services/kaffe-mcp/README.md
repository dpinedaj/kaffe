# kaffe-mcp

A read-only [Model Context Protocol](https://modelcontextprotocol.io) server that gives AI assistants (Claude Code, Claude Desktop, Cursor and any other MCP client) Kaffe's own roast and brew models, so answers about your coffee come from cited models instead of guesses.

Part of [Kaffe](https://github.com/dpinedaj/kaffe), a local-first roasting and brewing app.

## Tools

| Tool | Does |
|---|---|
| `parse_kpro` | Reads a Kaffelogic `.kpro` profile: name, anchors and headline sections |
| `parse_klog` | Reads a Kaffelogic `.klog` roast log: first crack, drop, development and a summary |
| `compare_tracks` | Two to six `.kpro` / `.klog` files: a summary of each plus the profile fields that differ |
| `generate_profile` | Generates a roast profile for a bean and roast style (optionally the `.kpro` text) |
| `recommend_brew` | A starting brew recipe (dose, water, temperature, grind, time, steps) for a method and roast |

## Safety

- **Read-only.** It never writes, deletes or changes a file, and makes no network requests.
- **One folder only.** Files are read only under `KAFFE_MCP_ROOT` (or the folder it was started in). Paths outside it, `..` traversal and symlinks that leave it are refused, as are files over 8 MB.

## Use it

Requires Node.js 20 or newer.

**Claude Code**

```sh
claude mcp add kaffe -e KAFFE_MCP_ROOT=/path/to/your/roasts -- npx -y kaffe-mcp
```

**Claude Desktop, Cursor and other clients** (JSON config)

```json
{
  "mcpServers": {
    "kaffe": {
      "command": "npx",
      "args": ["-y", "kaffe-mcp"],
      "env": { "KAFFE_MCP_ROOT": "/path/to/your/roasts" }
    }
  }
}
```

Then ask things like "compare my last two Ethiopia roasts in ~/roasts" or "give me a V60 recipe for a light washed Kenya".

## License

MIT
