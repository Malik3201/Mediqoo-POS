export interface AnimeAvatarOption {
  id: string;
  label: string;
  src: string;
  accent: string;
  filename: string;
}

export const ANIME_AVATAR_OPTIONS: AnimeAvatarOption[] = [
  {
    id: "blazer-orange",
    label: "Executive Ace",
    src: "/images/agent-avatars/avatar-blazer-orange.jpg",
    accent: "#D85A30",
    filename: "avatar-blazer-orange.jpg",
  },
  {
    id: "emerald-strategist",
    label: "Emerald Closer",
    src: "/images/agent-avatars/avatar-emerald-strategist.jpg",
    accent: "#059669",
    filename: "avatar-emerald-strategist.jpg",
  },
  {
    id: "midnight-ace",
    label: "Midnight Strategist",
    src: "/images/agent-avatars/avatar-midnight-ace.jpg",
    accent: "#0284C7",
    filename: "avatar-midnight-ace.jpg",
  },
  {
    id: "gold-champion",
    label: "Gold Champion",
    src: "/images/agent-avatars/avatar-gold-champion.jpg",
    accent: "#D97706",
    filename: "avatar-gold-champion.jpg",
  },
];

export const VALID_ANIME_AVATAR_IDS = new Set(ANIME_AVATAR_OPTIONS.map((a) => a.id));

/**
 * Picks a stable illustrated anime avatar deterministically from agent code / id
 * so every agent always has a crisp portrait even before uploading a custom DP.
 */
export function resolveAnimeAvatar(
  preferredId?: string | null,
  seed?: string | null
): AnimeAvatarOption {
  const cleanPref = String(preferredId || "").trim();
  if (cleanPref) {
    const match = ANIME_AVATAR_OPTIONS.find((a) => a.id === cleanPref);
    if (match) return match;
  }
  const s = String(seed || "agent");
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return ANIME_AVATAR_OPTIONS[hash % ANIME_AVATAR_OPTIONS.length];
}

export function resolveAgentAvatarUrl(agent: {
  avatar_url?: string | null;
  anime_avatar_id?: string | null;
  agent_code?: string | null;
  id?: string | null;
}): { src: string; isCustom: boolean; anime: AnimeAvatarOption } {
  const anime = resolveAnimeAvatar(agent?.anime_avatar_id, agent?.agent_code || agent?.id);
  const custom = String(agent?.avatar_url || "").trim();
  if (
    custom &&
    (custom.startsWith("https://") ||
      custom.startsWith("http://") ||
      custom.startsWith("data:image/") ||
      custom.startsWith("/"))
  ) {
    return { src: custom, isCustom: true, anime };
  }
  return { src: anime.src, isCustom: false, anime };
}
