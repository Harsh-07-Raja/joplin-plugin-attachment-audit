# Joplin Attachment Audit Plugin

A lightweight TypeScript plugin for Joplin Desktop that scans your notes for:

- **Unavailable locally**: attachments whose file is not downloaded/ready yet (useful when attachment download mode is set to *manual*).
- **Missing references**: `:/<id>` resource links pointing to resources that no longer exist.
- **Orphaned resources**: attachments stored in Joplin that are not referenced by any note.

![Attachment Audit panel showing a missing reference in Joplin Desktop](docs/screenshot.png)

## Usage

1. Open **Tools → Toggle Attachment Audit panel** (or **Tools → Scan notes for attachment issues**).
2. Click **Scan Notes**.
3. Click any note link to jump directly to the note.

## Development

```bash
npm install
npm test
npm run typecheck
npm run dist
```

Then add this repository's directory path in Joplin under **Settings → Plugins → Show Advanced Settings → Development plugins** and restart Joplin.
