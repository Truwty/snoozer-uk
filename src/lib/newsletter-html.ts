import "server-only";
import type { NewsletterBlock } from "@/lib/newsletter";

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  })[character] ?? character);
}

function safeHttps(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function renderBlock(block: NewsletterBlock) {
  if (block.type === "heading") {
    return '<h2 style="font-family:Arial,sans-serif;font-size:26px;line-height:1.25;color:#171717;margin:26px 0 12px;">' + escapeHtml(block.text) + "</h2>";
  }
  if (block.type === "paragraph") {
    return '<p style="font-family:Arial,sans-serif;font-size:16px;line-height:1.7;color:#333;margin:0 0 18px;white-space:pre-line;">' + escapeHtml(block.text) + "</p>";
  }
  if (block.type === "quote") {
    return '<blockquote style="margin:22px 0;padding:14px 18px;border-left:3px solid #8b5cf6;color:#333;font-family:Georgia,serif;font-size:18px;line-height:1.6;">' +
      escapeHtml(block.text) + (block.attribution ? '<footer style="margin-top:10px;font-family:Arial,sans-serif;font-size:13px;color:#666;">— ' + escapeHtml(block.attribution) + "</footer>" : "") + "</blockquote>";
  }
  if (block.type === "image") {
    const url = safeHttps(block.url);
    return url ? '<p style="margin:18px 0;"><img src="' + escapeHtml(url) + '" alt="' + escapeHtml(block.alt) + '" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></p>' : "";
  }
  if (block.type === "button") {
    const url = safeHttps(block.url);
    return url ? '<p style="margin:24px 0;text-align:center;"><a href="' + escapeHtml(url) + '" style="display:inline-block;background:#171717;color:#fff;text-decoration:none;padding:13px 22px;border-radius:7px;font-family:Arial,sans-serif;font-weight:700;">' + escapeHtml(block.label) + "</a></p>" : "";
  }
  if (block.type === "divider") return '<hr style="border:0;border-top:1px solid #e5e5e5;margin:26px 0;">';
  const heights = { small: 12, medium: 24, large: 40 };
  return '<div aria-hidden="true" style="height:' + heights[block.size] + 'px;line-height:' + heights[block.size] + 'px;font-size:1px;">&nbsp;</div>';
}

export function renderNewsletterHtml(input: {
  title: string; subject: string; preheader: string; senderName: string; username: string; blocks: NewsletterBlock[];
}) {
  const content = input.blocks.map(renderBlock).join("\n");
  const preheader = escapeHtml(input.preheader);
  const title = escapeHtml(input.title);
  const sender = escapeHtml(input.senderName || input.username);
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    escapeHtml(input.subject) + '</title></head><body style="margin:0;background:#f4f4f5;padding:24px 10px;">' +
    '<span style="display:none!important;visibility:hidden;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">' + preheader + "</span>" +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr><td align="center">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;border-collapse:collapse;background:#fff;">' +
    '<tr><td style="padding:30px 28px 12px;"><p style="font-family:Arial,sans-serif;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#777;margin:0 0 12px;">' +
    sender + '</p><h1 style="font-family:Arial,sans-serif;font-size:30px;line-height:1.2;color:#171717;margin:0;">' + title +
    '</h1></td></tr><tr><td style="padding:16px 28px 28px;">' + content +
    '</td></tr><tr><td style="padding:20px 28px;border-top:1px solid #eee;font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#777;">' +
    'You are receiving this because you subscribed to updates from ' + escapeHtml(input.username) + '.<br>' +
    '<a href="$[LI:UNSUBSCRIBE]$" style="color:#555;text-decoration:underline;">Unsubscribe</a>' +
    '<br><span>Sent using Snoozer</span></td></tr></table></td></tr></table></body></html>';
}
