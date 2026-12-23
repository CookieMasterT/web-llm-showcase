import MarkdownIt from "markdown-it";

const markdown = new MarkdownIt({
  breaks: true,
  html: false,
});

markdown.renderer.rules.image = (tokens, index) =>
  markdown.utils.escapeHtml(tokens[index].content);

const renderFence = markdown.renderer.rules.fence;
markdown.renderer.rules.fence = (...args) =>
  renderFence(...args).replace(/^<pre>/, '<pre tabindex="0">');

export function formatAssistantMessage(content) {
  return markdown.render(content);
}
