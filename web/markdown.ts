// Just enough Markdown for agent replies: code blocks, inline code, bold, links, paragraphs, lists,
// and the agent's screenshots (![alt](shots/<file>.png), served by the agent at /agent/shots/).
// Returns HTML with everything from the source escaped first, so it's safe for innerHTML.

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function markdown(src: string): string {
  const blocks: string[] = [];
  let s = esc(src).replace(/```[\w-]*\n?([\s\S]*?)```/g, (_, code) => `\u0000${blocks.push(code) - 1}\u0000`);
  s = s
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(
      /!\[([^\]\n]*)\]\(shots\/([\w-]+\.png)\)/g,
      '<a class="shot" href="/agent/shots/$2" target="_blank" rel="noopener"><img src="/agent/shots/$2" alt="$1" loading="lazy"></a>',
    )
    .replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  s = s
    .split(/\n{2,}/)
    .map((p) => {
      if (/^\u0000\d+\u0000$/.test(p.trim())) return p.trim();
      if (/^\s*([-*]|\d+\.) /.test(p))
        return '<ul>' + p.split('\n').map((l) => `<li>${l.replace(/^\s*([-*]|\d+\.) /, '')}</li>`).join('') + '</ul>';
      return `<p>${p.replace(/\n/g, '<br>')}</p>`;
    })
    .join('');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<pre><code>${blocks[Number(i)]}</code></pre>`);
}
