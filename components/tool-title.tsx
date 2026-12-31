import { ToolIcon } from "@/components/tool-icon";
import { getToolManifest } from "@/lib/tool-manifest";

export function ToolTitle({ slug, children }: { slug: string; children: string }) {
  const tool = getToolManifest(slug);
  return (
    <h1 className="tool-title">
      {tool && <ToolIcon tool={tool} />}
      <span>{children}</span>
    </h1>
  );
}
