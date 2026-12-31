# Repeat work report

It reads a week of activity from a small office team, finds the tasks people repeat, shows what they cost, and suggests what to fix first. The same analysis runs in two places: a web page, and an MCP server that lets an AI assistant such as Claude ask the same questions.

[Try it](https://christopherhaueter.com/repeat-work-report/try/?from=github) or read [the choices behind it](https://christopherhaueter.com/repeat-work-report/?from=github).

**Made up:** all the data, including the team, the 516 log lines, the hourly rate of $38 and the 48 weeks. The share of time each kind of fix saves is a guess.

**Who did what:** AI coding agents suggested the approach and wrote the code and the tests. The fix suggestions and the readable task names were prepared in advance with Claude. I chose to build it, and I decide what goes online. The grouping and the ranking are plain rules in `src/analysis`, not AI, and nothing here calls an AI service or needs a key.

## Run it

Needs Node 22.18 or later.

```
npm install
npm test
npm run typecheck
npm run build     # makes dist/index.html, one file you can open in a browser
npm run data      # makes the made-up log again, with the same result each time
```

## Use it from Claude Code

Run this in this folder, after `npm install`:

```
claude mcp add repeat-work-report -- node "$(pwd)/src/mcp/server.ts"
```

Then ask: **What should we fix first, and why?**

| Tool | What it does |
| --- | --- |
| `list_repeated_tasks` | Ranks the repeated tasks, with cost and how each score was made |
| `get_task_evidence` | Shows the log lines behind one task |
| `estimate_savings` | Works out what a fix could save, and says what it assumes |
| `propose_fix` | Saves an idea for a person to read in `proposals.json` |

## What it doesn't do

It doesn't record anyone's work, connect to real apps, or judge whether a task is useful. The page keeps your choices only in your own browser. One week is a small sample, and the yearly cost assumes every week is the same.
