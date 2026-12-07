"use client";

import { RotateCcwIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Point = {
  x: number;
  y: number;
};

type VectorNode = {
  id: string;
  x: number;
  y: number;
  inHandle: Point;
  outHandle: Point;
  showOutHandle?: boolean;
  showInHandle?: boolean;
};

type Subpath = {
  id: string;
  nodes: VectorNode[];
};

type DragTarget =
  | {
      kind: "node";
      shapeIndex: number;
      subpathIndex: number;
      nodeIndex: number;
    }
  | {
      kind: "handle";
      shapeIndex: number;
      subpathIndex: number;
      nodeIndex: number;
      handleType: "in" | "out";
    }
  | {
      kind: "segment";
      shapeIndex: number;
      subpathIndex: number;
      segmentIndex: number;
      startPointer: Point;
      initialOut: Point;
      initialIn: Point;
    };

type HoverTarget =
  | {
      kind: "node";
      shapeIndex: number;
      subpathIndex: number;
      nodeIndex: number;
    }
  | {
      kind: "handle";
      shapeIndex: number;
      subpathIndex: number;
      nodeIndex: number;
      handleType: "in" | "out";
    }
  | {
      kind: "segment";
      shapeIndex: number;
      subpathIndex: number;
      segmentIndex: number;
    }
  | null;

const VIEWBOX_WIDTH = 512;
const VIEWBOX_HEIGHT = 256;
const HANDLE_RATIO = 0.28;
const RESET_DURATION_MS = 380;

function createPolygonSubpath(
  id: string,
  points: Point[],
  visibleHandleSegments: ReadonlySet<number>
): Subpath {
  const nodes: VectorNode[] = points.map((pt, idx) => ({
    id: `${id}-n${idx}`,
    x: pt.x,
    y: pt.y,
    inHandle: { x: 0, y: 0 },
    outHandle: { x: 0, y: 0 },
  }));

  for (const segIdx of visibleHandleSegments) {
    const nextIdx = (segIdx + 1) % nodes.length;
    const curr = nodes[segIdx];
    const next = nodes[nextIdx];
    if (!curr || !next) continue;

    const dx = next.x - curr.x;
    const dy = next.y - curr.y;

    curr.outHandle = { x: dx * HANDLE_RATIO, y: dy * HANDLE_RATIO };
    curr.showOutHandle = true;

    next.inHandle = { x: -dx * HANDLE_RATIO, y: -dy * HANDLE_RATIO };
    next.showInHandle = true;
  }

  return { id, nodes };
}

function createInitialShapes(): Subpath[][] {
  const jContour = createPolygonSubpath(
    "j-outer",
    [
      { x: 113.778, y: 0 },
      { x: 170.667, y: 0 },
      { x: 170.667, y: 256 },
      { x: 0, y: 256 },
      { x: 0, y: 128 },
      { x: 56.889, y: 128 },
      { x: 56.889, y: 192 },
      { x: 113.778, y: 192 },
    ],
    new Set([1, 2, 3, 7])
  );

  const dOuter = createPolygonSubpath(
    "d-outer",
    [
      { x: 284.444, y: 0 },
      { x: 455.111, y: 0 },
      { x: 455.111, y: 64 },
      { x: 512, y: 64 },
      { x: 512, y: 192 },
      { x: 455.111, y: 192 },
      { x: 455.111, y: 256 },
      { x: 284.444, y: 256 },
    ],
    new Set([0, 3, 6, 7])
  );

  const dInner = createPolygonSubpath(
    "d-inner",
    [
      { x: 341.333, y: 64 },
      { x: 455.111, y: 64 },
      { x: 455.111, y: 192 },
      { x: 341.333, y: 192 },
    ],
    new Set()
  );

  return [[jContour], [dOuter, dInner]];
}

const INITIAL_SHAPES = createInitialShapes();

function cloneShapes(shapes: Subpath[][]): Subpath[][] {
  return shapes.map((shape) =>
    shape.map((subpath) => ({
      id: subpath.id,
      nodes: subpath.nodes.map((node) => ({
        ...node,
        inHandle: { ...node.inHandle },
        outHandle: { ...node.outHandle },
      })),
    }))
  );
}

function buildSegmentPath(curr: VectorNode, next: VectorNode): string {
  const c1x = curr.x + curr.outHandle.x;
  const c1y = curr.y + curr.outHandle.y;
  const c2x = next.x + next.inHandle.x;
  const c2y = next.y + next.inHandle.y;

  return `M ${curr.x} ${curr.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${next.x} ${next.y}`;
}

function buildSubpathD(nodes: VectorNode[]): string {
  if (nodes.length === 0) return "";
  const parts = [`M ${nodes[0].x} ${nodes[0].y}`];

  for (let i = 0; i < nodes.length; i += 1) {
    const curr = nodes[i];
    const next = nodes[(i + 1) % nodes.length];
    const c1x = curr.x + curr.outHandle.x;
    const c1y = curr.y + curr.outHandle.y;
    const c2x = next.x + next.inHandle.x;
    const c2y = next.y + next.inHandle.y;
    parts.push(`C ${c1x} ${c1y}, ${c2x} ${c2y}, ${next.x} ${next.y}`);
  }

  parts.push("Z");
  return parts.join(" ");
}

function clientToSvgPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number
): Point {
  const ctm = svg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };

  const pt = svg.createSVGPoint();
  pt.x = clientX;
  pt.y = clientY;
  const transformed = pt.matrixTransform(ctm.inverse());
  return { x: transformed.x, y: transformed.y };
}

function hasNonZeroHandle(pt: Point): boolean {
  return Math.abs(pt.x) > 0.01 || Math.abs(pt.y) > 0.01;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

export function InteractiveJDMark({ className }: { className?: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<DragTarget | null>(null);
  const resetFrameRef = useRef<number | null>(null);

  const [shapes, setShapes] = useState<Subpath[][]>(() =>
    cloneShapes(INITIAL_SHAPES)
  );
  const [selectedNode, setSelectedNode] = useState<{
    shapeIndex: number;
    subpathIndex: number;
    nodeIndex: number;
  } | null>(null);
  const [hovered, setHovered] = useState<HoverTarget>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const stopResetAnimation = useCallback(() => {
    if (resetFrameRef.current !== null) {
      cancelAnimationFrame(resetFrameRef.current);
      resetFrameRef.current = null;
    }
  }, []);

  const handleReset = useCallback(() => {
    stopResetAnimation();
    const startShapes = cloneShapes(shapes);
    const startTime = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / RESET_DURATION_MS);
      const eased = easeOutCubic(progress);

      const interpolated = startShapes.map((shape, sIdx) =>
        shape.map((subpath, spIdx) => ({
          id: subpath.id,
          nodes: subpath.nodes.map((node, nIdx) => {
            const target = INITIAL_SHAPES[sIdx][spIdx].nodes[nIdx];
            return {
              id: node.id,
              x: lerp(node.x, target.x, eased),
              y: lerp(node.y, target.y, eased),
              inHandle: {
                x: lerp(node.inHandle.x, target.inHandle.x, eased),
                y: lerp(node.inHandle.y, target.inHandle.y, eased),
              },
              outHandle: {
                x: lerp(node.outHandle.x, target.outHandle.x, eased),
                y: lerp(node.outHandle.y, target.outHandle.y, eased),
              },
              showInHandle:
                progress < 1 ? node.showInHandle : target.showInHandle,
              showOutHandle:
                progress < 1 ? node.showOutHandle : target.showOutHandle,
            };
          }),
        }))
      );

      setShapes(interpolated);

      if (progress < 1) {
        resetFrameRef.current = requestAnimationFrame(tick);
      } else {
        resetFrameRef.current = null;
        setIsDirty(false);
        setSelectedNode(null);
      }
    };

    resetFrameRef.current = requestAnimationFrame(tick);
  }, [shapes, stopResetAnimation]);

  useEffect(() => {
    if (!isDragging) return;
    document.body.style.cursor = "grabbing";
    return () => {
      document.body.style.cursor = "";
    };
  }, [isDragging]);

  useEffect(() => {
    return () => {
      stopResetAnimation();
    };
  }, [stopResetAnimation]);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const target = dragRef.current;
      const svg = svgRef.current;
      if (!target || !svg) return;

      const svgPt = clientToSvgPoint(svg, e.clientX, e.clientY);

      setShapes((prev) => {
        const next = cloneShapes(prev);
        const subpath = next[target.shapeIndex]?.[target.subpathIndex];
        if (!subpath) return prev;

        if (target.kind === "node") {
          const node = subpath.nodes[target.nodeIndex];
          if (!node) return prev;
          node.x = svgPt.x;
          node.y = svgPt.y;
        } else if (target.kind === "handle") {
          const node = subpath.nodes[target.nodeIndex];
          if (!node) return prev;
          const rel = { x: svgPt.x - node.x, y: svgPt.y - node.y };
          if (target.handleType === "out") {
            node.outHandle = rel;
            node.showOutHandle = true;
          } else {
            node.inHandle = rel;
            node.showInHandle = true;
          }
        } else if (target.kind === "segment") {
          const curr = subpath.nodes[target.segmentIndex];
          const nextNode =
            subpath.nodes[(target.segmentIndex + 1) % subpath.nodes.length];
          if (!curr || !nextNode) return prev;

          // Scale by 4/3 so the cubic midpoint B(0.5) tracks the pointer 1:1
          const dx = ((svgPt.x - target.startPointer.x) * 4) / 3;
          const dy = ((svgPt.y - target.startPointer.y) * 4) / 3;

          curr.outHandle = {
            x: target.initialOut.x + dx,
            y: target.initialOut.y + dy,
          };
          curr.showOutHandle = true;

          nextNode.inHandle = {
            x: target.initialIn.x + dx,
            y: target.initialIn.y + dy,
          };
          nextNode.showInHandle = true;
        }

        return next;
      });
    };

    const handlePointerUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, []);

  const beginDrag = (e: React.PointerEvent, target: DragTarget) => {
    e.stopPropagation();
    e.preventDefault();
    stopResetAnimation();
    dragRef.current = target;
    setIsDragging(true);
    setIsDirty(true);
  };

  return (
    <div className={cn("relative flex flex-col items-center", className)}>
      <svg
        ref={svgRef}
        className={cn(
          "h-32 w-auto max-w-[90vw] touch-none overflow-visible select-none sm:h-40",
          isDragging ? "cursor-grabbing" : "cursor-default"
        )}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
        fill="none"
        aria-label="Interactive JD monogram vector graphic"
        onDoubleClick={isDirty ? handleReset : undefined}
        onPointerDown={(e) => {
          if (e.target === svgRef.current) {
            setSelectedNode(null);
          }
        }}
      >
        {shapes.map((shape, shapeIndex) => {
          const combinedD = shape
            .map((subpath) => buildSubpathD(subpath.nodes))
            .join(" ");

          return (
            <path
              key={shape[0]?.id ?? shapeIndex}
              d={combinedD}
              fillRule="evenodd"
              className="fill-foreground/[0.045] stroke-foreground/35 transition-colors"
              strokeWidth={1.25}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}

        {/* Interactive segment hit-targets for direct edge bending */}
        {shapes.map((shape, shapeIndex) =>
          shape.map((subpath, subpathIndex) =>
            subpath.nodes.map((curr, segIdx) => {
              const next = subpath.nodes[(segIdx + 1) % subpath.nodes.length];
              const d = buildSegmentPath(curr, next);
              const isSegHovered =
                hovered?.kind === "segment" &&
                hovered.shapeIndex === shapeIndex &&
                hovered.subpathIndex === subpathIndex &&
                hovered.segmentIndex === segIdx;

              return (
                <g key={`${curr.id}-seg`}>
                  {isSegHovered && (
                    <path
                      d={d}
                      stroke="#0d99ff"
                      strokeOpacity={0.65}
                      strokeWidth={2}
                      vectorEffect="non-scaling-stroke"
                      className="pointer-events-none"
                    />
                  )}
                  <path
                    d={d}
                    stroke="transparent"
                    strokeWidth={14}
                    vectorEffect="non-scaling-stroke"
                    className="cursor-grab active:cursor-grabbing"
                    onPointerEnter={() =>
                      !dragRef.current &&
                      setHovered({
                        kind: "segment",
                        shapeIndex,
                        subpathIndex,
                        segmentIndex: segIdx,
                      })
                    }
                    onPointerLeave={() =>
                      !dragRef.current &&
                      setHovered((h) => (h?.kind === "segment" ? null : h))
                    }
                    onPointerDown={(e) => {
                      const svg = svgRef.current;
                      if (!svg) return;
                      const startPointer = clientToSvgPoint(
                        svg,
                        e.clientX,
                        e.clientY
                      );
                      beginDrag(e, {
                        kind: "segment",
                        shapeIndex,
                        subpathIndex,
                        segmentIndex: segIdx,
                        startPointer,
                        initialOut: { ...curr.outHandle },
                        initialIn: { ...next.inHandle },
                      });
                    }}
                  />
                </g>
              );
            })
          )
        )}

        {/* Bezier tangent lines and diamond handles */}
        {shapes.map((shape, shapeIndex) =>
          shape.map((subpath, subpathIndex) =>
            subpath.nodes.map((node, nodeIndex) => {
              const renderHandle = (handleType: "in" | "out") => {
                const offset =
                  handleType === "out" ? node.outHandle : node.inHandle;
                const explicitShow =
                  handleType === "out" ? node.showOutHandle : node.showInHandle;

                const shouldShow =
                  Boolean(explicitShow) || hasNonZeroHandle(offset);

                if (!shouldShow) return null;

                const hx = node.x + offset.x;
                const hy = node.y + offset.y;

                const isHandleHovered =
                  hovered?.kind === "handle" &&
                  hovered.shapeIndex === shapeIndex &&
                  hovered.subpathIndex === subpathIndex &&
                  hovered.nodeIndex === nodeIndex &&
                  hovered.handleType === handleType;

                return (
                  <g key={`${node.id}-${handleType}`}>
                    <line
                      x1={node.x}
                      y1={node.y}
                      x2={hx}
                      y2={hy}
                      stroke={isHandleHovered ? "#0d99ff" : undefined}
                      className={cn(
                        "pointer-events-none",
                        !isHandleHovered && "stroke-foreground/30"
                      )}
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                    <g
                      transform={`translate(${hx}, ${hy}) rotate(45)`}
                      className="cursor-grab active:cursor-grabbing"
                      onPointerEnter={() =>
                        !dragRef.current &&
                        setHovered({
                          kind: "handle",
                          shapeIndex,
                          subpathIndex,
                          nodeIndex,
                          handleType,
                        })
                      }
                      onPointerLeave={() =>
                        !dragRef.current &&
                        setHovered((h) => (h?.kind === "handle" ? null : h))
                      }
                      onPointerDown={(e) =>
                        beginDrag(e, {
                          kind: "handle",
                          shapeIndex,
                          subpathIndex,
                          nodeIndex,
                          handleType,
                        })
                      }
                    >
                      <rect
                        x={-11}
                        y={-11}
                        width={22}
                        height={22}
                        fill="transparent"
                      />
                      <rect
                        x={-4}
                        y={-4}
                        width={8}
                        height={8}
                        className={cn(
                          "fill-background transition-colors",
                          !isHandleHovered && "stroke-foreground/65"
                        )}
                        stroke={isHandleHovered ? "#0d99ff" : undefined}
                        strokeWidth={isHandleHovered ? 1.75 : 1.25}
                        vectorEffect="non-scaling-stroke"
                      />
                    </g>
                  </g>
                );
              };

              return (
                <g key={`${node.id}-handles`}>
                  {renderHandle("in")}
                  {renderHandle("out")}
                </g>
              );
            })
          )
        )}

        {/* Anchor point circles */}
        {shapes.map((shape, shapeIndex) =>
          shape.map((subpath, subpathIndex) =>
            subpath.nodes.map((node, nodeIndex) => {
              const isNodeSelected =
                selectedNode?.shapeIndex === shapeIndex &&
                selectedNode.subpathIndex === subpathIndex &&
                selectedNode.nodeIndex === nodeIndex;

              const isNodeHovered =
                hovered?.kind === "node" &&
                hovered.shapeIndex === shapeIndex &&
                hovered.subpathIndex === subpathIndex &&
                hovered.nodeIndex === nodeIndex;

              const active = isNodeSelected || isNodeHovered;

              return (
                <g
                  key={node.id}
                  className="cursor-grab active:cursor-grabbing"
                  onPointerEnter={() =>
                    !dragRef.current &&
                    setHovered({
                      kind: "node",
                      shapeIndex,
                      subpathIndex,
                      nodeIndex,
                    })
                  }
                  onPointerLeave={() =>
                    !dragRef.current &&
                    setHovered((h) => (h?.kind === "node" ? null : h))
                  }
                  onPointerDown={(e) => {
                    setSelectedNode({
                      shapeIndex,
                      subpathIndex,
                      nodeIndex,
                    });
                    beginDrag(e, {
                      kind: "node",
                      shapeIndex,
                      subpathIndex,
                      nodeIndex,
                    });
                  }}
                >
                  <circle cx={node.x} cy={node.y} r={13} fill="transparent" />
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={5}
                    className={cn(
                      "fill-background transition-colors",
                      !active && "stroke-foreground/65"
                    )}
                    stroke={active ? "#0d99ff" : undefined}
                    strokeWidth={active ? 1.75 : 1.25}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              );
            })
          )
        )}
      </svg>

      <div className="mt-3 flex h-6 items-center justify-center">
        {isDirty ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            className="h-6 gap-1.5 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcwIcon className="size-3" />
            Reset
          </Button>
        ) : (
          <span className="font-mono text-[11px] text-muted-foreground/60 select-none">
            Drag points or handles to reshape
          </span>
        )}
      </div>
    </div>
  );
}
