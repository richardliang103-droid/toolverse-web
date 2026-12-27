import { getToolManifest } from "@/lib/tool-manifest";

export function ToolTitle({ slug, children }: { slug: string; children: string }) {
  const tool = getToolManifest(slug);
  return (
    <h1 className={`tool-title compact-tool-${tool?.accent ?? "sumi"}`}>
      {tool && <span className="compact-tool-icon" aria-hidden="true">{tool.symbol}</span>}
      <span>{children}</span>
    </h1>
  );
}
