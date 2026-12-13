import { request } from "./http.js";

export interface DiscordButton {
  label: string;
  url: string;
}

export interface DiscordAnnouncement {
  username: string;
  avatarUrl?: string;
  message: string;
  color?: string;
  thumbnailUrl?: string;
  buttons: DiscordButton[];
}

const MAX_BUTTONS_PER_ROW = 5;

function parseColor(color: string): number {
  if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw new Error(`Colour must be a "#RRGGBB" string, got "${color}"`);
  }
  return Number.parseInt(color.slice(1), 16);
}

export function buildWebhookPayload(announcement: DiscordAnnouncement): Record<string, unknown> {
  const embed: Record<string, unknown> = { description: announcement.message };
  if (announcement.color) {
    embed.color = parseColor(announcement.color);
  }
  if (announcement.thumbnailUrl) {
    embed.thumbnail = { url: announcement.thumbnailUrl };
  }

  const payload: Record<string, unknown> = { username: announcement.username, embeds: [embed] };
  if (announcement.avatarUrl) {
    payload.avatar_url = announcement.avatarUrl;
  }
  if (announcement.buttons.length > 0) {
    const rows = [];
    for (let i = 0; i < announcement.buttons.length; i += MAX_BUTTONS_PER_ROW) {
      rows.push({
        type: 1,
        components: announcement.buttons
          .slice(i, i + MAX_BUTTONS_PER_ROW)
          .map((button) => ({ type: 2, style: 5, label: button.label, url: button.url })),
      });
    }
    payload.components = rows;
  }
  return payload;
}

export async function postWebhook(webhookUrl: string, payload: Record<string, unknown>, userAgent: string): Promise<void> {
  await request(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": userAgent },
    body: JSON.stringify(payload),
  });
}
