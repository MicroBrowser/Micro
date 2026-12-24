# Finding controls in Micro

## Settings

[Mozilla’s Firefox settings redesign](https://www.firefox.com/en-US/blog/firefox-settings/) used interviews, usability testing and card sorting to reorganize crowded pages. For Micro, the practical question is what someone is trying to change. These decisions are recommendations based on that research and Micro’s workflows. They still need usability testing with Micro users.

- Appearance owns theme, layout and Glass. Tabs owns how tabs behave. Use the same labels in the sidebar and shortcut list.
- Notes, Tasks and Time and Focus can each be opened directly under Features. Pets has a dedicated destination shared with the pet menu. Keep provider configuration in Search and pet-specific exclusions in Pets.
- Import & export is a destination because moving between browsers and restoring a profile are different tasks. Ask for the direction first. Show the file format and what it contains before asking for a password. [Firefox backup](https://support.mozilla.org/en-US/kb/firefox-backup) and [bookmark transfer](https://support.mozilla.org/en-US/kb/export-firefox-bookmarks-to-backup-or-transfer) illustrate the difference between a recoverable profile and a portable file.
- Keep upgrade status in About. Show when this build lacks a signed channel. [Release configuration](windows-updates.md) covers verification and staging.

## Interaction

- The pet opens a search composer. The selected shortcut and destination are visible before submission. Keep voice optional, provide a stop action and leave the transcript editable. The bubble confirms the destination. It cannot answer questions on its own.
- Use a single row of [selectable chips](https://m3.material.io/components/chips/guidelines) for providers. Frequent providers move to the front. Labels and keyboard focus remain available even when a logo is missing.
- [Vivaldi’s tab stacks](https://help.vivaldi.com/desktop/tabs/tab-stacks/) show a way to preserve strip space with a second level. Micro lets one parent hold ordinary tabs and several child groups. Limit depth to one child level so people can still see the hierarchy in a narrow sidebar. Ungroup preserves tabs. Close includes descendants in its count.
- [Microsoft’s Acrylic guidance](https://learn.microsoft.com/en-us/windows/apps/design/style/acrylic) informs the temporary blurred surface for the search bubble. Keep text readable when transparency is reduced.

## Site customizations

Settings lists saved origins in the active profile. Open an origin to review page paths, restore a hidden element or its position independently, or edit the saved stylesheet. A link from Privacy leads to the same list. Page editing remains available for live previews. Whole-site reset requires confirmation and keeps other origins separate.

## Candidates for the next round

1. Test finding an old change without reopening the site. Check whether people can distinguish a page-specific rule from a style that affects every page on the site.
2. Keep Downloads in General until there are enough independent tasks to justify another page. Test whether people can find the save location through Settings search and the downloads menu.
3. Test three tasks on small windows and at high text scaling before adding navigation items. Ask people to change the appearance of pinned tabs, transfer only bookmarks and remove a pet without losing their choice. Record the first section opened, backtracking and task completion.
