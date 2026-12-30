"""Copies a Claude Code chat, word for word, from its own log file into Markdown.
Usage: python ai-chats/export_chat.py <chat log .jsonl> <output .md>
Every message is copied in full. Tool steps are listed by name; their raw output, hidden reasoning and Claude Code's automatic memory summary are left out."""
import json, sys

log, out = sys.argv[1:3]
parts, counts = [], {'user': 0, 'assistant': 0}
for line in open(log, encoding='utf-8'):
    d = json.loads(line)
    who = d.get('type')
    if who not in counts or d.get('isMeta') or d.get('isSidechain'): continue
    if d.get('isCompactSummary'):  # written by Claude Code itself, not by either side
        parts.append('*Claude Code condensed its memory of the chat here. Its automatic summary is not a chat message and is left out.*')
        continue
    content = (d.get('message') or {}).get('content') or []
    for b in [{'type': 'text', 'text': content}] if isinstance(content, str) else content:
        if b.get('type') == 'text' and b['text'].strip():
            counts[who] += 1
            parts.append(f"## {'User' if who == 'user' else 'Claude'} ({d.get('timestamp', '')[:16].replace('T', ' ')} UTC)\n\n{b['text']}")
        elif b.get('type') == 'tool_use':
            i = b.get('input') or {}
            parts.append(f"*Tool used: {b['name']}: {i.get('description') or i.get('file_path') or i.get('skill') or i.get('query') or i.get('pattern') or ''}*")
head = "# Claude Code chat\n\nCopied word for word from the Claude Code log by `export_chat.py`. Tool steps are listed by name; their raw output, hidden reasoning and Claude Code's automatic memory summary are left out."
open(out, 'w', encoding='utf-8', newline='\n').write('\n\n'.join([head, *parts]) + '\n')
print(f"{counts['user']} user and {counts['assistant']} Claude messages written to {out}")
