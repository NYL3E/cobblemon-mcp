# Cobblemon MCP server

This server gives an AI assistant the real data of [Cobblemon](https://cobblemon.com/) 1.8.4, the Pokémon mod for Minecraft: where Pokémon spawn, how they evolve, what they drop, recipes, TMs, moves and add-ons.

On its own, an assistant answers from memory, and its memory can mix the mod with the main Pokémon games or with older versions. With this server, it reads the answer in data taken from the files of the mod.

- Free, with no account and no API key.
- It runs on your computer. The server itself uses no network, sends no telemetry and writes nothing to your disk.
- No dependency: about 1,700 lines of JavaScript that you can read.
- It understands English and French names, regional forms, Pokédex numbers and small typos.

More examples: <https://pokerayou.academy/en/cobblemon-mcp-server/>

## Install

### Claude Desktop

1. Download [`cobblemon-mcp-1.0.1.mcpb`](https://github.com/NYL3E/cobblemon-mcp/releases/download/v1.0.1/cobblemon-mcp-1.0.1.mcpb).
2. Open the file. Claude Desktop shows what it contains and asks you to confirm.

If nothing opens: Settings > Desktop app > Manage, next to Extensions, then Advanced settings > Install Extension… and select the file. You do not need Node.js: the app brings its own.

### Claude Code, Codex, ChatGPT desktop, Gemini CLI

You need [Node.js](https://nodejs.org/) 18 or later. Paste one line in a terminal:

```sh
# Claude Code
claude mcp add --scope user cobblemon -- npx -y https://github.com/NYL3E/cobblemon-mcp/releases/download/v1.0.1/cobblemon-mcp-1.0.1.tgz

# Codex, which shares its configuration with the ChatGPT desktop app
codex mcp add cobblemon -- npx -y https://github.com/NYL3E/cobblemon-mcp/releases/download/v1.0.1/cobblemon-mcp-1.0.1.tgz

# Gemini CLI
gemini mcp add --scope user cobblemon npx -y https://github.com/NYL3E/cobblemon-mcp/releases/download/v1.0.1/cobblemon-mcp-1.0.1.tgz
```

### Cursor, VS Code, LM Studio and others

They read a JSON file. Add this server to it:

```json
{
  "mcpServers": {
    "cobblemon": {
      "command": "npx",
      "args": ["-y", "https://github.com/NYL3E/cobblemon-mcp/releases/download/v1.0.1/cobblemon-mcp-1.0.1.tgz"]
    }
  }
}
```

- **Cursor**: `~/.cursor/mcp.json`.
- **VS Code with Copilot**: `~/.copilot/mcp-config.json`, or the command “Chat: Open Customizations”, then MCP Servers > Add Server > Command (stdio).
- **LM Studio**: Program tab > Install > Edit mcp.json.

ChatGPT on the web and phone apps only accept remote servers: this one cannot work there.

## What you can ask

Ask in your own words. These are answers of the server; your assistant puts them in its own words.

> **How do I evolve Primeape?**
> Primeape evolves into Annihilape after using Rage Fist 20 times in battle.

> **What spawns near a lightning rod?**
> Common: Magnemite, Magneton, Magnezone, Joltik (at night), Galvantula (at night). Uncommon: Voltorb, Electrode, Plusle, Minun.

> **What are the five fastest flying mounts?**
> Latios (48), Latias (44), Dragapult (39.6), Golurk (37.5), Zapdos (36.3), in blocks per second, fully trained.

> **Which Pokémon drop ender pearls?**
> 20 of them, all often: Abra, Kadabra, Alakazam, Unown, Ralts, Kirlia, Gardevoir, Spoink, Grumpig, Beldum…

## Tools

All ten are read-only.

| Tool | What it answers |
|---|---|
| `cobblemon_spawns` | Where a Pokémon spawns: biomes, time, weather, levels, rarity, habitats |
| `cobblemon_place` | What spawns in a biome, a habitat, a structure, or near a block |
| `cobblemon_pokemon` | Types, base stats, abilities, forms, riding |
| `cobblemon_evolution` | How to get a Pokémon by evolution, and how it evolves |
| `cobblemon_search` | Pokémon by type, stat, generation, egg group, move or mount |
| `cobblemon_drops` | What a wild Pokémon drops, and who drops an item |
| `cobblemon_recipe` | How to craft an item |
| `cobblemon_moves` | A move, its TM and who learns it; the moves of a Pokémon |
| `cobblemon_addon` | Whether an add-on works with Cobblemon 1.8.4 |
| `cobblemon_data_info` | The version and the content of the data |

Each answer ends with the version of Cobblemon and the address of a page with the details.

## What it does not know

- **Your server or your modpack.** The data describes Cobblemon alone. A server, a modpack or a datapack can change every rule.
- **Percentages.** It gives the rarities of the game (common, uncommon, rare, ultra-rare), never a chance.
- **Whether an add-on was played.** We compared the code of 170 add-ons with the code of Cobblemon 1.8.4. We did not play them, and a later version can differ.

## Where the data comes from

A script reads the files of Cobblemon 1.8.4 for Minecraft 1.21.1, with no other mod installed. The same tables are public in JSON and CSV: [cobblemon-data](https://github.com/NYL3E/cobblemon-data).

`npm test` asks about every Pokémon, form, item, move, place and add-on, in both languages. A second program, written separately, also compares random answers with the public tables.

## Update or remove

A new version has a new number in its address: remove the old one, then install the new one.

```sh
claude mcp remove cobblemon
codex mcp remove cobblemon
gemini mcp remove --scope user cobblemon
```

In Claude Desktop, it is in the same list of extensions.

## Found a mistake?

[Open an issue](https://github.com/NYL3E/cobblemon-mcp/issues) with the question you asked and the answer you got.

## License

[MPL-2.0](LICENSE), like Cobblemon, which the game data comes from. The verdicts on add-ons (`data/addons.json`) are our own survey, under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Made by [PokéNyle](https://pokerayou.academy/en/), a French Cobblemon server. Not affiliated with the Cobblemon team, Mojang, Microsoft, Nintendo or The Pokémon Company.
