# Security

This server runs on your computer and answers questions from its own data files. It opens no network connection, reads no file outside its folder and writes nothing to the disk. It has no dependency, so everything it does is in [`src/`](src).

## Report a problem

If you find a way to make it do anything else, please use [a private report](https://github.com/NYL3E/cobblemon-mcp/security/advisories/new) instead of a public issue. We answer in French or in English.

A wrong answer about Cobblemon is not a security problem: [open an issue](https://github.com/NYL3E/cobblemon-mcp/issues) with the question and the answer you got.

## Check a download

Each release lists the SHA-256 of its files on its [release page](https://github.com/NYL3E/cobblemon-mcp/releases). The SHA-256 of the `.mcpb` file is also in [`server.json`](server.json).
