# Float Suite
This is my web software that I created to test some pure HTML/CSS/JS skills, it turned out to be really big, and some folks really wish for some improvements, and the introduction at this github page is self-explanatory, I did this with a bit of LLM-assistance, but some stuff I had to really think afar, hope the community can enjoy it the same way I did doing this


# Architecture

The 5.x base is documented in [`docs/architecture-5x.md`](docs/architecture-5x.md):
shared tokens, the command registry/action bus, workspace preferences and the
layout preset hooks for the post-5.x adaptive UX.

Each app has a **Workspace profile** button in the menu bar (or `Ctrl+Shift+P`).
Photoshop/Photopea and Paint.NET profiles are available in Paint, Illustrator
and Inkscape in Inkling, Word / Google Docs / LibreOffice Writer in Thesis, and
Notion / Obsidian in Notebase. A profile changes the accent colour, the layout
tokens, the visible panels and the shortcut keys, and it can set a start that
saves a click: the export format in Thesis (DOCX for Word and Docs, ODT for
Writer) and the first view in Notebase (editor for Notion, split for Obsidian).
The profile dialog lists every key it remaps. It does not change documents.

# Issues and documentations
I have enough time in my hands, since I am finishing high school, and I am doing EAD (Education at Distance), so I have enough time to read issues, and help some people
