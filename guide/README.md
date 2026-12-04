# Guide

The guide tells how to use garmin-personal-mcp after the
[quick start](../README.md#quick-start). Each page is about one topic.

## Start

- [Step-by-step setup in Claude Desktop](setup-claude-desktop.md): connect the server without a
  terminal, and see your training dashboard.

## Your data

- [Tools](tools.md): each tool, its Garmin endpoints, and the data that the Personal API does not
  have. The data folder and its files.
- [How it works](how-it-works.md): how the client starts the server, the API key and the access
  token, laps and sets from the .FIT files, and the caches.
- [Prompts](prompts.md): each prompt, its arguments, and what it compares.
- [Year review](year-review.md): the recap of a calendar year, its form and its limits.

## The dashboard

- [The training dashboard](dashboard.md): make and update the page, update the page code after a
  release, update it on a schedule, show it in the chat, boards, layout, themes, units and page
  settings.
- [Widget catalogue](widgets.md): every built-in widget, with what it shows and how it calculates.
- [Custom widgets](custom-widgets.md): make a widget from your own idea.
- [Languages](languages.md): the built-in languages, and how to add a language.
- [Presets or freeform](presets.md): why the server writes the page from a template, with the
  measurements.

## Help

- [Commands](cli.md): the commands for a terminal. `setup` saves the API key. `doctor` tests the
  setup. `info` shows the version, the settings, the pages and the schedule. `refresh` and `schedule` update a
  dashboard page. `serve --http` is the opt-in HTTP transport, with a bearer token.
- [Problems and solutions](troubleshooting.md): the common problems, the log files, and commands
  that test the key and the server.
- [Security](../SECURITY.md): how the server protects your data, and how to report a
  vulnerability.
