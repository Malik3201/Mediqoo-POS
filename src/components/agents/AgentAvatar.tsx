"use client";

import React, { useState } from "react";
import { resolveAgentAvatarUrl } from "@/lib/agent-avatars";

interface AgentAvatarProps {
  agent: {
    id?: string | null;
    agent_code?: string | null;
    name?: string | null;
    avatar_url?: string | null;
    anime_avatar_id?: string | null;
    resolved_avatar?: string | null;
  };
  size?: number;
  ringColor?: string;
  className?: string;
}

export function AgentAvatar({
  agent,
  size = 40,
  ringColor,
  className = "",
}: AgentAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const resolved = resolveAgentAvatarUrl(agent);
  const src =
    !imgError && agent.resolved_avatar
      ? agent.resolved_avatar
      : !imgError
      ? resolved.src
      : resolved.anime.src;

  return (
    <div
      className={`relative rounded-full overflow-hidden shrink-0 bg-orange-50 select-none ${className}`}
      style={{
        width: size,
        height: size,
        boxShadow: ringColor ? `0 0 0 2.5px ${ringColor}` : undefined,
      }}
    >
      <img
        src={src}
        alt={agent.name || agent.agent_code || "Sales Agent"}
        className="h-full w-full object-cover"
        onError={() => {
          if (!imgError) setImgError(true);
        }}
      />
    </div>
  );
}
