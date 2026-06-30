# Blinkenlights

A SillyTavern extension that adds a sliding tray above the Quick Replies bar for managing variables used in macros and STScript.

## Features

- **Sliding tray** above the Quick Replies bar with a handle to open/close it.
- **Extensions panel entry** under Extensions → Blinkenlights to toggle the tray.
- **Create Blinkenlights variables** with a `bl-` prefix as local or global STScript variables.
- **Types supported**: boolean, string, number.
- **Edit values** inline: booleans get a toggle switch; strings and numbers get an input field.
- **Delete** variables you no longer need.
- **View other variables**: local and global STScript variables are shown read-only, grouped by source.
- **Macro registration**: every Blinkenlights variable is registered as a macro (`{{bl-yourVariable}}`) so it can be used in prompts, character cards, and STScript.

## Installation

1. Copy or clone this folder into your SillyTavern extensions directory:
   - Per-user: `data/<user-handle>/extensions/st-blinkenlights/`
   - All users: `public/scripts/extensions/third-party/st-blinkenlights/`
2. Enable the extension in SillyTavern via **Extensions → Manage Extensions**.
3. A handle labeled **⚡ Blinkenlights** appears above the Quick Replies bar. Click it to open the tray.

## Usage

- Click **+ Add** in the tray to create a new variable.
- Choose a scope (local = current chat, global = everywhere) and a type.
- For boolean variables, click the toggle to enable/disable the variable.
- For strings and numbers, edit the value directly in the input field.
- Use `{{bl-yourVariableName}}` anywhere macros are supported.
- In STScript, use `/getvar bl-yourVariableName` (local) or `/getglobalvar bl-yourVariableName` (global).

## License

AGPL-3.0
