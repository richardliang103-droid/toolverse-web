import Link from "next/link";
import { Icon } from "@/components/icon";
import { ToolIcon } from "@/components/tool-icon";
import type { Tool } from "@/lib/tools";

type ToolCardProps = {
  tool: Tool;
  favorite: boolean;
  onToggleFavorite: () => void;
};

export function ToolCard({ tool, favorite, onToggleFavorite }: ToolCardProps) {
  return (
    <article className="compact-tool-frame">
      <Link className="compact-tool" href={`/tools/${tool.slug}`}>
        <ToolIcon tool={tool} />
        <span className="compact-tool-copy">
          <strong>{tool.name}</strong>
          <small>{tool.summary}</small>
        </span>
        <span className="compact-tool-arrow"><Icon name="open" size={18} /></span>
      </Link>
      <button
        className="compact-tool-favorite"
        type="button"
        aria-pressed={favorite}
        aria-label={favorite ? `取消收藏「${tool.name}」` : `收藏「${tool.name}」`}
        onClick={onToggleFavorite}
      >
        <Icon name="star" size={20} filled={favorite} />
      </button>
    </article>
  );
}
